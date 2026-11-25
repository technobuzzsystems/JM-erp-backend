'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('quotations');
    if (!table.powder_coating_cost) {
      await queryInterface.addColumn('quotations', 'powder_coating_cost', {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('quotations');
    if (table.powder_coating_cost) {
      await queryInterface.removeColumn('quotations', 'powder_coating_cost');
    }
  },
};
