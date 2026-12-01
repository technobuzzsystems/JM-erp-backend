const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  sequelize,
  Organization,
  OrganizationFeature,
  User,
  Role,
} = require('../models');
const { generateUserCode } = require('../utils/userHelpers');
const { validateUser } = require('../validations/user.validation');
const { initializeOrganizationFeatures, listFeatureFlags, updateFeatureFlags } = require('./featureFlag.service');
const { PLATFORM_ROLE_CODE } = require('../constants/platformSupervisor');
const REAL_BUSINESS_NAME = 'JM Laser ERP';
const REAL_BUSINESS_CODE = 'jm-laser';

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function slugify(value) {
  const base = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'business';
}

async function uniqueCode(name, requestedCode) {
  const base = slugify(requestedCode || name);
  let candidate = base;
  let suffix = 2;
  while (await Organization.findOne({ where: { code: candidate } })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

async function ensureDefaultOrganization() {
  let organization = await Organization.findByPk(1);
  if (!organization) {
    organization = await Organization.findOne({ where: { code: REAL_BUSINESS_CODE } });
  }
  if (!organization) {
    organization = await Organization.findOne({ where: { code: 'default' } });
  }
  if (!organization) {
    organization = await Organization.create({
      id: 1,
      name: REAL_BUSINESS_NAME,
      code: REAL_BUSINESS_CODE,
      status: 'ACTIVE',
    });
  } else if (
    Number(organization.id) === 1
    && (organization.name === 'Default Business' || organization.code === 'default')
  ) {
    await organization.update({
      name: REAL_BUSINESS_NAME,
      code: REAL_BUSINESS_CODE,
    });
  }

  await sequelize.query(`
    UPDATE users
    SET organization_id = 1
    WHERE organization_id IS NULL
      AND role_id NOT IN (SELECT id FROM roles WHERE role_code = :roleCode)
  `, { replacements: { roleCode: PLATFORM_ROLE_CODE } });

  await sequelize.query(`
    UPDATE users
    SET organization_id = NULL
    WHERE role_id IN (SELECT id FROM roles WHERE role_code = :roleCode)
  `, { replacements: { roleCode: PLATFORM_ROLE_CODE } });

  await sequelize.query(`
    UPDATE roles
    SET organization_id = NULL
    WHERE role_code IN (
      'ADMIN', 'PO_MANAGER', 'DESIGNER', 'OPERATOR', 'CUTTING_OPERATOR', 'BENDING_OPERATOR',
      'CUTTING_QC_INSPECTOR', 'BENDING_QC_INSPECTOR', 'DISPATCH_SUPERVISOR', 'ACCOUNTANT',
      'PRODUCTION_SUPERVISOR', 'SUPERVISOR'
    )
  `);

  await initializeOrganizationFeatures(organization.id);
  return organization;
}

async function resolveOrganizationIdFromCode(orgCode) {
  const requested = String(orgCode || REAL_BUSINESS_CODE).trim().toLowerCase();
  const code = requested === 'default' ? REAL_BUSINESS_CODE : requested;
  const organization = await Organization.findOne({ where: { code } });
  if (!organization) {
    throw httpError('Business not found', 404);
  }
  return organization.id;
}

async function organizationNameForUser(user) {
  if (!user?.organization_id) return null;
  const organization = await Organization.findByPk(user.organization_id, {
    attributes: ['name'],
  });
  return organization?.name || null;
}

async function assertOrganizationActive(user) {
  if (!user?.organization_id) return;
  const organization = await Organization.findByPk(user.organization_id, {
    attributes: ['id', 'status', 'name'],
  });
  if (!organization || organization.status !== 'ACTIVE') {
    throw httpError('This business is suspended.', 403);
  }
}

async function findAdminRole() {
  const role = await Role.findOne({ where: { role_code: 'ADMIN', status: 'Active' } });
  if (!role) {
    throw httpError('Admin role is not configured', 500);
  }
  return role;
}

async function findOrganizationAdmin(organizationId, transaction) {
  return User.findOne({
    where: { organization_id: organizationId },
    include: [{
      model: Role,
      as: 'roleRecord',
      where: { role_code: 'ADMIN' },
      attributes: ['id', 'role_code', 'name'],
    }],
    transaction,
  });
}

async function assertUsernameAndEmailAvailable(username, email, mobile, transaction) {
  const existingUsername = await User.findOne({
    where: { username: { [Op.iLike]: username } },
    transaction,
  });
  if (existingUsername) {
    throw httpError('Username already exists', 409);
  }
  const existingEmail = await User.findOne({
    where: { email: { [Op.iLike]: email } },
    transaction,
  });
  if (existingEmail) {
    throw httpError('Email already exists', 409);
  }
  if (mobile) {
    const existingMobile = await User.findOne({
      where: { mobile: String(mobile).trim() },
      transaction,
    });
    if (existingMobile) {
      throw httpError('Mobile number is already registered', 409);
    }
  }
}

function serializeOrganization(organization, admin, enabledCount, featureCount) {
  const plain = organization.get ? organization.get({ plain: true }) : organization;
  return {
    id: plain.id,
    name: plain.name,
    code: plain.code,
    status: plain.status,
    contact_email: plain.contact_email || null,
    contact_phone: plain.contact_phone || null,
    created_by: plain.created_by || null,
    admin_id: admin?.id || null,
    admin_name: admin?.full_name || null,
    admin_email: admin?.email || null,
    enabled_feature_count: enabledCount,
    feature_count: featureCount,
  };
}

async function listOrganizations() {
  const organizations = await Organization.findAll({ order: [['id', 'ASC']] });
  const features = await OrganizationFeature.findAll({
    attributes: ['organization_id', 'is_enabled'],
  });
  const enabledByOrg = new Map();
  const totalByOrg = new Map();
  for (const feature of features) {
    totalByOrg.set(feature.organization_id, (totalByOrg.get(feature.organization_id) || 0) + 1);
    if (feature.is_enabled) {
      enabledByOrg.set(feature.organization_id, (enabledByOrg.get(feature.organization_id) || 0) + 1);
    }
  }

  const result = [];
  for (const organization of organizations) {
    const admin = await findOrganizationAdmin(organization.id);
    result.push(serializeOrganization(
      organization,
      admin,
      enabledByOrg.get(organization.id) || 0,
      totalByOrg.get(organization.id) || 0
    ));
  }
  return result;
}

async function createOrganization(body, actorId) {
  const name = String(body?.name || '').trim();
  if (!name) {
    throw httpError('Business name is required', 400);
  }
  const admin = body?.admin || {};
  const email = String(admin.email || '').trim().toLowerCase();
  const username = String(admin.username || email.split('@')[0] || '').trim();
  const adminPayload = {
    full_name: admin.full_name || admin.name,
    username,
    email,
    mobile: admin.mobile,
    password: admin.password,
    role_id: 1,
    status: 'Active',
  };
  const adminRole = await findAdminRole();
  adminPayload.role_id = adminRole.id;
  const validationErrors = validateUser(adminPayload);
  if (validationErrors.length > 0) {
    throw httpError(validationErrors.join(', '), 400);
  }
  const code = await uniqueCode(name, body.code);

  return sequelize.transaction(async (transaction) => {
    await assertUsernameAndEmailAvailable(username, email, admin.mobile, transaction);
    const organization = await Organization.create({
      name,
      code,
      status: 'ACTIVE',
      contact_email: body.contact_email ? String(body.contact_email).trim().toLowerCase() : email,
      contact_phone: body.contact_phone ? String(body.contact_phone).trim() : (admin.mobile || null),
      created_by: actorId || null,
    }, { transaction });

    await initializeOrganizationFeatures(organization.id, { transaction });

    const password_hash = await bcrypt.hash(adminPayload.password, 10);
    const user = await User.create({
      user_code: await generateUserCode(User),
      full_name: String(adminPayload.full_name).trim(),
      username,
      email,
      mobile: admin.mobile ? String(admin.mobile).trim() : null,
      password_hash,
      role: adminRole.name,
      role_id: adminRole.id,
      organization_id: organization.id,
      status: 'Active',
      created_by: actorId || null,
      updated_by: actorId || null,
    }, { transaction });

    const enabled = await OrganizationFeature.count({
      where: { organization_id: organization.id, is_enabled: true },
      transaction,
    });
    const total = await OrganizationFeature.count({
      where: { organization_id: organization.id },
      transaction,
    });

    return serializeOrganization(organization, user, enabled, total);
  });
}

async function updateOrganization(id, body) {
  const organization = await Organization.findByPk(id);
  if (!organization) {
    throw httpError('Business not found', 404);
  }

  const updates = {};
  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw httpError('Business name is required', 400);
    updates.name = name;
  }
  if (body.code !== undefined) {
    const code = slugify(body.code);
    const taken = await Organization.findOne({
      where: { code, id: { [Op.ne]: organization.id } },
    });
    if (taken) throw httpError('Business code already exists', 409);
    updates.code = code;
  }
  if (body.contact_email !== undefined) {
    updates.contact_email = body.contact_email ? String(body.contact_email).trim().toLowerCase() : null;
  }
  if (body.contact_phone !== undefined) {
    updates.contact_phone = body.contact_phone ? String(body.contact_phone).trim() : null;
  }
  if (body.status !== undefined) {
    const status = String(body.status || '').trim().toUpperCase();
    if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
      throw httpError('Status must be ACTIVE or SUSPENDED', 400);
    }
    updates.status = status;
  }

  await organization.update(updates);
  const admin = await findOrganizationAdmin(organization.id);
  return serializeOrganization(organization, admin, 0, 0);
}

async function updateOrganizationAdmin(id, body) {
  const organization = await Organization.findByPk(id);
  if (!organization) {
    throw httpError('Business not found', 404);
  }
  const admin = await findOrganizationAdmin(organization.id);
  if (!admin) {
    throw httpError('This business does not have an Admin yet', 404);
  }

  const updates = { updated_by: null };
  if (body.full_name !== undefined || body.name !== undefined) {
    const fullName = String(body.full_name || body.name || '').trim();
    if (!fullName) throw httpError('Admin name is required', 400);
    updates.full_name = fullName;
  }
  if (body.email !== undefined) {
    const email = String(body.email || '').trim().toLowerCase();
    if (!email) throw httpError('Admin email is required', 400);
    const taken = await User.findOne({
      where: { email: { [Op.iLike]: email }, id: { [Op.ne]: admin.id } },
    });
    if (taken) throw httpError('Email already exists', 409);
    updates.email = email;
  }
  if (body.mobile !== undefined) {
    updates.mobile = body.mobile ? String(body.mobile).trim() : null;
  }
  if (body.password) {
    updates.password_hash = await bcrypt.hash(String(body.password), 10);
    updates.refresh_token = null;
    updates.failed_login_attempts = 0;
    updates.account_locked_until = null;
  }

  await admin.update(updates);
  return {
    id: admin.id,
    full_name: admin.full_name,
    email: admin.email,
    mobile: admin.mobile || null,
    organization_id: organization.id,
  };
}

async function getOrganizationFeatures(id) {
  const organization = await Organization.findByPk(id);
  if (!organization) throw httpError('Business not found', 404);
  return {
    organization_id: organization.id,
    features: await listFeatureFlags(organization.id),
  };
}

async function updateOrganizationFeatures(id, body, actorId, ipAddress) {
  const organization = await Organization.findByPk(id);
  if (!organization) throw httpError('Business not found', 404);
  const result = await updateFeatureFlags(body, actorId, ipAddress, organization.id);
  return {
    organization_id: organization.id,
    ...result,
  };
}

module.exports = {
  ensureDefaultOrganization,
  resolveOrganizationIdFromCode,
  organizationNameForUser,
  assertOrganizationActive,
  listOrganizations,
  createOrganization,
  updateOrganization,
  updateOrganizationAdmin,
  getOrganizationFeatures,
  updateOrganizationFeatures,
};
