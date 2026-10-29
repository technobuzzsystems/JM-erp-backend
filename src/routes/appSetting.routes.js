const express = require('express');
const router = express.Router();
const appSettingController = require('../controllers/appSetting.controller');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/customer-names', appSettingController.getCustomerNameVisibility);
router.put(
  '/customer-names',
  requireRole(['Admin']),
  appSettingController.updateCustomerNameVisibility
);

module.exports = router;
