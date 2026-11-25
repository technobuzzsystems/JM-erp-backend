'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('quotations');
    if (!table.welding_required) {
      await queryInterface.addColumn('quotations', 'welding_required', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
    if (!table.welding_type) {
      await queryInterface.addColumn('quotations', 'welding_type', {
        type: Sequelize.STRING(30),
        allowNull: true,
      });
    }
    if (!table.welding_cost) {
      await queryInterface.addColumn('quotations', 'welding_cost', {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('quotations');
    if (table.welding_cost) await queryInterface.removeColumn('quotations', 'welding_cost');
    if (table.welding_type) await queryInterface.removeColumn('quotations', 'welding_type');
    if (table.welding_required) await queryInterface.removeColumn('quotations', 'welding_required');
  },
};
