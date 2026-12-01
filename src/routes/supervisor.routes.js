const express = require('express');
const router = express.Router();
const featureFlagController = require('../controllers/featureFlag.controller');
const organizationController = require('../controllers/organization.controller');
const { authenticateToken, requireSupervisor } = require('../middleware/auth');

router.use(authenticateToken, requireSupervisor);

router.get('/organizations', organizationController.list);
router.post('/organizations', organizationController.create);
router.put('/organizations/:id/admin', organizationController.updateAdmin);
router.get('/organizations/:id/features', organizationController.getFeatures);
router.put('/organizations/:id/features', organizationController.updateFeatures);
router.put('/organizations/:id', organizationController.update);

router.get('/features', featureFlagController.list);
router.put('/features', featureFlagController.update);

module.exports = router;
