const AppSetting = require('../models/AppSetting');

async function ensureSettings() {
  let row = await AppSetting.findOne({ order: [['id', 'ASC']] });
  if (!row) {
    row = await AppSetting.create({ hide_customer_names: false });
  }
  return row;
}

function formatSettings(row) {
  const plain = row.get ? row.get({ plain: true }) : row;
  return {
    hide_customer_names: Boolean(plain.hide_customer_names),
    updated_by: plain.updated_by ?? null,
    updated_at: plain.updated_at ?? null,
  };
}

async function getSettings() {
  const row = await ensureSettings();
  return formatSettings(row);
}

async function updateCustomerNameVisibility(hideCustomerNames, userId = null) {
  const row = await ensureSettings();
  await row.update({
    hide_customer_names: Boolean(hideCustomerNames),
    updated_by: userId || null,
  });
  return formatSettings(row);
}

module.exports = {
  getSettings,
  updateCustomerNameVisibility,
};
