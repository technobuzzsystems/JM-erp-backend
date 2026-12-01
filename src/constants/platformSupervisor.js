/**
 * Platform-level control account.
 *
 * The shopfloor production role was originally seeded as role_code SUPERVISOR
 * (name "Supervisor"). That code is reserved for this hidden platform role.
 * The shopfloor role is retargeted to PRODUCTION_SUPERVISOR and stays visible
 * to business admins.
 */
const PLATFORM_ROLE_CODE = 'SUPERVISOR';
const SHOPFLOOR_SUPERVISOR_ROLE_CODE = 'PRODUCTION_SUPERVISOR';
const SHOPFLOOR_SUPERVISOR_ROLE_NAME = 'Supervisor';
const PLATFORM_ROLE_NAME = 'Platform Supervisor';

const PLATFORM_USERNAME = process.env.SUPERVISOR_USERNAME || 'supervisor';
const PLATFORM_EMAIL = process.env.SUPERVISOR_EMAIL || 'supervisor@jm.local';
const PLATFORM_PASSWORD = process.env.SUPERVISOR_PASSWORD || 'supervisor123';
const PLATFORM_FULL_NAME = process.env.SUPERVISOR_FULL_NAME || 'Platform Supervisor';

function isPlatformSupervisorRole(role) {
  return String(role?.role_code || '').trim().toUpperCase() === PLATFORM_ROLE_CODE;
}

module.exports = {
  PLATFORM_ROLE_CODE,
  SHOPFLOOR_SUPERVISOR_ROLE_CODE,
  SHOPFLOOR_SUPERVISOR_ROLE_NAME,
  PLATFORM_ROLE_NAME,
  PLATFORM_USERNAME,
  PLATFORM_EMAIL,
  PLATFORM_PASSWORD,
  PLATFORM_FULL_NAME,
  isPlatformSupervisorRole,
};
