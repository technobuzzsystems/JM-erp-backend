'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('job_cards');

    if (!tableInfo.cutting_repetition_cycles) {
      await queryInterface.addColumn('job_cards', 'cutting_repetition_cycles', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      });
    }

    if (!tableInfo.cutting_completed_cycles) {
      await queryInterface.addColumn('job_cards', 'cutting_completed_cycles', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      });

      await queryInterface.sequelize.query(`
        UPDATE job_cards
        SET cutting_completed_cycles = cutting_repetition_cycles
        WHERE cutting_completed_at IS NOT NULL AND cutting_completed_cycles = 0
      `);
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('job_cards');
    if (tableInfo.cutting_completed_cycles) {
      await queryInterface.removeColumn('job_cards', 'cutting_completed_cycles');
    }
    if (tableInfo.cutting_repetition_cycles) {
      await queryInterface.removeColumn('job_cards', 'cutting_repetition_cycles');
    }
  },
};
