const bcrypt = require('bcryptjs');
const { Role, User } = require('../models');
const { generateUserCode } = require('../utils/userHelpers');
const {
  PLATFORM_ROLE_CODE,
  PLATFORM_ROLE_NAME,
  SHOPFLOOR_SUPERVISOR_ROLE_CODE,
  SHOPFLOOR_SUPERVISOR_ROLE_NAME,
  PLATFORM_USERNAME,
  PLATFORM_EMAIL,
  PLATFORM_PASSWORD,
  PLATFORM_FULL_NAME,
} = require('../constants/platformSupervisor');

/**
 * Frees role_code SUPERVISOR when it still belongs to the visible shopfloor
 * Supervisor role. Does not change that role's name or permissions.
 */
async function releaseShopfloorSupervisorCode(transaction) {
  const shopRole = await Role.findOne({
    where: {
      name: SHOPFLOOR_SUPERVISOR_ROLE_NAME,
      role_code: PLATFORM_ROLE_CODE,
      is_system_role: false,
    },
    transaction,
  });

  if (!shopRole) return null;

  const occupant = await Role.findOne({
    where: { role_code: SHOPFLOOR_SUPERVISOR_ROLE_CODE },
    transaction,
  });
  if (occupant && occupant.id !== shopRole.id) {
    throw new Error('PRODUCTION_SUPERVISOR is already assigned to another role');
  }

  await shopRole.update({ role_code: SHOPFLOOR_SUPERVISOR_ROLE_CODE }, { transaction });
  console.log('Shopfloor Supervisor role_code moved to PRODUCTION_SUPERVISOR.');
  return shopRole;
}

async function ensurePlatformSupervisor() {
  await releaseShopfloorSupervisorCode();

  let role = await Role.findOne({ where: { role_code: PLATFORM_ROLE_CODE } });
  if (role && !role.is_system_role && role.name === SHOPFLOOR_SUPERVISOR_ROLE_NAME) {
    throw new Error('Shopfloor Supervisor still owns the SUPERVISOR role code');
  }

  if (!role) {
    role = await Role.create({
      name: PLATFORM_ROLE_NAME,
      role_code: PLATFORM_ROLE_CODE,
      description: 'Hidden platform supervisor. Controls feature flags for this ERP instance.',
      status: 'Active',
      is_system_role: true,
    });
    console.log('Seeded protected SUPERVISOR role.');
  } else if (!role.is_system_role || role.name !== PLATFORM_ROLE_NAME || role.status !== 'Active') {
    await role.update({
      name: PLATFORM_ROLE_NAME,
      description: role.description || 'Hidden platform supervisor. Controls feature flags for this ERP instance.',
      status: 'Active',
      is_system_role: true,
    });
  }

  const existing = await User.findOne({
    where: { username: PLATFORM_USERNAME },
    paranoid: false,
  });

  if (existing) {
    if (existing.deleted_at) {
      await existing.restore();
    }
    if (
      existing.role_id !== role.id
      || existing.role !== role.name
      || existing.status !== 'Active'
      || existing.organization_id != null
    ) {
      await existing.update({
        role_id: role.id,
        role: role.name,
        status: 'Active',
        organization_id: null,
      });
    }
    return { created: false, username: existing.username };
  }

  const emailTaken = await User.findOne({
    where: { email: PLATFORM_EMAIL },
    paranoid: false,
  });
  if (emailTaken) {
    throw new Error(`Cannot seed platform supervisor. Email ${PLATFORM_EMAIL} is already in use.`);
  }

  const password_hash = await bcrypt.hash(PLATFORM_PASSWORD, 10);
  await User.create({
    user_code: await generateUserCode(User),
    full_name: PLATFORM_FULL_NAME,
    username: PLATFORM_USERNAME,
    email: PLATFORM_EMAIL,
    password_hash,
    role: role.name,
    role_id: role.id,
    status: 'Active',
    organization_id: null,
  });

  console.log(`Seeded platform supervisor (username: ${PLATFORM_USERNAME}, email: ${PLATFORM_EMAIL}).`);
  return { created: true, username: PLATFORM_USERNAME };
}

module.exports = {
  ensurePlatformSupervisor,
  releaseShopfloorSupervisorCode,
};
