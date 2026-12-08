const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CustomerMaterialRate = sequelize.define('CustomerMaterialRate', {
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
    onDelete: 'CASCADE',
  },
  material_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'material_master',
      key: 'id',
    },
    onDelete: 'RESTRICT',
  },
  sub_category_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'material_sub_categories',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  thickness_mm: {
    type: DataTypes.DECIMAL(6, 2),
    allowNull: true,
  },
  machine_type: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Laser',
  },
  material_rate: {
    type: DataTypes.DECIMAL(12, 4),
    allowNull: true,
    comment: 'Customer-specific material rate in ₹/kg',
  },
  cutting_rate: {
    type: DataTypes.DECIMAL(18, 8),
    allowNull: true,
    comment: 'Customer-specific Laser cutting rate in ₹ per mm × thickness',
  },
  waterjet_cutting_rate: {
    type: DataTypes.DECIMAL(18, 8),
    allowNull: true,
    comment: 'Customer-specific Waterjet cutting rate in ₹ per mm × thickness',
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
}, {
  tableName: 'customer_material_rates',
  timestamps: true,
});

module.exports = CustomerMaterialRate;
