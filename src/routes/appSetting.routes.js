const express = require('express');
const router = express.Router();
const appSettingController = require('../controllers/appSetting.controller');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { requireFeature } = require('../middleware/featureGate');

router.use(authenticateToken);
router.use(requireFeature('HIDE_CUSTOMER_NAMES'));

router.get('/customer-names', appSettingController.getCustomerNameVisibility);
router.put(
  '/customer-names',
  requireRole(['Admin']),
  appSettingController.updateCustomerNameVisibility
);

module.exports = router;
