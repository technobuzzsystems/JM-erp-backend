'use strict';

const { DataTypes } = require('sequelize');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const users = await queryInterface.describeTable('users');
    if (!users.mobile) {
      await queryInterface.addColumn('users', 'mobile', {
        type: DataTypes.STRING(10),
        allowNull: true,
      });
    }

    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_mobile_active_unique
      ON users (mobile)
      WHERE mobile IS NOT NULL AND deleted_at IS NULL
    `);

    const tables = await queryInterface.showAllTables();
    const hasOtps = tables.some((name) => String(name).toLowerCase() === 'login_otps');
    if (!hasOtps) {
      await queryInterface.createTable('login_otps', {
        id: {
          type: DataTypes.INTEGER,
          autoIncrement: true,
          primaryKey: true,
        },
        user_id: {
          type: DataTypes.INTEGER,
          allowNull: false,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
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
        created_at: {
          type: DataTypes.DATE,
          allowNull: false,
        },
        updated_at: {
          type: DataTypes.DATE,
          allowNull: false,
        },
      });
    }

    await queryInterface.addIndex('login_otps', ['user_id', 'created_at'], {
      name: 'login_otps_user_created_idx',
    });
    await queryInterface.addIndex('login_otps', ['expires_at'], {
      name: 'login_otps_expires_at_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('login_otps', 'login_otps_expires_at_idx');
    await queryInterface.removeIndex('login_otps', 'login_otps_user_created_idx');
    await queryInterface.dropTable('login_otps');
    await queryInterface.sequelize.query('DROP INDEX IF EXISTS users_mobile_active_unique');
    await queryInterface.removeColumn('users', 'mobile');
  },
};
