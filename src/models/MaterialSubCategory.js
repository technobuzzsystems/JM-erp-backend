const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MaterialSubCategory = sequelize.define('MaterialSubCategory', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  material_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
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
}, {
  tableName: 'material_sub_categories',
});

module.exports = MaterialSubCategory;
