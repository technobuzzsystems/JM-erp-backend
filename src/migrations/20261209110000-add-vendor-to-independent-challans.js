'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const tableInfo = await queryInterface.describeTable('invoices');

      if (!tableInfo.vendor_id) {
        await queryInterface.addColumn('invoices', 'vendor_id', {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: 'vendor_master',
            key: 'id',
          },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL',
        }, { transaction });
      }

      if (tableInfo.customer_id && tableInfo.customer_id.allowNull === false) {
        await queryInterface.changeColumn('invoices', 'customer_id', {
          type: Sequelize.INTEGER,
          allowNull: true,
        }, { transaction });
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const tableInfo = await queryInterface.describeTable('invoices');
      if (tableInfo.vendor_id) {
        await queryInterface.removeColumn('invoices', 'vendor_id', { transaction });
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
