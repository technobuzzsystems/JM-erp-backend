'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('quotations', 'job_card_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'job_cards', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addColumn('quotations', 'report_filename', {
      type: Sequelize.STRING(255),
      allowNull: true,
    });
    await queryInterface.addColumn('quotations', 'material_weight_kg', {
      type: Sequelize.DECIMAL(12, 3),
      allowNull: true,
    });
    await queryInterface.addColumn('quotations', 'material_cost', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
    });
    await queryInterface.addColumn('quotations', 'cutting_cost', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
    });
    await queryInterface.addColumn('quotations', 'punch_cost', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
    });
    await queryInterface.addColumn('quotations', 'bending_cost', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('quotations', 'bending_cost');
    await queryInterface.removeColumn('quotations', 'punch_cost');
    await queryInterface.removeColumn('quotations', 'cutting_cost');
    await queryInterface.removeColumn('quotations', 'material_cost');
    await queryInterface.removeColumn('quotations', 'material_weight_kg');
    await queryInterface.removeColumn('quotations', 'report_filename');
    await queryInterface.removeColumn('quotations', 'job_card_id');
  },
};
