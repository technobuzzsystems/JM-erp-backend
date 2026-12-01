'use strict';

const {
  renameRealBusiness,
  ensureSampleBusinesses,
} = require('../../scripts/cleanup-test-organizations');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up() {
    await renameRealBusiness();
    await ensureSampleBusinesses();
  },

  async down() {
    // Sample businesses are kept. Organization 1 is not reverted to a placeholder name.
  },
};
