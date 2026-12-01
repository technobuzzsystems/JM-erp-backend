const { TENANT_TABLES, FIND_SCOPE_SKIP } = require('../constants/tenantTables');
const { currentOrganizationId } = require('./organizationContext');

function applyTenantToQuery(options) {
  const organizationId = currentOrganizationId();
  if (!organizationId || !this.rawAttributes?.organization_id) {
    return;
  }
  if (!options.where) {
    options.where = {};
  }
  if (Object.prototype.hasOwnProperty.call(options.where, 'organization_id')) {
    return;
  }
  options.where.organization_id = organizationId;
}

function assignTenantOnValidate(instance) {
  const organizationId = currentOrganizationId();
  if (!organizationId || !instance?.constructor?.rawAttributes?.organization_id) {
    return;
  }
  if (instance.getDataValue('organization_id') == null) {
    instance.setDataValue('organization_id', organizationId);
  }
}

function installTenantScope(sequelize) {
  for (const model of Object.values(sequelize.models)) {
    const tableName = model.getTableName();
    const name = typeof tableName === 'string' ? tableName : tableName?.tableName;
    if (!TENANT_TABLES[name] || !model.rawAttributes?.organization_id) {
      continue;
    }

    model.addHook('beforeValidate', assignTenantOnValidate);
    if (FIND_SCOPE_SKIP.has(name)) {
      continue;
    }

    model.addHook('beforeFind', applyTenantToQuery);
    model.addHook('beforeCount', applyTenantToQuery);
    model.addHook('beforeBulkUpdate', applyTenantToQuery);
    model.addHook('beforeBulkDestroy', applyTenantToQuery);
  }
}

module.exports = {
  installTenantScope,
};
