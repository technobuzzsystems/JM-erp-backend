const asyncHandler = require('express-async-handler');
const appSettingService = require('../services/appSetting.service');

exports.getCustomerNameVisibility = asyncHandler(async (req, res) => {
  const settings = await appSettingService.getSettings();
  res.json({ hide_customer_names: settings.hide_customer_names });
});

exports.updateCustomerNameVisibility = asyncHandler(async (req, res) => {
  if (typeof req.body?.hide_customer_names !== 'boolean') {
    return res.status(400).json({ error: 'hide_customer_names must be true or false' });
  }

  const settings = await appSettingService.updateCustomerNameVisibility(
    req.body.hide_customer_names,
    req.user?.id || null
  );
  res.json({ hide_customer_names: settings.hide_customer_names });
});
