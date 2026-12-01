const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

function currentOrganizationId() {
  const value = storage.getStore()?.organizationId;
  return value == null ? null : Number(value);
}

function runWithOrganization(organizationId, callback) {
  if (organizationId == null) {
    return callback();
  }
  return storage.run({ organizationId: Number(organizationId) }, callback);
}

module.exports = {
  currentOrganizationId,
  runWithOrganization,
};
