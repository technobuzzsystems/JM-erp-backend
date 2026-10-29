const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const JobCardSubCategory = sequelize.define('JobCardSubCategory', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  job_card_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  sub_category_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
}, {
  tableName: 'job_card_sub_categories',
  timestamps: false,
});

module.exports = JobCardSubCategory;
