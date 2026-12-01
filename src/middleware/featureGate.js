const { isFeatureEnabled } = require('../services/featureFlag.service');

const DISABLED_BODY = { error: 'This feature is disabled for your organization.' };

function requireFeature(featureKey) {
  return async function featureGate(req, res, next) {
    try {
      const enabled = await isFeatureEnabled(featureKey, req.user?.organization_id);
      if (!enabled) {
        return res.status(403).json(DISABLED_BODY);
      }
      return next();
    } catch (error) {
      console.error('Feature gate error:', error);
      return res.status(500).json({ error: 'Unable to verify feature availability' });
    }
  };
}

function requireAnyFeature(...featureKeys) {
  return async function anyFeatureGate(req, res, next) {
    try {
      for (const featureKey of featureKeys) {
        if (await isFeatureEnabled(featureKey, req.user?.organization_id)) {
          return next();
        }
      }
      return res.status(403).json(DISABLED_BODY);
    } catch (error) {
      console.error('Feature gate error:', error);
      return res.status(500).json({ error: 'Unable to verify feature availability' });
    }
  };
}

function requireFeatureUnlessUnmatched(featureKey, matchesPath) {
  const gate = requireFeature(featureKey);
  return function scopedFeatureGate(req, res, next) {
    if (!matchesPath(req.path)) {
      return next();
    }
    return gate(req, res, next);
  };
}

function requireAnyFeatureUnlessUnmatched(matchesPath, ...featureKeys) {
  const gate = requireAnyFeature(...featureKeys);
  return function scopedFeatureGate(req, res, next) {
    if (!matchesPath(req.path)) {
      return next();
    }
    return gate(req, res, next);
  };
}

module.exports = {
  requireFeature,
  requireAnyFeature,
  requireFeatureUnlessUnmatched,
  requireAnyFeatureUnlessUnmatched,
};
