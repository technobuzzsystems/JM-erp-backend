'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('job_cards', 'po_job_card_count', {
      type: Sequelize.INTEGER,
      allowNull: true,
      comment: 'Number of job cards planned from the customer PO (user-entered)',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('job_cards', 'po_job_card_count');
  },
};
