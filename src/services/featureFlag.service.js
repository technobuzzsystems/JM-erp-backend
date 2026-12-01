const { FeatureFlag, OrganizationFeature } = require('../models');
const { FEATURE_FLAG_DEFAULTS } = require('../constants/featureFlags');
const { recordAuditLog } = require('../utils/auditLogHelpers');
const { currentOrganizationId } = require('../utils/organizationContext');

const DEFAULTS_BY_KEY = new Map(FEATURE_FLAG_DEFAULTS.map((flag) => [flag.key, flag]));

const orgCache = new Map();

function clearFeatureFlagCache(organizationId) {
  if (organizationId == null) {
    orgCache.clear();
    return;
  }
  orgCache.delete(Number(organizationId));
}

function resolveOrganizationId(organizationId) {
  return Number(organizationId || currentOrganizationId() || 1);
}

async function loadOrganizationFlags(organizationId) {
  const rows = await OrganizationFeature.findAll({
    where: { organization_id: organizationId },
    attributes: ['feature_key', 'is_enabled'],
  });
  const flags = new Map();
  for (const row of rows) {
    flags.set(row.feature_key, row.is_enabled === true);
  }
  orgCache.set(organizationId, flags);
  return flags;
}

async function flagsForOrganization(organizationId) {
  const orgId = resolveOrganizationId(organizationId);
  if (orgCache.has(orgId)) {
    return { orgId, flags: orgCache.get(orgId) };
  }
  return { orgId, flags: await loadOrganizationFlags(orgId) };
}

async function isFeatureEnabled(featureKey, organizationId) {
  const key = String(featureKey || '').trim().toUpperCase();
  const { flags } = await flagsForOrganization(organizationId);
  if (flags.has(key)) {
    return flags.get(key) === true;
  }
  return DEFAULTS_BY_KEY.get(key)?.is_enabled === true;
}

/**
 * Inserts missing default flags. Existing is_enabled values are left unchanged.
 * Name, category, and description are refreshed so labels stay current.
 */
async function ensureDefaultFeatureFlags() {
  const existing = await FeatureFlag.findAll();
  const byKey = new Map(existing.map((row) => [row.key, row]));
  let inserted = 0;
  let relabeled = 0;

  for (const flag of FEATURE_FLAG_DEFAULTS) {
    const row = byKey.get(flag.key);
    if (!row) {
      await FeatureFlag.create({
        key: flag.key,
        name: flag.name,
        category: flag.category,
        description: flag.description,
        is_enabled: flag.is_enabled,
        updated_by: null,
      });
      inserted += 1;
      continue;
    }

    if (row.name !== flag.name || row.category !== flag.category || row.description !== flag.description) {
      await row.update({
        name: flag.name,
        category: flag.category,
        description: flag.description,
      });
      relabeled += 1;
    }
  }

  if (inserted > 0 || relabeled > 0) {
    clearFeatureFlagCache();
  }

  return { inserted, relabeled };
}

async function initializeOrganizationFeatures(organizationId, { transaction } = {}) {
  const orgId = Number(organizationId);
  const existing = await OrganizationFeature.findAll({
    where: { organization_id: orgId },
    transaction,
  });
  const existingKeys = new Set(existing.map((row) => row.feature_key));
  const globalFlags = await FeatureFlag.findAll({ transaction });
  const globalMap = new Map(globalFlags.map((flag) => [flag.key, flag.is_enabled === true]));
  const missing = FEATURE_FLAG_DEFAULTS.filter((flag) => !existingKeys.has(flag.key));

  if (missing.length > 0) {
    await OrganizationFeature.bulkCreate(missing.map((flag) => ({
      organization_id: orgId,
      feature_key: flag.key,
      is_enabled: globalMap.has(flag.key) ? globalMap.get(flag.key) : flag.is_enabled,
      updated_by: null,
    })), { transaction });
  }

  clearFeatureFlagCache(orgId);
  return { inserted: missing.length };
}

async function getEnabledMap(organizationId) {
  const { flags } = await flagsForOrganization(organizationId);
  const result = {};
  for (const flag of FEATURE_FLAG_DEFAULTS) {
    result[flag.key] = flags.has(flag.key) ? flags.get(flag.key) === true : flag.is_enabled === true;
  }
  return result;
}

function serializeFlag(flag) {
  const plain = flag.get ? flag.get({ plain: true }) : flag;
  return {
    id: plain.id,
    key: plain.key,
    name: plain.name,
    category: plain.category,
    description: plain.description,
    is_enabled: plain.is_enabled === true,
    updated_by: plain.updated_by || null,
    updated_at: plain.updated_at,
  };
}

async function listFeatureFlags(organizationId) {
  const orgId = resolveOrganizationId(organizationId);
  await initializeOrganizationFeatures(orgId);
  const rows = await OrganizationFeature.findAll({
    where: { organization_id: orgId },
  });
  const byKey = new Map(rows.map((row) => [row.feature_key, row]));
  return FEATURE_FLAG_DEFAULTS.map((flag) => {
    const row = byKey.get(flag.key);
    return {
      id: row?.id || null,
      key: flag.key,
      name: flag.name,
      category: flag.category,
      description: flag.description,
      is_enabled: row ? row.is_enabled === true : flag.is_enabled === true,
      updated_by: row?.updated_by || null,
      updated_at: row?.updated_at || null,
      organization_id: orgId,
    };
  });
}

function normalizeUpdates(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' };
  }

  const updates = [];

  if (Array.isArray(body.features)) {
    for (const item of body.features) {
      updates.push(item);
    }
  } else if (body.key !== undefined) {
    updates.push({ key: body.key, is_enabled: body.is_enabled });
  } else if (body.flags && typeof body.flags === 'object' && !Array.isArray(body.flags)) {
    for (const [key, is_enabled] of Object.entries(body.flags)) {
      updates.push({ key, is_enabled });
    }
  }

  if (updates.length === 0) {
    return { error: 'Provide features: [{ key, is_enabled }], a single { key, is_enabled }, or flags: { KEY: boolean }' };
  }

  const normalized = [];
  for (const item of updates) {
    const key = String(item?.key || '').trim().toUpperCase();
    if (!DEFAULTS_BY_KEY.has(key)) {
      return { error: `Unknown feature key: ${key || '(blank)'}` };
    }
    if (typeof item.is_enabled !== 'boolean') {
      return { error: `is_enabled must be a boolean for ${key}` };
    }
    normalized.push({ key, is_enabled: item.is_enabled });
  }

  return { updates: normalized };
}

async function updateFeatureFlags(body, actorId, ipAddress, organizationId) {
  const parsed = normalizeUpdates(body);
  if (parsed.error) {
    const error = new Error(parsed.error);
    error.statusCode = 400;
    throw error;
  }

  const orgId = resolveOrganizationId(organizationId);
  await initializeOrganizationFeatures(orgId);
  const changed = [];

  for (const update of parsed.updates) {
    const flag = await OrganizationFeature.findOne({
      where: { organization_id: orgId, feature_key: update.key },
    });
    if (!flag) {
      const error = new Error(`Feature flag not found: ${update.key}`);
      error.statusCode = 404;
      throw error;
    }

    const previous = flag.is_enabled === true;
    if (previous === update.is_enabled) {
      continue;
    }

    await flag.update({
      is_enabled: update.is_enabled,
      updated_by: actorId || null,
    });

    if (orgId === 1) {
      await FeatureFlag.update({
        is_enabled: update.is_enabled,
        updated_by: actorId || null,
      }, { where: { key: update.key } });
    }

    await recordAuditLog({
      userId: actorId,
      action: 'FEATURE_FLAG_UPDATED',
      entityName: 'OrganizationFeature',
      entityId: flag.id,
      oldValues: { organization_id: orgId, key: update.key, is_enabled: previous },
      newValues: { organization_id: orgId, key: update.key, is_enabled: update.is_enabled },
      ipAddress,
    });

    changed.push({
      key: update.key,
      is_enabled: update.is_enabled,
      organization_id: orgId,
    });
  }

  clearFeatureFlagCache(orgId);
  return {
    updated: changed,
    features: await listFeatureFlags(orgId),
  };
}

module.exports = {
  clearFeatureFlagCache,
  isFeatureEnabled,
  ensureDefaultFeatureFlags,
  initializeOrganizationFeatures,
  resolveOrganizationId,
  getEnabledMap,
  listFeatureFlags,
  updateFeatureFlags,
};
