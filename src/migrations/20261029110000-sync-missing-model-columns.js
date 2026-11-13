'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    // 1. Add missing columns on purchase_order_items (from migrate_po.js)
    const poItemCols = [
      'ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS quantity_accepted DECIMAL(14,3) NOT NULL DEFAULT 0;',
      'ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS quantity_rejected DECIMAL(14,3) NOT NULL DEFAULT 0;',
      'ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS quantity_returned DECIMAL(14,3) NOT NULL DEFAULT 0;',
    ];
    for (const sql of poItemCols) {
      await queryInterface.sequelize.query(sql);
    }

    // 2. Add missing columns on purchase_order_receipt_logs (from migrate_po.js)
    const poReceiptCols = [
      'ALTER TABLE purchase_order_receipt_logs ADD COLUMN IF NOT EXISTS quantity_accepted DECIMAL(14,3) NOT NULL DEFAULT 0;',
      'ALTER TABLE purchase_order_receipt_logs ADD COLUMN IF NOT EXISTS quantity_rejected DECIMAL(14,3) NOT NULL DEFAULT 0;',
      'ALTER TABLE purchase_order_receipt_logs ADD COLUMN IF NOT EXISTS quantity_returned DECIMAL(14,3) NOT NULL DEFAULT 0;',
      'ALTER TABLE purchase_order_receipt_logs ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL;',
      'ALTER TABLE purchase_order_receipt_logs ADD COLUMN IF NOT EXISTS return_reason TEXT NULL;',
    ];
    for (const sql of poReceiptCols) {
      await queryInterface.sequelize.query(sql);
    }

    // 3. Create scrap_inventories and scrap_inventory_ledgers if missing (from migrate_rework.js)
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS scrap_inventories (
        id SERIAL PRIMARY KEY,
        material_id INTEGER NOT NULL,
        thickness DECIMAL(10, 4) NOT NULL,
        thickness_unit VARCHAR(10) NOT NULL DEFAULT 'mm',
        thickness_mm DECIMAL(6, 2) NOT NULL,
        quantity_on_hand INTEGER NOT NULL DEFAULT 0,
        remarks VARCHAR(500),
        created_by INTEGER,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS scrap_inventory_ledgers (
        id SERIAL PRIMARY KEY,
        scrap_inventory_id INTEGER NOT NULL,
        transaction_type VARCHAR(10) NOT NULL,
        quantity INTEGER NOT NULL,
        reference_type VARCHAR(50),
        reference_id INTEGER,
        remarks VARCHAR(500),
        created_by INTEGER,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);
  },

  async down() {
    // No-op safe down
  },
};
