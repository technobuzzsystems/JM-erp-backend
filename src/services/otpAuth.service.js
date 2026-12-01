const crypto = require('crypto');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { User, Role, LoginOtp, LoginHistory } = require('../models');
const { formatUserResponse } = require('../utils/userHelpers');
const { normalizeIndianMobile, isValidIndianMobile } = require('../validations/customer.validation');
const {
  buildAuthTokens,
  tokenPayload,
  setRefreshCookie,
} = require('../utils/authTokens');
const { sendLoginOtp, SmsDeliveryError } = require('./sms.service');

const GENERIC_SEND_MESSAGE = 'If this mobile number is registered to an active account, an OTP has been sent.';
const INVALID_OTP_MESSAGE = 'Invalid or expired OTP';
const ADMIN_ONLY_OTP_MESSAGE = 'OTP login is available only for Admin accounts. Please use Username & Password to log in.';

class OtpAuthError extends Error {
  constructor(publicMessage, statusCode) {
    super(publicMessage);
    this.publicMessage = publicMessage;
    this.statusCode = statusCode;
  }
}

function otpSettings() {
  return {
    ttlSeconds: Number(process.env.OTP_TTL_SECONDS) || 300,
    cooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60,
    maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 5,
    length: 6,
  };
}

function pepper() {
  return process.env.OTP_PEPPER || process.env.JWT_SECRET || 'otp-pepper-not-configured';
}

function hashOtp(otp) {
  return crypto.createHmac('sha256', pepper()).update(String(otp)).digest('hex');
}

function otpMatches(otp, otpHash) {
  const actual = Buffer.from(hashOtp(otp));
  const expected = Buffer.from(String(otpHash || ''), 'utf8');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function generateOtp(length) {
  const max = 10 ** length;
  return crypto.randomInt(0, max).toString().padStart(length, '0');
}

function normalizeLoginMobile(value) {
  const digits = normalizeIndianMobile(value);
  return isValidIndianMobile(value) ? digits : '';
}

const roleInclude = {
  model: Role,
  as: 'roleRecord',
  attributes: ['id', 'name', 'role_code'],
};

function isAdminAccount(user) {
  const roleCode = String(user?.roleRecord?.role_code || '').trim().toUpperCase();
  if (roleCode === 'ADMIN') return true;
  const roleName = String(user?.roleRecord?.name || user?.role || '').trim().toLowerCase();
  return roleName === 'admin';
}

function assertAdminOtpAccount(user) {
  if (user && !isAdminAccount(user)) {
    throw new OtpAuthError(ADMIN_ONLY_OTP_MESSAGE, 403);
  }
}

async function findActiveUserByMobile(mobile, transaction) {
  const user = await User.findOne({
    where: { mobile, status: 'Active' },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!user) return null;
  await user.reload({ include: [roleInclude], transaction });
  return user;
}

async function sendOtp(rawMobile) {
  const mobile = normalizeLoginMobile(rawMobile);
  if (!mobile) {
    throw new OtpAuthError('Enter a valid 10-digit mobile number', 400);
  }

  const settings = otpSettings();
  const now = Date.now();

  return sequelize.transaction(async (transaction) => {
    const user = await findActiveUserByMobile(mobile, transaction);
    if (!user) {
      return {
        message: GENERIC_SEND_MESSAGE,
        retry_after_seconds: settings.cooldownSeconds,
      };
    }
    assertAdminOtpAccount(user);

    const latest = await LoginOtp.findOne({
      where: { user_id: user.id, consumed_at: null },
      order: [['created_at', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (latest) {
      const elapsed = Math.floor((now - new Date(latest.created_at).getTime()) / 1000);
      const remaining = settings.cooldownSeconds - elapsed;
      if (remaining > 0 && new Date(latest.expires_at).getTime() > now) {
        return {
          message: GENERIC_SEND_MESSAGE,
          retry_after_seconds: remaining,
        };
      }
    }

    const otp = generateOtp(settings.length);
    const expiresAt = new Date(now + settings.ttlSeconds * 1000);

    await LoginOtp.update(
      { consumed_at: new Date() },
      { where: { user_id: user.id, consumed_at: null }, transaction }
    );

    await LoginOtp.create({
      user_id: user.id,
      otp_hash: hashOtp(otp),
      expires_at: expiresAt,
      attempts: 0,
    }, { transaction });

    try {
      await sendLoginOtp({
        mobile,
        otp,
        ttlMinutes: Math.max(1, Math.ceil(settings.ttlSeconds / 60)),
      });
    } catch (error) {
      if (error instanceof SmsDeliveryError) {
        throw new OtpAuthError(error.publicMessage, error.statusCode);
      }
      throw new OtpAuthError('Unable to send OTP. Try again later.', 503);
    }

    return {
      message: GENERIC_SEND_MESSAGE,
      retry_after_seconds: settings.cooldownSeconds,
    };
  });
}

async function issueSession(user, req, res, transaction) {
  const { assertOrganizationActive, organizationNameForUser } = require('./organization.service');
  try {
    await assertOrganizationActive(user);
  } catch (error) {
    throw new OtpAuthError(error.message || 'This business is suspended.', error.statusCode || 403);
  }
  const roleName = user.roleRecord?.name || user.role;
  const { token, refreshToken } = buildAuthTokens(user, roleName);
  user.refresh_token = refreshToken;
  await user.save({ transaction });
  await LoginHistory.create({
    user_id: user.id,
    ip_address: req.ip,
    user_agent: req.headers['user-agent'] || '',
    status: 'Success',
  }, { transaction });
  setRefreshCookie(res, refreshToken);
  const authUser = formatUserResponse(user);
  authUser.organization_name = await organizationNameForUser(user);
  return {
    ...tokenPayload(token, refreshToken),
    user: authUser,
  };
}

async function verifyOtp(rawMobile, rawOtp, req, res) {
  const mobile = normalizeLoginMobile(rawMobile);
  const otp = String(rawOtp || '').trim();
  if (!mobile) {
    throw new OtpAuthError('Enter a valid 10-digit mobile number', 400);
  }
  if (!/^\d{6}$/.test(otp)) {
    throw new OtpAuthError(INVALID_OTP_MESSAGE, 401);
  }

  const settings = otpSettings();

  return sequelize.transaction(async (transaction) => {
    const user = await findActiveUserByMobile(mobile, transaction);
    if (!user) {
      throw new OtpAuthError(INVALID_OTP_MESSAGE, 401);
    }
    assertAdminOtpAccount(user);

    const row = await LoginOtp.findOne({
      where: {
        user_id: user.id,
        consumed_at: null,
      },
      order: [['created_at', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
      if (row && !row.consumed_at) {
        row.consumed_at = new Date();
        await row.save({ transaction });
      }
      throw new OtpAuthError(INVALID_OTP_MESSAGE, 401);
    }

    if (row.attempts >= settings.maxAttempts) {
      row.consumed_at = new Date();
      await row.save({ transaction });
      throw new OtpAuthError('Too many incorrect attempts. Request a new OTP.', 401);
    }

    if (!otpMatches(otp, row.otp_hash)) {
      row.attempts += 1;
      if (row.attempts >= settings.maxAttempts) {
        row.consumed_at = new Date();
      }
      await row.save({ transaction });
      throw new OtpAuthError(
        row.consumed_at
          ? 'Too many incorrect attempts. Request a new OTP.'
          : INVALID_OTP_MESSAGE,
        401
      );
    }

    const [consumed] = await LoginOtp.update(
      { consumed_at: new Date() },
      {
        where: { id: row.id, consumed_at: { [Op.is]: null } },
        transaction,
      }
    );
    if (consumed !== 1) {
      throw new OtpAuthError(INVALID_OTP_MESSAGE, 401);
    }

    return issueSession(user, req, res, transaction);
  });
}

module.exports = {
  sendOtp,
  verifyOtp,
  hashOtp,
  otpMatches,
  normalizeLoginMobile,
  OtpAuthError,
};
