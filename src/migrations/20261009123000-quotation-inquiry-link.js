'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'ALTER TABLE quotations ALTER COLUMN customer_id DROP NOT NULL;'
    );
    await queryInterface.addColumn('quotations', 'inquiry_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'inquiries', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('quotations', 'inquiry_id');
    await queryInterface.sequelize.query(
      'ALTER TABLE quotations ALTER COLUMN customer_id SET NOT NULL;'
    );
  },
};
