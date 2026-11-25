'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('quotations');
    if (!table.fabrication_cost) {
      await queryInterface.addColumn('quotations', 'fabrication_cost', {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('quotations');
    if (table.fabrication_cost) {
      await queryInterface.removeColumn('quotations', 'fabrication_cost');
    }
  },
};
