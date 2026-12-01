const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_laser_erp_jwt_key_2026';
const authorizationService = require('../services/authorization.service');
const { runWithOrganization } = require('../utils/organizationContext');

function readBearerToken(req) {
  const authHeader = req.headers['authorization'];
  return authHeader && authHeader.split(' ')[1];
}

async function bindRequestOrganization(req, payload) {
  const { User } = require('../models');
  const { assertOrganizationActive } = require('../services/organization.service');
  const { PLATFORM_ROLE_CODE } = require('../constants/platformSupervisor');

  req.user = payload;
  const roleCode = String(payload.role_code || '').toUpperCase();
  if (roleCode === PLATFORM_ROLE_CODE) {
    req.user.organization_id = null;
    return null;
  }

  let organizationId = payload.organization_id;
  if (organizationId == null && payload.id) {
    const user = await User.findByPk(payload.id, { attributes: ['id', 'organization_id'] });
    organizationId = user?.organization_id ?? 1;
  }
  req.user.organization_id = organizationId;
  await assertOrganizationActive({ organization_id: organizationId });
  return organizationId;
}

function continueWithOrganization(organizationId, next) {
  if (organizationId) {
    return runWithOrganization(organizationId, () => next());
  }
  return next();
}

function authenticateToken(req, res, next) {
  const token = readBearerToken(req);

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, async (err, payload) => {
    if (err) {
      const expired = err.name === 'TokenExpiredError';
      return res.status(expired ? 401 : 403).json({
        error: expired ? 'Access token expired' : 'Invalid access token',
        code: expired ? 'ACCESS_TOKEN_EXPIRED' : 'ACCESS_TOKEN_INVALID',
      });
    }
    try {
      const organizationId = await bindRequestOrganization(req, payload);
      return continueWithOrganization(organizationId, next);
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        error: error.message || 'Unable to verify business access',
      });
    }
  });
}

function optionalAuthenticate(req, res, next) {
  const token = readBearerToken(req);
  if (!token) {
    return next();
  }

  jwt.verify(token, JWT_SECRET, async (err, payload) => {
    if (err) {
      return next();
    }
    try {
      const organizationId = await bindRequestOrganization(req, payload);
      return continueWithOrganization(organizationId, next);
    } catch (error) {
      if (error.statusCode === 403) {
        return res.status(403).json({ error: error.message });
      }
      return next();
    }
  });
}

function normalizeRoleKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userKeys = [req.user.role, req.user.role_code].map(normalizeRoleKey).filter(Boolean);
    const allowedKeys = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).map(normalizeRoleKey);

    if (allowedKeys.some((role) => userKeys.includes(role))) {
      next();
    } else {
      res.status(403).json({ error: 'Access denied: insufficient permissions' });
    }
  };
}

function authorize(...requiredPermissionCodes) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      if (!req.user.role_id) {
        return res.status(403).json({ error: 'Access denied: No role assigned' });
      }

      if (requiredPermissionCodes.length === 0) {
        return res.status(500).json({ error: 'Authorization misconfigured: permission code required' });
      }

      const rolePermissions = await authorizationService.getRolePermissionCodes(req.user.role_id);
      const normalizedRequired = requiredPermissionCodes.map(
        (code) => String(code).trim().toLowerCase()
      );
      const hasPermission = normalizedRequired.some((code) => rolePermissions.has(code));

      if (hasPermission) {
        return next();
      }

      return res.status(403).json({ error: 'Access denied: insufficient permissions' });
    } catch (error) {
      console.error('Permission check error:', error);
      return res.status(500).json({ error: 'Internal server error during authorization' });
    }
  };
}

async function requireSupervisor(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { Role } = require('../models');
    const { PLATFORM_ROLE_CODE } = require('../constants/platformSupervisor');
    const role = req.user.role_id
      ? await Role.findByPk(req.user.role_id, { attributes: ['role_code', 'status'] })
      : null;
    const roleCode = String(role?.role_code || '').trim().toUpperCase();

    if (roleCode === PLATFORM_ROLE_CODE && role.status === 'Active') {
      return next();
    }

    return res.status(403).json({ error: 'Access denied: insufficient permissions' });
  } catch (error) {
    console.error('Supervisor check error:', error);
    return res.status(500).json({ error: 'Internal server error during authorization' });
  }
}

module.exports = {
  authenticateToken,
  optionalAuthenticate,
  requireRole,
  requireSupervisor,
  authorize,
  requirePermission: authorize,
};
