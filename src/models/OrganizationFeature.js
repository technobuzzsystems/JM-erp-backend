const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const OrganizationFeature = sequelize.define('OrganizationFeature', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  organization_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  feature_key: {
    type: DataTypes.STRING(80),
    allowNull: false,
  },
  is_enabled: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  updated_by: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
}, {
  tableName: 'organization_features',
  indexes: [
    {
      unique: true,
      fields: ['organization_id', 'feature_key'],
      name: 'organization_features_org_key_unique',
    },
  ],
});

module.exports = OrganizationFeature;
