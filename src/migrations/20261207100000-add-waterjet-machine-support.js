'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Add 'Waterjet' to machines.type enum if it is a PostgreSQL enum
    await queryInterface.sequelize.query(
      `DO $$
       DECLARE
         enum_name text;
       BEGIN
         SELECT udt_name INTO enum_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'machines' AND column_name = 'type';

         IF enum_name IS NOT NULL AND enum_name NOT IN ('varchar', 'text', 'bpchar') THEN
           EXECUTE format('ALTER TYPE %I ADD VALUE IF NOT EXISTS ''Waterjet''', enum_name);
         END IF;
       EXCEPTION
         WHEN duplicate_object THEN NULL;
       END $$;`
    );

    // 2. Add machine_type column (defaults to 'Laser' so all existing records stay untouched)
    const tables = ['quotations', 'job_cards', 'customer_material_rates'];
    for (const table of tables) {
      const desc = await queryInterface.describeTable(table);
      if (!desc.machine_type) {
        await queryInterface.addColumn(table, 'machine_type', {
          type: Sequelize.STRING(20),
          allowNull: false,
          defaultValue: 'Laser',
        });
      }
    }

    // 3. Ensure Waterjet materials (Copper, Brass, Rubber) exist in material_master
    const waterjetMaterials = [
      { code: 'MAT-WJ-CU', name: 'Copper', density: 8.96, rate: 850 },
      { code: 'MAT-WJ-BR', name: 'Brass', density: 8.5, rate: 650 },
      { code: 'MAT-WJ-RB', name: 'Rubber', density: 1.2, rate: 150 },
    ];
    for (const mat of waterjetMaterials) {
      const [existing] = await queryInterface.sequelize.query(
        `SELECT id FROM material_master WHERE LOWER(material_name) = LOWER(:name) LIMIT 1`,
        { replacements: { name: mat.name } }
      );
      if (!existing || existing.length === 0) {
        await queryInterface.sequelize.query(
          `INSERT INTO material_master (material_code, material_name, material_rate, density, created_at, updated_at)
           VALUES (:code, :name, :rate, :density, NOW(), NOW())
           ON CONFLICT (material_code) DO NOTHING`,
          { replacements: mat }
        );
      }
    }
  },

  async down(queryInterface) {
    const tables = ['quotations', 'job_cards', 'customer_material_rates'];
    for (const table of tables) {
      const desc = await queryInterface.describeTable(table);
      if (desc.machine_type) {
        await queryInterface.removeColumn(table, 'machine_type');
      }
    }
  },
};
