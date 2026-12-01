'use strict';

const { ensurePlatformSupervisor } = require('../services/platformSupervisor.service');
const { ensureDefaultFeatureFlags } = require('../services/featureFlag.service');

/** @type {import('sequelize-cli').Seeder} */
module.exports = {
  async up() {
    await ensurePlatformSupervisor();
    const result = await ensureDefaultFeatureFlags();
    console.log(`Feature flags ready. Inserted ${result.inserted}, relabeled ${result.relabeled}. Existing toggles were kept.`);
  },

  async down() {
    console.log('Platform supervisor and feature flags were left in place.');
  },
};
