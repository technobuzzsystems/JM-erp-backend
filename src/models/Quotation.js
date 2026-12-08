const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Quotation = sequelize.define('Quotation', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  quotation_number: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true,
  },
  quotation_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  customer_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  inquiry_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  customer_name: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  customer_address: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  customer_gst_number: {
    type: DataTypes.STRING(20),
    allowNull: true,
  },
  job_card_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  machine_type: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Laser',
  },
  report_filename: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  material_weight_kg: {
    type: DataTypes.DECIMAL(12, 3),
    allowNull: true,
  },
  material_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  cutting_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  punch_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  bending_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  fabrication_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  powder_coating_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  welding_required: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  welding_type: {
    type: DataTypes.STRING(30),
    allowNull: true,
  },
  welding_cost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Draft',
  },
  payment_terms: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  terms_and_conditions: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  extra_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  discount_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  taxable_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  tax_rate_pct: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 18,
  },
  cgst_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  sgst_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  igst_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  round_off: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  grand_total: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
}, {
  tableName: 'quotations',
});

module.exports = Quotation;
