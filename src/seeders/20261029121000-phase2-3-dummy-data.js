'use strict';

const models = require('../models');

/** @type {import('sequelize-cli').Seeder} */
module.exports = {
  async up() {
    const admin = await models.User.findOne({ where: { username: 'admin' } });
    const designer = await models.User.findOne({ where: { username: 'designer1' } });
    const cutOp = await models.User.findOne({ where: { username: 'cut_op1' } });
    const bendOp = await models.User.findOne({ where: { username: 'bend_op1' } });
    const cutQc = await models.User.findOne({ where: { username: 'cut_qc1' } });
    const bendQc = await models.User.findOne({ where: { username: 'bend_qc1' } });
    const dispatchUser = await models.User.findOne({ where: { username: 'dispatch1' } });

    const customers = await models.Customer.findAll({ order: [['id', 'ASC']] });
    const vendors = await models.VendorMaster.findAll({ order: [['id', 'ASC']] });
    const items = await models.ItemMaster.findAll({ order: [['id', 'ASC']] });
    const machines = await models.Machine.findAll({ order: [['id', 'ASC']] });

    if (!customers.length || !vendors.length || !items.length || !machines.length) {
      console.warn('Phase 2 & 3 Seed: Run Phase 1 seed first. Skipping.');
      return;
    }

    const laserMachine1 = machines.find((m) => m.type === 'Laser') || machines[0];
    const bendMachine1 = machines.find((m) => m.type === 'Bending') || machines[0];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    // =========================================================================
    // PHASE 2: Inquiries, Estimations, Quotations, Purchase Orders
    // =========================================================================

    const inquiryDefs = [
      {
        inquiry_code: 'INQ-000001',
        customer_id: customers[0].id,
        company_name: customers[0].company_name,
        customer_name: customers[0].contact_person,
        mobile: customers[0].mobile,
        email: customers[0].email,
        gst_number: customers[0].gst_number,
        address: customers[0].address,
        source: 'Email',
        status: 'Approved',
        notes: 'Laser cutting & CNC bending of MS 2mm control box enclosures (150 sets).',
      },
      {
        inquiry_code: 'INQ-000002',
        customer_id: customers[1].id,
        company_name: customers[1].company_name,
        customer_name: customers[1].contact_person,
        mobile: customers[1].mobile,
        email: customers[1].email,
        gst_number: customers[1].gst_number,
        address: customers[1].address,
        source: 'WhatsApp',
        status: 'Quoted',
        notes: 'SS 304 1.5mm hoppers and chutes laser cutting.',
      },
      {
        inquiry_code: 'INQ-000003',
        customer_id: customers[2].id,
        company_name: customers[2].company_name,
        customer_name: customers[2].contact_person,
        mobile: customers[2].mobile,
        email: customers[2].email,
        gst_number: customers[2].gst_number,
        address: customers[2].address,
        source: 'Manual',
        status: 'Estimated',
        notes: 'MS 3mm base plates and mounting brackets - 200 pcs.',
      },
      {
        inquiry_code: 'INQ-000004',
        customer_id: customers[3].id,
        company_name: customers[3].company_name,
        customer_name: customers[3].contact_person,
        mobile: customers[3].mobile,
        email: customers[3].email,
        gst_number: customers[3].gst_number,
        address: customers[3].address,
        source: 'Email',
        status: 'Received',
        notes: 'Urgent RFQ for tractor canopy brackets (MS 5mm).',
      },
    ];

    const inquiries = [];
    for (const inq of inquiryDefs) {
      const [row] = await models.Inquiry.findOrCreate({
        where: { inquiry_code: inq.inquiry_code },
        defaults: inq,
      });
      inquiries.push(row);
    }

    // Estimations for INQ-000001..000003
    const estimationDefs = [
      {
        estimation_code: 'EST-2026-000001',
        inquiry_id: inquiries[0].id,
        material_cost: 28000,
        cutting_cost: 8500,
        bending_cost: 4200,
        labour_cost: 1800,
        machine_cost: 2500,
        gas_cost: 1200,
        overhead_cost: 800,
        total_estimated_cost: 47000,
        profit_margin_pct: 20,
        quoted_price: 56400,
      },
      {
        estimation_code: 'EST-2026-000002',
        inquiry_id: inquiries[1].id,
        material_cost: 42000,
        cutting_cost: 11000,
        bending_cost: 5500,
        labour_cost: 2200,
        machine_cost: 3000,
        gas_cost: 1800,
        overhead_cost: 1000,
        total_estimated_cost: 66500,
        profit_margin_pct: 18,
        quoted_price: 78470,
      },
    ];
    for (const est of estimationDefs) {
      await models.Estimation.findOrCreate({
        where: { estimation_code: est.estimation_code },
        defaults: est,
      });
    }

    // Quotations
    const quotationDefs = [
      {
        quotation_number: 'QTN-2026-000001',
        quotation_date: todayStr,
        customer_id: customers[0].id,
        inquiry_id: inquiries[0].id,
        customer_name: customers[0].company_name,
        customer_address: customers[0].address,
        customer_gst_number: customers[0].gst_number,
        material_weight_kg: 450.0,
        material_cost: 27900,
        cutting_cost: 8500,
        punch_cost: 600,
        bending_cost: 4200,
        status: 'Approved',
        payment_terms: '50% Advance, Balance against delivery',
        notes: 'Delivery within 7 working days from PO.',
        terms_and_conditions: '1. GST 18% extra as applicable.\n2. Validity: 15 days.',
        extra_amount: 0,
        taxable_amount: 55000,
        tax_rate_pct: 18,
        cgst_amount: 4950,
        sgst_amount: 4950,
        igst_amount: 0,
        round_off: 0,
        grand_total: 64900,
        created_by: admin ? admin.id : null,
        lineItems: [
          { sr_no: 1, particular: 'MS 2mm Laser Cut & CNC Bent Control Panel Enclosure', quantity: 100, unit: 'NOS', rate: 550, amount: 55000 },
        ],
      },
      {
        quotation_number: 'QTN-2026-000002',
        quotation_date: todayStr,
        customer_id: customers[1].id,
        inquiry_id: inquiries[1].id,
        customer_name: customers[1].company_name,
        customer_address: customers[1].address,
        customer_gst_number: customers[1].gst_number,
        material_weight_kg: 195.0,
        material_cost: 41925,
        cutting_cost: 11000,
        punch_cost: 500,
        bending_cost: 5500,
        status: 'Sent',
        payment_terms: 'Against Delivery',
        notes: 'SS 304 2B finish with PVC film protection.',
        terms_and_conditions: '1. GST 18% extra.\n2. Transport extra at actuals.',
        extra_amount: 0,
        taxable_amount: 72000,
        tax_rate_pct: 18,
        cgst_amount: 6480,
        sgst_amount: 6480,
        igst_amount: 0,
        round_off: 0,
        grand_total: 84960,
        created_by: admin ? admin.id : null,
        lineItems: [
          { sr_no: 1, particular: 'SS 304 1.5mm Hopper Assembly Panels (Laser Cut + Bent)', quantity: 40, unit: 'SET', rate: 1800, amount: 72000 },
        ],
      },
    ];

    for (const q of quotationDefs) {
      const { lineItems, ...qData } = q;
      const [qRow, created] = await models.Quotation.findOrCreate({
        where: { quotation_number: qData.quotation_number },
        defaults: qData,
      });
      if (created) {
        for (const li of lineItems) {
          await models.QuotationItem.create({ ...li, quotation_id: qRow.id });
        }
      }
    }
    console.log('Phase 2 Seed: Seeded inquiries, estimations, and quotations.');

    // Purchase Orders
    const poDefs = [
      {
        po_number: 'PO-2026-000001',
        vendor_id: vendors[0].id,
        po_date: todayStr,
        expected_delivery_date: todayStr,
        remarks: 'Monthly MS sheet stock replenishment',
        status: 'Received',
        subtotal: 123000,
        total_gst: 22140,
        grand_total: 145140,
        lineItem: {
          item_id: items[0].id,
          item_name: items[0].item_name,
          unit_id: items[0].unit_id,
          quantity: 2000,
          quantity_received: 2000,
          quantity_accepted: 2000,
          thickness: 2.0,
          thickness_unit: 'mm',
          thickness_mm: 2.0,
          length_mm: 2500,
          width_mm: 1250,
          receive_closed: true,
          last_purchase_price: 61.0,
          current_purchase_price: 61.5,
          gst_applicable: true,
          gst_percentage: 18,
          cgst_pct: 9,
          sgst_pct: 9,
          igst_pct: 0,
          amount: 123000,
          cgst_amount: 11070,
          sgst_amount: 11070,
          igst_amount: 0,
          total_gst: 22140,
          grand_total: 145140,
        },
      },
      {
        po_number: 'PO-2026-000002',
        vendor_id: vendors[1].id,
        po_date: todayStr,
        expected_delivery_date: todayStr,
        remarks: 'SS 304 1.5mm sheets for upcoming enclosure batch',
        status: 'Ordered',
        subtotal: 106000,
        total_gst: 19080,
        grand_total: 125080,
        lineItem: {
          item_id: items[2].id,
          item_name: items[2].item_name,
          unit_id: items[2].unit_id,
          quantity: 500,
          quantity_received: 0,
          quantity_accepted: 0,
          thickness: 1.5,
          thickness_unit: 'mm',
          thickness_mm: 1.5,
          length_mm: 2500,
          width_mm: 1250,
          receive_closed: false,
          last_purchase_price: 210.0,
          current_purchase_price: 212.0,
          gst_applicable: true,
          gst_percentage: 18,
          cgst_pct: 9,
          sgst_pct: 9,
          igst_pct: 0,
          amount: 106000,
          cgst_amount: 9540,
          sgst_amount: 9540,
          igst_amount: 0,
          total_gst: 19080,
          grand_total: 125080,
        },
      },
    ];

    for (const po of poDefs) {
      const { lineItem, ...poData } = po;
      const [poRow, created] = await models.PurchaseOrder.findOrCreate({
        where: { po_number: poData.po_number },
        defaults: poData,
      });
      if (created && lineItem) {
        await models.PurchaseOrderItem.create({ ...lineItem, purchase_order_id: poRow.id });
      }
    }
    console.log('Phase 2 Seed: Seeded purchase orders.');

    // =========================================================================
    // PHASE 3: Job Cards across all workflow stages, QC Inspections, Invoices
    // =========================================================================

    const baseJobProps = {
      programmer_name: designer ? designer.full_name : 'Rohit Deshmukh',
      programmer_user_id: designer ? designer.id : null,
      assigned_by: admin ? admin.id : null,
      assigned_at: now,
      auto_card_drawing: true,
      with_material: false,
      gas_type: 'Nitrogen',
      machine_no: laserMachine1.id,
      machine_operator: cutOp ? cutOp.full_name : 'Sagar Patil',
      machine_operator_id: cutOp ? cutOp.id : null,
      bending_machine_no: bendMachine1.id,
      bending_operator: bendOp ? bendOp.full_name : 'Mahesh Jadhav',
      bending_operator_id: bendOp ? bendOp.id : null,
      job_date: todayStr,
      date_of_dispatch: todayStr,
      ready_for_cutting: true,
      designer_released_at: now,
      part_length_mm: 600,
      part_width_mm: 400,
      material_weight_kg: 120.5,
      material_cost: 7471,
      cutting_cost: 3200,
      punch_cost: 250,
      bending_cost: 1600,
      total_job_cost: 12521,
      cost_calculated_at: now,
    };

    const jobCardDefs = [
      {
        job_number: 'JC-2026-000001',
        customer_id: customers[0].id,
        material_name: 'MS',
        sub_material_name: 'CRCA',
        thickness_mm: 2.0,
        bending_required: true,
        priority: 'High',
        status: 'Pending',
        with_po: true,
        customer_po_no: 'APEX/PO/26-27/104',
        qty: 80,
        strokes: 320,
      },
      {
        job_number: 'JC-2026-000002',
        customer_id: customers[1].id,
        material_name: 'SS 304',
        sub_material_name: '2B Finish',
        thickness_mm: 1.5,
        bending_required: true,
        priority: 'Urgent',
        status: 'Cutting',
        cutting_status: 'in_progress',
        cutting_started_at: now,
        with_po: true,
        customer_po_no: 'SGF/PO/089',
        qty: 50,
        strokes: 200,
      },
      {
        job_number: 'JC-2026-000003',
        customer_id: customers[2].id,
        material_name: 'MS',
        sub_material_name: 'IS 2062 E250',
        thickness_mm: 3.0,
        bending_required: true,
        priority: 'Normal',
        status: 'Cutting QC',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'pending',
        with_po: false,
        qty: 120,
        strokes: 240,
      },
      {
        job_number: 'JC-2026-000004',
        customer_id: customers[3].id,
        material_name: 'MS',
        sub_material_name: 'HRPO',
        thickness_mm: 5.0,
        bending_required: true,
        priority: 'High',
        status: 'Bending',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'passed',
        cutting_qc_passed_at: now,
        cutting_qc_actual_qty: 60,
        cutting_qc_quality_check_at: now,
        cutting_qc_quality_check_by: cutQc ? cutQc.id : null,
        bending_status: 'in_progress',
        bending_started_at: now,
        with_po: true,
        customer_po_no: 'KAM/PO/412',
        qty: 60,
        strokes: 180,
      },
      {
        job_number: 'JC-2026-000005',
        customer_id: customers[4].id,
        material_name: 'MS',
        sub_material_name: 'CRCA',
        thickness_mm: 2.0,
        bending_required: true,
        priority: 'Normal',
        status: 'Bending QC',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'passed',
        cutting_qc_passed_at: now,
        cutting_qc_actual_qty: 100,
        cutting_qc_quality_check_at: now,
        cutting_qc_quality_check_by: cutQc ? cutQc.id : null,
        bending_status: 'completed',
        bending_started_at: now,
        bending_completed_at: now,
        bending_qc_status: 'pending',
        with_po: false,
        qty: 100,
        strokes: 400,
      },
      {
        job_number: 'JC-2026-000006',
        customer_id: customers[0].id,
        material_name: 'Aluminium',
        sub_material_name: 'AA 5052',
        thickness_mm: 3.0,
        bending_required: false,
        priority: 'Normal',
        status: 'Charges',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'passed',
        cutting_qc_passed_at: now,
        cutting_qc_actual_qty: 75,
        cutting_qc_quality_check_at: now,
        cutting_qc_quality_check_by: cutQc ? cutQc.id : null,
        with_po: false,
        qty: 75,
        strokes: 0,
      },
      {
        job_number: 'JC-2026-000007',
        customer_id: customers[1].id,
        material_name: 'MS',
        sub_material_name: 'CRCA',
        thickness_mm: 2.0,
        bending_required: true,
        priority: 'High',
        status: 'Invoicing',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'passed',
        cutting_qc_passed_at: now,
        cutting_qc_actual_qty: 90,
        cutting_qc_quality_check_at: now,
        cutting_qc_quality_check_by: cutQc ? cutQc.id : null,
        bending_status: 'completed',
        bending_started_at: now,
        bending_completed_at: now,
        bending_qc_status: 'passed',
        bending_qc_passed_at: now,
        bending_qc_actual_strokes: 360,
        bending_qc_quality_check_at: now,
        bending_qc_quality_check_by: bendQc ? bendQc.id : null,
        charge_qty: 90,
        unit_price: 220,
        charges_amount: 19800,
        charges_marked_at: now,
        charges_marked_by: admin ? admin.id : null,
        with_po: true,
        customer_po_no: 'SGF/PO/092',
        qty: 90,
        strokes: 360,
      },
      {
        job_number: 'JC-2026-000008',
        customer_id: customers[2].id,
        material_name: 'SS 304',
        sub_material_name: '2B Finish',
        thickness_mm: 2.0,
        bending_required: true,
        priority: 'Normal',
        status: 'Completed',
        cutting_status: 'completed',
        cutting_started_at: now,
        cutting_completed_at: now,
        cutting_completed_cycles: 1,
        cutting_qc_status: 'passed',
        cutting_qc_passed_at: now,
        cutting_qc_actual_qty: 50,
        cutting_qc_quality_check_at: now,
        cutting_qc_quality_check_by: cutQc ? cutQc.id : null,
        bending_status: 'completed',
        bending_started_at: now,
        bending_completed_at: now,
        bending_qc_status: 'passed',
        bending_qc_passed_at: now,
        bending_qc_actual_strokes: 200,
        bending_qc_quality_check_at: now,
        bending_qc_quality_check_by: bendQc ? bendQc.id : null,
        charge_qty: 50,
        unit_price: 600,
        charges_amount: 30000,
        charges_marked_at: now,
        charges_marked_by: admin ? admin.id : null,
        billing_status: 'BILLED',
        invoice_number: 'INV-2026-000001',
        invoice_date: todayStr,
        dispatch_status: 'dispatched',
        dispatch_user_id: dispatchUser ? dispatchUser.id : null,
        dispatch_user: dispatchUser ? dispatchUser.full_name : 'Vikas More',
        dispatch_assigned_at: now,
        dispatch_assigned_by: admin ? admin.id : null,
        challan_number: 'DC-2026-000001',
        challan_date: todayStr,
        vehicle_number: 'MH-12-AB-4567',
        driver_name: 'Ramesh',
        transporter_name: 'FastTrack Logistics',
        dispatched_at: now,
        with_po: true,
        customer_po_no: 'VIE/PO/2026/55',
        qty: 50,
        strokes: 200,
      },
    ];

    const createdJobs = [];
    for (const jc of jobCardDefs) {
      const { qty, strokes, ...jcFields } = jc;
      const cust = customers.find((c) => c.id === jcFields.customer_id);
      const [jobRow, created] = await models.JobCard.findOrCreate({
        where: { job_number: jcFields.job_number },
        defaults: {
          ...baseJobProps,
          customer_email: cust ? cust.email : null,
          customer_mobile: cust ? cust.mobile : null,
          customer_address: cust ? cust.address : null,
          ...jcFields,
        },
      });
      createdJobs.push(jobRow);

      if (created) {
        await models.JobCardProcess.create({
          job_card_id: jobRow.id,
          particular: 'Job Qty',
          required_qty: qty,
          actual_qty: jcFields.cutting_qc_actual_qty || 0,
          remark: 'Laser cutting parts',
        });
        if (strokes > 0) {
          await models.JobCardProcess.create({
            job_card_id: jobRow.id,
            particular: 'Bending Stroke',
            required_qty: strokes,
            actual_qty: jcFields.bending_qc_actual_strokes || 0,
            remark: 'CNC press brake strokes',
          });
        }

        if (jcFields.cutting_qc_status === 'passed') {
          await models.QCInspection.create({
            job_card_id: jobRow.id,
            inspection_type: 'Cutting',
            status: 'Passed',
            inspector_id: cutQc ? cutQc.id : null,
            inspected_at: now,
            accepted_qty: qty,
            rejected_qty: 0,
            rework_qty: 0,
            remarks: 'Dimensions and edge quality verified OK.',
          });
        }
      }
    }

    // Create Tax Invoice & Payment for JC-2026-000008 (completed job)
    const completedJob = createdJobs[createdJobs.length - 1];
    if (completedJob) {
      const [invRow, invCreated] = await models.Invoice.findOrCreate({
        where: { invoice_number: 'INV-2026-000001' },
        defaults: {
          job_card_id: completedJob.id,
          customer_id: completedJob.customer_id,
          invoice_number: 'INV-2026-000001',
          invoice_type: 'Tax Invoice',
          subtotal: 30000,
          tax_rate_pct: 18,
          taxable_amount: 30000,
          cgst: 2700,
          sgst: 2700,
          igst: 0,
          tax_amount: 5400,
          total_amount: 35400,
          invoice_date: todayStr,
          due_date: todayStr,
          status: 'Partially Paid',
          created_by: admin ? admin.id : null,
        },
      });

      if (invCreated) {
        await completedJob.update({ tax_invoice_id: invRow.id });
        await models.InvoiceJobCard.create({
          invoice_id: invRow.id,
          job_card_id: completedJob.id,
          subtotal: 30000,
          discount: 0,
          taxable_amount: 30000,
          tax_amount: 5400,
          total_amount: 35400,
        });
        await models.InvoiceItem.create({
          invoice_id: invRow.id,
          job_card_id: completedJob.id,
          item_name: 'SS 304 2mm Laser Cut & Bent Enclosure Panels',
          description: 'Job Card JC-2026-000008',
          quantity: 50,
          unit: 'Nos',
          rate: 600,
          discount: 0,
          tax_rate: 18,
          tax_amount: 5400,
          amount: 35400,
        });
        await models.Payment.create({
          payment_code: 'PAY-2026-000001',
          invoice_id: invRow.id,
          customer_id: completedJob.customer_id,
          amount: 20000,
          payment_date: todayStr,
          payment_mode: 'Bank Transfer',
          reference_no: 'NEFT-UTR-99887766',
        });
        await models.Customer.update(
          { outstanding_amount: 15400 },
          { where: { id: completedJob.customer_id } }
        );
      }
    }

    console.log('Phase 3 Seed: Seeded 8 job cards across all stages, QC records, invoice, and payment.');
  },

  async down() {
    console.log('Phase 2 & 3 dummy data seed down: use reset-db.js if a full reset is needed.');
  },
};
