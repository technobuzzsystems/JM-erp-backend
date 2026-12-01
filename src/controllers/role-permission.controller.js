const rolePermissionService = require('../services/role-permission.service');
const { getRequestIp } = require('../utils/auditLogHelpers');
const { isPlatformSupervisorRole } = require('../constants/platformSupervisor');

function hideDisabledFeatures(user) {
  return !isPlatformSupervisorRole({ role_code: user?.role_code });
}

exports.getRolePermissions = async (req, res) => {
  try {
    const result = await rolePermissionService.getRolePermissions(req.params.roleId, {
      hideDisabled: hideDisabledFeatures(req.user),
    });
    res.json(result);
  } catch (error) {
    const status = error.message === 'Role not found' ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
};

exports.replaceRolePermissions = async (req, res) => {
  try {
    const result = await rolePermissionService.replaceRolePermissions(
      req.params.roleId,
      req.body.permission_ids,
      req.user?.id,
      getRequestIp(req),
      { preserveDisabled: hideDisabledFeatures(req.user) }
    );
    res.json(result);
  } catch (error) {
    const status = error.message === 'Role not found' ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
};

exports.addRolePermissions = async (req, res) => {
  try {
    const result = await rolePermissionService.addRolePermissions(
      req.params.roleId,
      req.body.permission_ids,
      req.user?.id,
      getRequestIp(req)
    );
    res.json(result);
  } catch (error) {
    const status = error.message === 'Role not found' ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
};

exports.removeRolePermission = async (req, res) => {
  try {
    const result = await rolePermissionService.removeRolePermission(
      req.params.roleId,
      req.params.permissionId,
      req.user?.id,
      getRequestIp(req)
    );
    res.json(result);
  } catch (error) {
    let status = 400;
    if (error.message === 'Role not found' || error.message === 'Permission not found') {
      status = 404;
    }
    res.status(status).json({ error: error.message });
  }
};
