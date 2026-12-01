const { getEnabledMap } = require('../services/featureFlag.service');

function featureKeyForPermission(code) {
  const value = String(code || '').trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith('inquiries.')) return 'INQUIRY';
  if (value.startsWith('quotation.')) return 'QUOTATION';
  if (value.startsWith('jobcards.')) return 'JOB_CARD';
  if (value.startsWith('production.pending.')) return 'CUTTING_WORKFLOW';
  if (value.startsWith('production.cutting_qc.')) return 'CUTTING_QC';
  if (value.startsWith('production.cutting.')) return 'CUTTING_WORKFLOW';
  if (value.startsWith('production.bending_qc.')) return 'BENDING_QC';
  if (value.startsWith('production.bending.')) return 'BENDING_WORKFLOW';
  if (value.startsWith('production.charges.')) return 'CHARGES_WORKFLOW';
  if (value.startsWith('production.invoicing.') || value.startsWith('invoice.') || value.startsWith('payments.')) {
    return 'INVOICING_WORKFLOW';
  }
  if (value.startsWith('production.dispatch.') || value.startsWith('dispatch.')) return 'DISPATCH_WORKFLOW';
  if (value === 'production.completed.view') return null;
  if (value.startsWith('production.')) return 'PRODUCTION_REPORT_OCR';
  if (value.startsWith('sheet_inventory.')) return 'SHEET_INVENTORY';
  if (value.startsWith('customer_inventory.')) return 'CUSTOMER_INVENTORY';
  if (value.startsWith('scrap')) return 'SCRAP_INVENTORY';
  if (value.startsWith('purchase_orders.')) return 'PURCHASE_ORDERS';
  if (value.startsWith('vendors.') || value.startsWith('vendor_item_prices.')) return 'VENDORS';
  if (value.startsWith('email.')) return 'EMAIL_NOTIFICATIONS';
  if (value === 'customers.rate.manage') return 'CUSTOMER_MATERIAL_RATES';
  return null;
}

function permissionIsVisible(permission, enabled) {
  const plain = permission?.get ? permission.get({ plain: true }) : permission;
  const key = featureKeyForPermission(plain?.permission_code);
  if (!key) return true;
  return enabled[key] === true;
}

async function filterPermissionsByFeatures(permissions) {
  const enabled = await getEnabledMap();
  return permissions.filter((permission) => permissionIsVisible(permission, enabled));
}

async function hiddenFeaturePermissionIds(permissions) {
  const enabled = await getEnabledMap();
  return permissions
    .filter((permission) => !permissionIsVisible(permission, enabled))
    .map((permission) => permission.id);
}

module.exports = {
  featureKeyForPermission,
  filterPermissionsByFeatures,
  hiddenFeaturePermissionIds,
};
