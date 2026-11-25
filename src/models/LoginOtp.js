const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const LoginOtp = sequelize.define('LoginOtp', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  otp_hash: {
    type: DataTypes.STRING(128),
    allowNull: false,
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  consumed_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  tableName: 'login_otps',
});

module.exports = LoginOtp;
