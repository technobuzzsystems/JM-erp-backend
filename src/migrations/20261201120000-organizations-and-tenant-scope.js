'use strict';

const { DataTypes } = require('sequelize');
const { TENANT_TABLES } = require('../constants/tenantTables');

const NULLABLE_TABLES = new Set(['users', 'roles']);

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const tables = await queryInterface.showAllTables();
    const hasTable = (name) => tables.some((table) => String(table).toLowerCase() === name);

    if (!hasTable('organizations')) {
      await queryInterface.createTable('organizations', {
        id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
        name: { type: DataTypes.STRING(150), allowNull: false },
        code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
        status: {
          type: DataTypes.ENUM('ACTIVE', 'SUSPENDED'),
          allowNull: false,
          defaultValue: 'ACTIVE',
        },
        contact_email: { type: DataTypes.STRING(150), allowNull: true },
        contact_phone: { type: DataTypes.STRING(20), allowNull: true },
        created_by: {
          type: DataTypes.INTEGER,
          allowNull: true,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL',
        },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
      });
    }

    await queryInterface.sequelize.query(`
      INSERT INTO organizations (id, name, code, status, created_at, updated_at)
      VALUES (1, 'JM Laser ERP', 'jm-laser', 'ACTIVE', NOW(), NOW())
      ON CONFLICT (id) DO UPDATE
      SET name = CASE WHEN organizations.name = 'Default Business' THEN EXCLUDED.name ELSE organizations.name END,
          code = CASE WHEN organizations.code = 'default' THEN EXCLUDED.code ELSE organizations.code END
    `);
    await queryInterface.sequelize.query(`
      SELECT setval(
        pg_get_serial_sequence('organizations', 'id'),
        GREATEST((SELECT COALESCE(MAX(id), 1) FROM organizations), 1)
      )
    `);

    if (!hasTable('organization_features')) {
      await queryInterface.createTable('organization_features', {
        id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
        organization_id: {
          type: DataTypes.INTEGER,
          allowNull: false,
          references: { model: 'organizations', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        feature_key: { type: DataTypes.STRING(80), allowNull: false },
        is_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        updated_by: {
          type: DataTypes.INTEGER,
          allowNull: true,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL',
        },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
      });
      await queryInterface.addIndex('organization_features', ['organization_id', 'feature_key'], {
        unique: true,
        name: 'organization_features_org_key_unique',
      });
    }

    for (const tableName of Object.keys(TENANT_TABLES)) {
      if (!hasTable(tableName)) continue;
      const description = await queryInterface.describeTable(tableName);
      if (!description.organization_id) {
        await queryInterface.addColumn(tableName, 'organization_id', {
          type: DataTypes.INTEGER,
          allowNull: true,
          references: { model: 'organizations', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        });
        await queryInterface.addIndex(tableName, ['organization_id'], {
          name: `${tableName}_organization_id_idx`,
        });
      }

      if (tableName === 'users') {
        await queryInterface.sequelize.query(`
          UPDATE users
          SET organization_id = 1
          WHERE organization_id IS NULL
            AND role_id NOT IN (SELECT id FROM roles WHERE role_code = 'SUPERVISOR')
        `);
        await queryInterface.sequelize.query(`
          UPDATE users
          SET organization_id = NULL
          WHERE role_id IN (SELECT id FROM roles WHERE role_code = 'SUPERVISOR')
        `);
        continue;
      }

      if (tableName === 'roles') {
        continue;
      }

      await queryInterface.sequelize.query(`
        UPDATE "${tableName}" SET organization_id = 1 WHERE organization_id IS NULL
      `);

      if (!NULLABLE_TABLES.has(tableName)) {
        await queryInterface.sequelize.query(
          `ALTER TABLE "${tableName}" ALTER COLUMN organization_id SET DEFAULT 1`
        );
        await queryInterface.sequelize.query(
          `ALTER TABLE "${tableName}" ALTER COLUMN organization_id SET NOT NULL`
        );
      }
    }
  },

  async down(queryInterface) {
    const tables = await queryInterface.showAllTables();
    const hasTable = (name) => tables.some((table) => String(table).toLowerCase() === name);
    for (const tableName of Object.keys(TENANT_TABLES)) {
      if (!hasTable(tableName)) continue;
      const description = await queryInterface.describeTable(tableName);
      if (description.organization_id) {
        await queryInterface.removeColumn(tableName, 'organization_id');
      }
    }
    if (hasTable('organization_features')) {
      await queryInterface.dropTable('organization_features');
    }
    if (hasTable('organizations')) {
      await queryInterface.dropTable('organizations');
    }
  },
};
