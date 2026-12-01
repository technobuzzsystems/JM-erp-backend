const TENANT_TABLES = {
  users: { allowNull: true, defaultValue: 1 },
  roles: { allowNull: true },
  customers: { allowNull: false, defaultValue: 1 },
  inquiries: { allowNull: false, defaultValue: 1 },
  quotations: { allowNull: false, defaultValue: 1 },
  job_cards: { allowNull: false, defaultValue: 1 },
  invoices: { allowNull: false, defaultValue: 1 },
  sheet_stocks: { allowNull: false, defaultValue: 1 },
  customer_sheet_stocks: { allowNull: false, defaultValue: 1 },
  scrap_inventories: { allowNull: false, defaultValue: 1 },
  purchase_orders: { allowNull: false, defaultValue: 1 },
  vendor_master: { allowNull: false, defaultValue: 1 },
  machines: { allowNull: false, defaultValue: 1 },
  material_master: { allowNull: false, defaultValue: 1 },
  item_master: { allowNull: false, defaultValue: 1 },
  unit_master: { allowNull: false, defaultValue: 1 },
  app_settings: { allowNull: false, defaultValue: 1 },
  email_settings: { allowNull: false, defaultValue: 1 },
  customer_material_rates: { allowNull: false, defaultValue: 1 },
};

const FIND_SCOPE_SKIP = new Set(['roles']);

module.exports = {
  TENANT_TABLES,
  FIND_SCOPE_SKIP,
};
