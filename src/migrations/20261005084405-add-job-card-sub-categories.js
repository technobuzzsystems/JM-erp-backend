'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const normalized = tables.map((t) => (typeof t === 'string' ? t : t.tableName || t.table_name || '')).map((t) => String(t).toLowerCase());
    const exists = normalized.includes('job_card_sub_categories');

    if (!exists) {
      await queryInterface.createTable('job_card_sub_categories', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER,
        },
        job_card_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'job_cards',
            key: 'id',
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        sub_category_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'material_sub_categories',
            key: 'id',
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
      });

      await queryInterface.addConstraint('job_card_sub_categories', {
        fields: ['job_card_id', 'sub_category_id'],
        type: 'unique',
        name: 'unique_job_card_sub_category',
      });

      await queryInterface.addIndex('job_card_sub_categories', ['job_card_id'], {
        name: 'job_card_sub_categories_job_card_id_idx',
      });
    }

    // Backfill from existing single-select FK. Skip rows already present.
    await queryInterface.sequelize.query(`
      INSERT INTO job_card_sub_categories (job_card_id, sub_category_id)
      SELECT jc.id, jc.sub_material_id
      FROM job_cards jc
      WHERE jc.sub_material_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM job_card_sub_categories jcsc
          WHERE jcsc.job_card_id = jc.id
            AND jcsc.sub_category_id = jc.sub_material_id
        )
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('job_card_sub_categories');
  },
};
