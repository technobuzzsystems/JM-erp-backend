'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const tableInfo = await queryInterface.describeTable('invoices');

      if (!tableInfo.challan_source) {
        await queryInterface.addColumn('invoices', 'challan_source', {
          type: Sequelize.STRING(30),
          allowNull: false,
          defaultValue: 'job_card',
        }, { transaction });
      }

      if (!tableInfo.challan_details) {
        await queryInterface.addColumn('invoices', 'challan_details', {
          type: Sequelize.JSONB,
          allowNull: true,
        }, { transaction });
      }

      const [existingPerms] = await queryInterface.sequelize.query(
        `SELECT id FROM permissions WHERE permission_code = 'challan.independent.manage' AND deleted_at IS NULL LIMIT 1`,
        { transaction }
      );

      let permissionId = existingPerms?.[0]?.id;
      if (!permissionId) {
        const [inserted] = await queryInterface.sequelize.query(
          `INSERT INTO permissions (module, name, permission_code, description, status, is_system_permission, created_at, updated_at)
           VALUES ('Delivery Challan', 'Create Independent Challan', 'challan.independent.manage', 'Create, view, and print independent delivery challans without a job card', 'Active', true, NOW(), NOW())
           RETURNING id`,
          { transaction }
        );
        permissionId = inserted?.[0]?.id;
      }

      if (permissionId) {
        const [roles] = await queryInterface.sequelize.query(
          `SELECT id FROM roles WHERE UPPER(role_code) IN ('ADMIN', 'ACCOUNTANT') AND deleted_at IS NULL`,
          { transaction }
        );

        for (const role of roles) {
          await queryInterface.sequelize.query(
            `INSERT INTO role_permissions (role_id, permission_id, created_at, updated_at)
             SELECT :roleId, :permissionId, NOW(), NOW()
             WHERE NOT EXISTS (
               SELECT 1 FROM role_permissions WHERE role_id = :roleId AND permission_id = :permissionId
             )`,
            {
              replacements: { roleId: role.id, permissionId },
              transaction,
            }
          );
        }
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const tableInfo = await queryInterface.describeTable('invoices');
      if (tableInfo.challan_details) {
        await queryInterface.removeColumn('invoices', 'challan_details', { transaction });
      }
      if (tableInfo.challan_source) {
        await queryInterface.removeColumn('invoices', 'challan_source', { transaction });
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
