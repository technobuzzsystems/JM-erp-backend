'use strict';

const { DataTypes } = require('sequelize');

const LEGACY_FINISHES = [
  'Rose-Gold',
  'Mirror',
  'Brush finish',
  'Golden mirror',
  'Gold brush',
  '2B',
];

const LEGACY_PARENT_KEYS = new Set([
  'ss304',
  'ss302',
  'ss202',
  'ss316',
  'springsteel',
  'spring',
]);

function parentKey(name) {
  return String(name || '').toUpperCase().replace(/\s+/g, '');
}

function isLegacyParent(name) {
  const key = parentKey(name);
  if (LEGACY_PARENT_KEYS.has(key.toLowerCase())) return true;
  return key.includes('SS304') || key.includes('SS302') || key.includes('SS202')
    || key.includes('SS316') || key.includes('SPRINGSTEEL') || key === 'SPRING';
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createTable('material_sub_categories', {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      material_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'material_master',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
    });

    await queryInterface.addIndex('material_sub_categories', ['material_id', 'name'], {
      unique: true,
      name: 'material_sub_categories_material_name_unique',
    });

    await queryInterface.addIndex('material_sub_categories', ['material_id'], {
      name: 'material_sub_categories_material_id_idx',
    });

    await queryInterface.addColumn('job_cards', 'sub_material_id', {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'material_sub_categories',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    const [materials] = await queryInterface.sequelize.query(
      'SELECT id, material_name FROM material_master'
    );
    const now = new Date();
    const rows = [];
    for (const material of materials || []) {
      if (!isLegacyParent(material.material_name)) continue;
      for (const finish of LEGACY_FINISHES) {
        rows.push({
          material_id: material.id,
          name: finish,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
      }
    }
    if (rows.length) {
      await queryInterface.bulkInsert('material_sub_categories', rows);
    }

    await queryInterface.sequelize.query(`
      UPDATE job_cards jc
      SET sub_material_id = msc.id
      FROM material_master mm
      JOIN material_sub_categories msc ON msc.material_id = mm.id
      WHERE jc.sub_material_name IS NOT NULL
        AND TRIM(jc.sub_material_name) <> ''
        AND LOWER(mm.material_name) = LOWER(jc.material_name)
        AND LOWER(msc.name) = LOWER(TRIM(jc.sub_material_name))
    `);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('job_cards', 'sub_material_id');
    await queryInterface.dropTable('material_sub_categories');
  },
};
