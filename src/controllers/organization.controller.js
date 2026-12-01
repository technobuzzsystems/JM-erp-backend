const organizationService = require('../services/organization.service');
const featureFlagService = require('../services/featureFlag.service');
const { getRequestIp } = require('../utils/auditLogHelpers');

exports.list = async (req, res) => {
  try {
    const organizations = await organizationService.listOrganizations();
    res.json({ organizations });
  } catch (error) {
    res.status(error.statusCode || 500).json({ error: error.message });
  }
};

exports.create = async (req, res) => {
  try {
    const organization = await organizationService.createOrganization(req.body, req.user?.id);
    res.status(201).json(organization);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};

exports.update = async (req, res) => {
  try {
    const organization = await organizationService.updateOrganization(req.params.id, req.body);
    res.json(organization);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};

exports.updateAdmin = async (req, res) => {
  try {
    const admin = await organizationService.updateOrganizationAdmin(req.params.id, req.body);
    res.json(admin);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};

exports.getFeatures = async (req, res) => {
  try {
    const result = await organizationService.getOrganizationFeatures(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};

exports.updateFeatures = async (req, res) => {
  try {
    const result = await organizationService.updateOrganizationFeatures(
      req.params.id,
      req.body,
      req.user?.id,
      getRequestIp(req)
    );
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ error: error.message });
  }
};

exports.enabledForRequest = async (req) => {
  if (req.query.orgCode) {
    const organizationId = await organizationService.resolveOrganizationIdFromCode(req.query.orgCode);
    return featureFlagService.getEnabledMap(organizationId);
  }
  if (req.user?.organization_id) {
    return featureFlagService.getEnabledMap(req.user.organization_id);
  }
  const organizationId = await organizationService.resolveOrganizationIdFromCode('jm-laser');
  return featureFlagService.getEnabledMap(organizationId);
};
