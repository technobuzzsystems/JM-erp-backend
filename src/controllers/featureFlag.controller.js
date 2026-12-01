const featureFlagService = require('../services/featureFlag.service');
const organizationController = require('./organization.controller');
const { getRequestIp } = require('../utils/auditLogHelpers');

exports.getEnabled = async (req, res) => {
  try {
    const features = await organizationController.enabledForRequest(req);
    res.json(features);
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message });
  }
};

exports.list = async (req, res) => {
  try {
    const features = await featureFlagService.listFeatureFlags();
    res.json({ features });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.update = async (req, res) => {
  try {
    const result = await featureFlagService.updateFeatureFlags(
      req.body,
      req.user?.id,
      getRequestIp(req)
    );
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};
