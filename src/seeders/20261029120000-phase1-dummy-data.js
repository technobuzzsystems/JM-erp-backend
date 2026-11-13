'use strict';

const bcrypt = require('bcryptjs');
const models = require('../models');

/** @type {import('sequelize-cli').Seeder} */
module.exports = {
  async up() {
    const adminUser = await models.User.findOne({ where: { username: 'admin' } });
    const adminId = adminUser ? adminUser.id : null;

    // 1. Units (UnitMaster)
    const unitDefs = [
      { unit_code: 'UNT-2026-000001', unit_name: 'Kilogram', short_name: 'Kg' },
      { unit_code: 'UNT-2026-000002', unit_name: 'Numbers', short_name: 'Nos' },
      { unit_code: 'UNT-2026-000003', unit_name: 'Sheet', short_name: 'Sht' },
      { unit_code: 'UNT-2026-000004', unit_name: 'Meter', short_name: 'Mtr' },
    ];
    const unitsByShort = {};
    for (const u of unitDefs) {
      const [row] = await models.UnitMaster.findOrCreate({
        where: { unit_code: u.unit_code },
        defaults: u,
      });
      unitsByShort[u.short_name] = row;
    }
    console.log('Phase 1 Seed: Seeded units.');

    // 2. Materials & Sub-Categories (MaterialMaster, MaterialSubCategory)
    const materialDefs = [
      {
        material_code: 'MAT-2026-000001',
        material_name: 'MS',
        material_rate: 62.0,
        density: 7.85,
        subs: ['IS 2062 E250', 'CRCA', 'HRPO'],
      },
      {
        material_code: 'MAT-2026-000002',
        material_name: 'SS 304',
        material_rate: 215.0,
        density: 7.93,
        subs: ['2B Finish', 'No. 4 Matte', 'Mirror Finish'],
      },
      {
        material_code: 'MAT-2026-000003',
        material_name: 'SS 316',
        material_rate: 310.0,
        density: 7.98,
        subs: ['2B Finish', 'Industrial Grade'],
      },
      {
        material_code: 'MAT-2026-000004',
        material_name: 'Aluminium',
        material_rate: 265.0,
        density: 2.7,
        subs: ['AA 5052', 'AA 6061'],
      },
      {
        material_code: 'MAT-2026-000005',
        material_name: 'GI',
        material_rate: 78.0,
        density: 7.85,
        subs: ['120 GSM', '275 GSM'],
      },
    ];
    const materialsByName = {};
    for (const m of materialDefs) {
      let mat = await models.MaterialMaster.findOne({ where: { material_name: m.material_name } });
      if (!mat) {
        mat = await models.MaterialMaster.create({
          material_code: m.material_code,
          material_name: m.material_name,
          material_rate: m.material_rate,
          density: m.density,
        });
      }
      materialsByName[m.material_name] = mat;

      for (const subName of m.subs) {
        await models.MaterialSubCategory.findOrCreate({
          where: { material_id: mat.id, name: subName },
          defaults: { material_id: mat.id, name: subName, is_active: true },
        });
      }
    }
    console.log('Phase 1 Seed: Seeded materials and sub-categories.');

    // 3. Machines (Machine)
    const machineDefs = [
      {
        machine_code: 'MCH-001',
        name: 'Fiber Laser 3kW - Bay 1',
        type: 'Laser',
        capacity: '3000x1500 mm | Up to 16mm MS',
        running_hours: 420.5,
        status: 'Active',
      },
      {
        machine_code: 'MCH-002',
        name: 'Fiber Laser 6kW - Bay 2',
        type: 'Laser',
        capacity: '4000x2000 mm | Up to 25mm MS',
        running_hours: 310.0,
        status: 'Active',
      },
      {
        machine_code: 'MCH-003',
        name: 'CNC Press Brake 160T',
        type: 'Bending',
        capacity: '3200 mm | 160 Ton',
        running_hours: 275.25,
        status: 'Active',
      },
      {
        machine_code: 'MCH-004',
        name: 'CNC Press Brake 100T',
        type: 'Bending',
        capacity: '2500 mm | 100 Ton',
        running_hours: 190.0,
        status: 'Active',
      },
    ];
    for (const mc of machineDefs) {
      await models.Machine.findOrCreate({
        where: { machine_code: mc.machine_code },
        defaults: mc,
      });
    }
    console.log('Phase 1 Seed: Seeded machines.');

    // 4. Staff Users across roles (User)
    const passwordHash = await bcrypt.hash('jm123456', 10);
    const staffDefs = [
      { user_code: 'USR-000002', full_name: 'Rohit Deshmukh', username: 'designer1', email: 'designer1@example.com', roleName: 'Designer' },
      { user_code: 'USR-000003', full_name: 'Sagar Patil', username: 'cut_op1', email: 'cut_op1@example.com', roleName: 'Cutting Operator' },
      { user_code: 'USR-000004', full_name: 'Mahesh Jadhav', username: 'bend_op1', email: 'bend_op1@example.com', roleName: 'Bending Operator' },
      { user_code: 'USR-000005', full_name: 'Nilesh Kulkarni', username: 'cut_qc1', email: 'cut_qc1@example.com', roleName: 'Cutting QC Inspector' },
      { user_code: 'USR-000006', full_name: 'Pravin Shinde', username: 'bend_qc1', email: 'bend_qc1@example.com', roleName: 'Bending QC Inspector' },
      { user_code: 'USR-000007', full_name: 'Vikas More', username: 'dispatch1', email: 'dispatch1@example.com', roleName: 'Dispatch Supervisor' },
      { user_code: 'USR-000008', full_name: 'Sneha Joshi', username: 'accounts1', email: 'accounts1@example.com', roleName: 'Accountant' },
      { user_code: 'USR-000009', full_name: 'Amit Pawar', username: 'pomanager1', email: 'pomanager1@example.com', roleName: 'PO Manager' },
      { user_code: 'USR-000010', full_name: 'Kiran Gaikwad', username: 'supervisor1', email: 'supervisor1@example.com', roleName: 'Supervisor' },
    ];
    for (const u of staffDefs) {
      const existing = await models.User.findOne({ where: { username: u.username }, paranoid: false });
      if (!existing) {
        const roleRec = await models.Role.findOne({ where: { name: u.roleName } });
        await models.User.create({
          user_code: u.user_code,
          full_name: u.full_name,
          username: u.username,
          email: u.email,
          password_hash: passwordHash,
          role: u.roleName,
          role_id: roleRec ? roleRec.id : null,
          status: 'Active',
          created_by: adminId,
        });
      }
    }
    console.log('Phase 1 Seed: Seeded staff users (password: jm123456).');

    // 5. Customers (Customer)
    const customerDefs = [
      {
        customer_code: 'CUS-000001',
        name: 'Rajesh Sharma',
        company_name: 'Apex Precision Works Pvt Ltd',
        contact_person: 'Rajesh Sharma',
        mobile: '9823011001',
        alternate_mobile: '9823011002',
        email: 'purchase@apexprecision.example.com',
        gst_number: '27AABCA1111K1Z1',
        address: 'Plot E-14, MIDC Industrial Area, Phase 2',
        outstanding_amount: 0.0,
        cutting_rate: 0.012,
      },
      {
        customer_code: 'CUS-000002',
        name: 'Ganesh Kadam',
        company_name: 'Shree Ganesh Fabtech',
        contact_person: 'Ganesh Kadam',
        mobile: '9823022001',
        email: 'info@ganeshfabtech.example.com',
        gst_number: '27AABCS2222L1Z2',
        address: 'Sector 7, Industrial Estate, Block B',
        outstanding_amount: 0.0,
        cutting_rate: 0.011,
      },
      {
        customer_code: 'CUS-000003',
        name: 'Vikram Nair',
        company_name: 'Vortex Industrial Enclosures',
        contact_person: 'Vikram Nair',
        mobile: '9823033001',
        email: 'orders@vortexenclosures.example.com',
        gst_number: '27AABCV3333M1Z3',
        address: 'Gate No. 412, Chakan Industrial Zone',
        outstanding_amount: 0.0,
        cutting_rate: 0.0125,
      },
      {
        customer_code: 'CUS-000004',
        name: 'Suresh Kalyani',
        company_name: 'Kalyani Agro Machinery',
        contact_person: 'Suresh Kalyani',
        mobile: '9823044001',
        email: 'supply@kalyaniagro.example.com',
        gst_number: '27AABCK4444N1Z4',
        address: 'Plot 88, Agro Tech Park',
        outstanding_amount: 0.0,
        cutting_rate: 0.01,
      },
      {
        customer_code: 'CUS-000005',
        name: 'Deepak Mehta',
        company_name: 'Mehta Electrical Panels',
        contact_person: 'Deepak Mehta',
        mobile: '9823055001',
        email: 'deepak@mehtapanels.example.com',
        gst_number: '27AABCM5555P1Z5',
        address: 'Unit 9, Switchgear Industrial Complex',
        outstanding_amount: 0.0,
        cutting_rate: 0.0115,
      },
    ];
    const customers = [];
    for (const c of customerDefs) {
      const [row] = await models.Customer.findOrCreate({
        where: { customer_code: c.customer_code },
        defaults: c,
      });
      customers.push(row);
    }
    console.log('Phase 1 Seed: Seeded customers.');

    // 6. Vendors, Items, Vendor Item Prices
    const vendorDefs = [
      {
        vendor_code: 'VND-2026-000001',
        vendor_name: 'Bharat Steel Traders',
        contact_person: 'Anand Agarwal',
        mobile: '9811100001',
        email: 'sales@bharatsteel.example.com',
        gst_number: '27AABCB1001A1Z1',
        address: 'Plot 12, Steel Market Yard',
        city: 'Mumbai',
        state: 'Maharashtra',
        status: 'Active',
      },
      {
        vendor_code: 'VND-2026-000002',
        vendor_name: 'Prime Metal Corporation',
        contact_person: 'Harish Shah',
        mobile: '9811100002',
        email: 'orders@primemetal.example.com',
        gst_number: '27AABCP2002B1Z2',
        address: 'Warehouse 4, Metal Hub',
        city: 'Pune',
        state: 'Maharashtra',
        status: 'Active',
      },
      {
        vendor_code: 'VND-2026-000003',
        vendor_name: 'Sahyadri Alloys & Sheets',
        contact_person: 'Manoj Bhosale',
        mobile: '9811100003',
        email: 'contact@sahyadrialloys.example.com',
        gst_number: '27AABCS3003C1Z3',
        address: 'Sector 10, MIDC',
        city: 'Nashik',
        state: 'Maharashtra',
        status: 'Active',
      },
    ];
    const vendors = [];
    for (const v of vendorDefs) {
      const [row] = await models.VendorMaster.findOrCreate({
        where: { vendor_code: v.vendor_code },
        defaults: v,
      });
      vendors.push(row);
    }

    const itemDefs = [
      {
        item_code: 'ITM-2026-000001',
        short_code: 'MS-SHT-2MM',
        item_name: 'MS CRCA Sheet 2.0mm (2500x1250)',
        description: 'Cold Rolled Close Annealed Mild Steel Sheet 2mm',
        category: 'Raw Material - Sheet',
        unit_id: unitsByShort['Kg'].id,
        vendor_id: vendors[0].id,
        material_id: materialsByName['MS'].id,
        gst_applicable: true,
        gst_type: 'CGST_SGST',
        gst_percentage: 18,
        cgst_pct: 9,
        sgst_pct: 9,
        igst_pct: 0,
        price: 61.5,
      },
      {
        item_code: 'ITM-2026-000002',
        short_code: 'MS-SHT-3MM',
        item_name: 'MS HRPO Sheet 3.0mm (2500x1250)',
        description: 'Hot Rolled Pickled & Oiled Mild Steel Sheet 3mm',
        category: 'Raw Material - Sheet',
        unit_id: unitsByShort['Kg'].id,
        vendor_id: vendors[0].id,
        material_id: materialsByName['MS'].id,
        gst_applicable: true,
        gst_type: 'CGST_SGST',
        gst_percentage: 18,
        cgst_pct: 9,
        sgst_pct: 9,
        igst_pct: 0,
        price: 60.0,
      },
      {
        item_code: 'ITM-2026-000003',
        short_code: 'SS304-SHT-1.5MM',
        item_name: 'SS 304 2B Sheet 1.5mm (2500x1250)',
        description: 'Stainless Steel 304 2B Finish Sheet 1.5mm',
        category: 'Raw Material - Sheet',
        unit_id: unitsByShort['Kg'].id,
        vendor_id: vendors[1].id,
        material_id: materialsByName['SS 304'].id,
        gst_applicable: true,
        gst_type: 'CGST_SGST',
        gst_percentage: 18,
        cgst_pct: 9,
        sgst_pct: 9,
        igst_pct: 0,
        price: 212.0,
      },
      {
        item_code: 'ITM-2026-000004',
        short_code: 'AL-SHT-3MM',
        item_name: 'Aluminium AA 5052 Sheet 3.0mm (2500x1250)',
        description: 'Aluminium 5052 H32 Sheet 3mm',
        category: 'Raw Material - Sheet',
        unit_id: unitsByShort['Kg'].id,
        vendor_id: vendors[2].id,
        material_id: materialsByName['Aluminium'].id,
        gst_applicable: true,
        gst_type: 'CGST_SGST',
        gst_percentage: 18,
        cgst_pct: 9,
        sgst_pct: 9,
        igst_pct: 0,
        price: 260.0,
      },
      {
        item_code: 'ITM-2026-000005',
        short_code: 'NOZ-1.5-DBL',
        item_name: 'Laser Cutting Nozzle 1.5mm Double Chrome',
        description: 'Consumable nozzle for fiber laser head',
        category: 'Consumables',
        unit_id: unitsByShort['Nos'].id,
        vendor_id: vendors[1].id,
        material_id: null,
        gst_applicable: true,
        gst_type: 'CGST_SGST',
        gst_percentage: 18,
        cgst_pct: 9,
        sgst_pct: 9,
        igst_pct: 0,
        price: 450.0,
      },
    ];

    for (const it of itemDefs) {
      const { price, ...itemFields } = it;
      const [itemRow] = await models.ItemMaster.findOrCreate({
        where: { short_code: itemFields.short_code },
        defaults: itemFields,
      });
      await models.VendorItemPrice.findOrCreate({
        where: { vendor_id: itemFields.vendor_id, item_id: itemRow.id },
        defaults: {
          vendor_id: itemFields.vendor_id,
          item_id: itemRow.id,
          price,
          remarks: 'Standard contract rate',
          status: 'Active',
        },
      });
    }
    console.log('Phase 1 Seed: Seeded vendors, items, and vendor item prices.');

    // 7. Sheet Inventory (SheetStock + SheetStockLedger)
    const stockDefs = [
      { material_id: materialsByName['MS'].id, thickness: 2.0, thickness_mm: 2.0, length_mm: 2500, width_mm: 1250, qty: 45, min: 10 },
      { material_id: materialsByName['MS'].id, thickness: 3.0, thickness_mm: 3.0, length_mm: 2500, width_mm: 1250, qty: 35, min: 10 },
      { material_id: materialsByName['MS'].id, thickness: 5.0, thickness_mm: 5.0, length_mm: 2500, width_mm: 1250, qty: 20, min: 5 },
      { material_id: materialsByName['SS 304'].id, thickness: 1.5, thickness_mm: 1.5, length_mm: 2500, width_mm: 1250, qty: 25, min: 5 },
      { material_id: materialsByName['SS 304'].id, thickness: 2.0, thickness_mm: 2.0, length_mm: 2500, width_mm: 1250, qty: 18, min: 5 },
      { material_id: materialsByName['Aluminium'].id, thickness: 3.0, thickness_mm: 3.0, length_mm: 2500, width_mm: 1250, qty: 15, min: 5 },
    ];
    for (const s of stockDefs) {
      const [stockRow, created] = await models.SheetStock.findOrCreate({
        where: {
          material_id: s.material_id,
          thickness_mm: s.thickness_mm,
          length_mm: s.length_mm,
          width_mm: s.width_mm,
        },
        defaults: {
          material_id: s.material_id,
          thickness: s.thickness,
          thickness_unit: 'mm',
          thickness_mm: s.thickness_mm,
          length_mm: s.length_mm,
          width_mm: s.width_mm,
          quantity_on_hand: s.qty,
          min_stock_level: s.min,
          remarks: 'Opening stock (Phase 1 dummy seed)',
          created_by: adminId,
        },
      });
      if (created) {
        await models.SheetStockLedger.create({
          sheet_stock_id: stockRow.id,
          transaction_type: 'IN',
          quantity: s.qty,
          balance_after: s.qty,
          reference_type: 'OPENING_STOCK',
          notes: 'Initial opening stock',
          created_by: adminId,
        });
      }
    }

    // 8. Customer Sheet Inventory (CustomerSheetStock + CustomerSheetStockLedger)
    const custStockDefs = [
      { customer_id: customers[0].id, material_id: materialsByName['MS'].id, thickness: 2.0, thickness_mm: 2.0, length_mm: 2500, width_mm: 1250, qty: 12 },
      { customer_id: customers[1].id, material_id: materialsByName['SS 304'].id, thickness: 1.5, thickness_mm: 1.5, length_mm: 2500, width_mm: 1250, qty: 8 },
    ];
    for (const cs of custStockDefs) {
      const [cRow, created] = await models.CustomerSheetStock.findOrCreate({
        where: {
          customer_id: cs.customer_id,
          material_id: cs.material_id,
          thickness_mm: cs.thickness_mm,
          length_mm: cs.length_mm,
          width_mm: cs.width_mm,
        },
        defaults: {
          customer_id: cs.customer_id,
          material_id: cs.material_id,
          thickness: cs.thickness,
          thickness_unit: 'mm',
          thickness_mm: cs.thickness_mm,
          length_mm: cs.length_mm,
          width_mm: cs.width_mm,
          quantity_on_hand: cs.qty,
          min_stock_level: 2,
          remarks: 'Customer supplied sheets (opening)',
          created_by: adminId,
        },
      });
      if (created) {
        await models.CustomerSheetStockLedger.create({
          customer_sheet_stock_id: cRow.id,
          transaction_type: 'IN',
          quantity: cs.qty,
          balance_after: cs.qty,
          reference_type: 'OPENING_STOCK',
          notes: 'Initial customer-supplied sheet stock',
          created_by: adminId,
        });
      }
    }
    console.log('Phase 1 Seed: Seeded sheet inventory and customer sheet inventory.');
  },

  async down() {
    console.log('Phase 1 dummy data seed down: use reset-db.js if a full reset is needed.');
  },
};
