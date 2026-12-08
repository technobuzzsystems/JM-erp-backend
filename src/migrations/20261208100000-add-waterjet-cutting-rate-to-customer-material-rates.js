'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('customer_material_rates');
    if (!tableInfo.waterjet_cutting_rate) {
      await queryInterface.addColumn('customer_material_rates', 'waterjet_cutting_rate', {
        type: Sequelize.DECIMAL(18, 8),
        allowNull: true,
        comment: 'Customer-specific Waterjet cutting rate in ₹ per mm × thickness',
      });
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('customer_material_rates');
    if (tableInfo.waterjet_cutting_rate) {
      await queryInterface.removeColumn('customer_material_rates', 'waterjet_cutting_rate');
    }
  },
};
