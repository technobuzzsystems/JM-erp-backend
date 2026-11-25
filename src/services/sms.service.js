/**
 * SMS delivery for login OTPs.
 *
 * SMS_PROVIDER=sigma uses the company SMS Sigma gateway (same account as the
 * other Technobuzz app). The message must match the approved login DLT
 * template. The bank-details template is never used here.
 *
 * SMS_PROVIDER=dealsms remains available if a DealSMS account is confirmed later.
 */

const GENERIC_SEND_FAILURE = 'Unable to send OTP. Try again later.';

class SmsDeliveryError extends Error {
  constructor(message, statusCode = 503) {
    super(message);
    this.statusCode = statusCode;
    this.publicMessage = message;
  }
}

function providerName() {
  return String(process.env.SMS_PROVIDER || 'none').trim().toLowerCase();
}

function missingDealSmsSettings() {
  return ['DEALSMS_URL', 'DEALSMS_AUTH_KEY', 'DEALSMS_SENDER_ID'].filter((key) => !process.env[key]);
}

async function sendDealSms(mobile, message) {
  const missing = missingDealSmsSettings();
  if (missing.length > 0) {
    throw new SmsDeliveryError(
      `DealSMS is not configured. Set ${missing.join(', ')}.`,
      503
    );
  }

  const country = String(process.env.DEALSMS_COUNTRY_CODE || '91').replace(/\D/g, '');
  const params = new URLSearchParams({
    authkey: process.env.DEALSMS_AUTH_KEY,
    mobiles: `${country}${mobile}`,
    message,
    sender: process.env.DEALSMS_SENDER_ID,
  });
  if (process.env.DEALSMS_ROUTE) {
    params.set('route', process.env.DEALSMS_ROUTE);
  }

  let response;
  try {
    response = await fetch(process.env.DEALSMS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });
  } catch {
    throw new SmsDeliveryError(GENERIC_SEND_FAILURE, 503);
  }

  const body = await response.text();
  if (!response.ok || /error|invalid|fail/i.test(body)) {
    throw new SmsDeliveryError(GENERIC_SEND_FAILURE, 503);
  }
}

function sigmaLoginMessage(otp, ttlMinutes) {
  const minutes = String(ttlMinutes || 10);
  const custom = String(process.env.SMS_LOGIN_OTP_MESSAGE || '').trim();
  const template = custom
    || '{otp} is your 1Book login OTP. Valid for {minutes} mins. Do not share it. TECHNOBUZZ SYSTEMS';
  return template.replaceAll('{otp}', String(otp)).replaceAll('{minutes}', minutes);
}

function sigmaAccepted(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.status === 'success' || data.type === 'success') return true;
  if (data.seq_id && typeof data.seq_id === 'object') {
    return Object.values(data.seq_id).some(
      (entry) => entry && String(entry.valid).toLowerCase() === 'true'
    );
  }
  return false;
}

function missingSigmaSettings() {
  return ['SMS_SIGMA_USER', 'SMS_SIGMA_PASS', 'SMS_SIGMA_SENDER', 'SMS_SIGMA_TEMPLATE_ID', 'SMS_SIGMA_PE_ID']
    .filter((key) => !process.env[key]);
}

async function sendSigmaSms(mobile, otp, ttlMinutes) {
  const missing = missingSigmaSettings();
  if (missing.length > 0) {
    throw new SmsDeliveryError(
      `SMS Sigma is not configured. Set ${missing.join(', ')}.`,
      503
    );
  }

  const params = new URLSearchParams({
    username: process.env.SMS_SIGMA_USER,
    password: process.env.SMS_SIGMA_PASS,
    sender: process.env.SMS_SIGMA_SENDER,
    to: `91${mobile}`,
    reqid: '1',
    format: 'json',
    route_id: process.env.SMS_SIGMA_ROUTE_ID || '7',
    Template_ID: process.env.SMS_SIGMA_TEMPLATE_ID,
    PE_ID: process.env.SMS_SIGMA_PE_ID,
    message: sigmaLoginMessage(otp, ttlMinutes),
  });
  const base = process.env.SMS_SIGMA_BASE_URL
    || 'http://smssigma.com/API/WebSMS/Http/v1.0a/index.php';

  let response;
  try {
    response = await fetch(`${base}?${params.toString()}`);
  } catch {
    throw new SmsDeliveryError(GENERIC_SEND_FAILURE, 503);
  }

  const body = await response.text();
  let data = {};
  try {
    data = JSON.parse(body);
  } catch {
    data = {};
  }
  if (!response.ok || !sigmaAccepted(data)) {
    throw new SmsDeliveryError(GENERIC_SEND_FAILURE, 503);
  }
}

async function sendLoginOtp({ mobile, otp, ttlMinutes }) {
  const provider = providerName();

  if (provider === 'none') {
    throw new SmsDeliveryError(
      'SMS is not configured. Set SMS_PROVIDER=sigma and the SMS_SIGMA_* credentials.',
      503
    );
  }

  if (provider === 'sigma') {
    await sendSigmaSms(mobile, otp, ttlMinutes);
    return;
  }

  if (provider === 'dealsms') {
    const message = `Your JM Laser ERP login code is ${otp}. It expires in ${ttlMinutes} minutes. Do not share this code.`;
    await sendDealSms(mobile, message);
    return;
  }

  throw new SmsDeliveryError(
    `SMS provider "${provider}" is not supported. Use SMS_PROVIDER=sigma.`,
    503
  );
}

module.exports = {
  SmsDeliveryError,
  sendLoginOtp,
  providerName,
  missingDealSmsSettings,
};
