'use strict';

const { DataTypes } = require('sequelize');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createTable('customer_material_rates', {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      customer_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'customers',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      material_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'material_master',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      sub_category_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
          model: 'material_sub_categories',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      thickness_mm: {
        type: DataTypes.DECIMAL(6, 2),
        allowNull: true,
        comment: 'Optional thickness in mm. If NULL, applies to all thicknesses for this material.',
      },
      material_rate: {
        type: DataTypes.DECIMAL(12, 4),
        allowNull: true,
        comment: 'Customer-specific material rate in ₹/kg',
      },
      cutting_rate: {
        type: DataTypes.DECIMAL(18, 8),
        allowNull: true,
        comment: 'Customer-specific cutting rate in ₹ per mm × thickness',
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

    await queryInterface.addIndex('customer_material_rates', ['customer_id'], {
      name: 'customer_material_rates_customer_id_idx',
    });

    await queryInterface.addIndex('customer_material_rates', ['material_id'], {
      name: 'customer_material_rates_material_id_idx',
    });

    // Unique index across customer_id, material_id, COALESCE(sub_category_id, 0), COALESCE(thickness_mm, -1)
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX customer_material_rates_unique_config
      ON customer_material_rates (
        customer_id,
        material_id,
        COALESCE(sub_category_id, 0),
        COALESCE(thickness_mm, -1)
      );
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP INDEX IF EXISTS customer_material_rates_unique_config;
    `);
    await queryInterface.dropTable('customer_material_rates');
  },
};
