'use strict';

const { createOrganization } = require('../src/services/organization.service');
const { sequelize } = require('../src/models');

const TEST_NAME = `(name ILIKE 'Alpha Laser%' OR name ILIKE 'Beta Laser%')`;

const SAMPLE_BUSINESSES = [
  {
    name: 'Hindustan Laser',
    code: 'hindustan-laser',
    admin: {
      full_name: 'Hindustan Admin',
      username: 'hindustan.admin',
      email: 'hindustan.admin@jm.local',
      mobile: '9876502101',
      password: 'Admin@123',
    },
  },
  {
    name: 'Apex Laser Works',
    code: 'apex-laser',
    admin: {
      full_name: 'Apex Admin',
      username: 'apex.admin',
      email: 'apex.admin@jm.local',
      mobile: '9876502102',
      password: 'Admin@123',
    },
  },
  {
    name: 'Demo Laser',
    code: 'demo-laser',
    admin: {
      full_name: 'Demo Admin',
      username: 'demo.admin',
      email: 'demo.admin@jm.local',
      mobile: '9876502103',
      password: 'Admin@123',
    },
  },
];

const TENANT_DELETE_ORDER = [
  'invoices',
  'quotations',
  'inquiries',
  'job_cards',
  'purchase_orders',
  'customer_material_rates',
  'customer_sheet_stocks',
  'scrap_inventories',
  'sheet_stocks',
  'customers',
  'vendor_master',
  'machines',
  'material_master',
  'item_master',
  'unit_master',
  'app_settings',
  'email_settings',
  'roles',
];

async function cleanupTestOrganizations() {
  const [testOrgs] = await sequelize.query(`
    SELECT id, name, code
    FROM organizations
    WHERE id <> 1 AND ${TEST_NAME}
    ORDER BY id
  `);
  const ids = testOrgs.map((org) => org.id);
  if (ids.length === 0) {
    return { removedOrganizations: [] };
  }

  await sequelize.query(`
    DELETE FROM users
    WHERE organization_id IN (:ids)
      AND username <> 'supervisor'
  `, { replacements: { ids } });

  for (const tableName of TENANT_DELETE_ORDER) {
    const [tables] = await sequelize.query(`
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = :tableName
    `, { replacements: { tableName } });
    if (tables.length === 0) continue;
    await sequelize.query(
      `DELETE FROM "${tableName}" WHERE organization_id IN (:ids)`,
      { replacements: { ids } }
    );
  }

  await sequelize.query(`
    DELETE FROM organizations WHERE id IN (:ids)
  `, { replacements: { ids } });

  return { removedOrganizations: testOrgs };
}

async function renameRealBusiness() {
  await sequelize.query(`
    UPDATE organizations
    SET name = 'JM Laser ERP',
        code = 'jm-laser',
        updated_at = NOW()
    WHERE id = 1
      AND (name = 'Default Business' OR code = 'default')
  `);
}

async function ensureSampleBusinesses() {
  const created = [];
  for (const sample of SAMPLE_BUSINESSES) {
    const [existing] = await sequelize.query(
      `SELECT id FROM organizations WHERE code = :code LIMIT 1`,
      { replacements: { code: sample.code } }
    );
    if (existing.length > 0) {
      created.push({ ...sample, id: existing[0].id, created: false });
      continue;
    }
    const organization = await createOrganization(sample, null);
    created.push({ name: sample.name, code: sample.code, id: organization.id, created: true });
  }
  return created;
}

async function main() {
  const removed = await cleanupTestOrganizations();
  await renameRealBusiness();
  const samples = await ensureSampleBusinesses();
  const [organizations] = await sequelize.query(`
    SELECT o.id, o.name, o.code, o.status, u.full_name AS admin_name, u.email AS admin_email
    FROM organizations o
    LEFT JOIN users u ON u.organization_id = o.id
    LEFT JOIN roles r ON r.id = u.role_id AND r.role_code = 'ADMIN'
    WHERE r.id IS NOT NULL OR u.id IS NULL
    ORDER BY o.id
  `);
  console.log(JSON.stringify({ removed, samples, organizations }, null, 2));
  await sequelize.close();
}

if (require.main === module) {
  main().catch(async (error) => {
    console.error(error);
    try { await sequelize.close(); } catch (_) { /* ignore */ }
    process.exit(1);
  });
}

module.exports = {
  cleanupTestOrganizations,
  renameRealBusiness,
  ensureSampleBusinesses,
  SAMPLE_BUSINESSES,
};
