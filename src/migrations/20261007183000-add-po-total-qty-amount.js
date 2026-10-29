'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('job_cards', 'po_total_qty', {
      type: Sequelize.INTEGER,
      allowNull: true,
      comment: 'Total quantity on the customer PO (user-entered)',
    });
    await queryInterface.addColumn('job_cards', 'po_total_amount', {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: true,
      comment: 'PO total amount without GST (user-entered)',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('job_cards', 'po_total_amount');
    await queryInterface.removeColumn('job_cards', 'po_total_qty');
  },
};
