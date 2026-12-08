const { generateSequentialCode } = require('./poHelpers');
const { isJobCardLocked, formatAttachment } = require('./jobCardCreationHelpers');

const USER_SUMMARY_ATTRIBUTES = ['id', 'full_name', 'username', 'user_code'];

const JOB_CARD_LIST_ATTRIBUTES = [
  'id',
  'job_number',
  'customer_id',
  'drawing_id',
  'material_name',
  'sub_material_name',
  'sub_material_id',
  'thickness_mm',
  'gas_type',
  'with_material',
  'machine_no',
  'machine_type',
  'machine_operator',
  'machine_operator_id',
  'bending_required',
  'bending_operator',
  'bending_operator_id',
  'programmer_user_id',
  'assigned_by',
  'assigned_at',
  'is_paused',
  'priority',
  'pause_reason',
  'pause_reason_note',
  'cutting_started_at',
  'cutting_completed_at',
  'cutting_repetition_cycles',
  'cutting_completed_cycles',
  'cutting_qc_status',
  'cutting_qc_reject_reason',
  'cutting_qc_reject_note',
  'cutting_qc_passed_at',
  'cutting_qc_rejected_at',
  'cutting_qc_actual_qty',
  'cutting_qc_qty_deviation_reason',
  'cutting_qc_quality_check_at',
  'cutting_qc_quality_check_by',
  'cutting_qc_material_name',
  'cutting_qc_thickness_mm',
  'bending_qc_actual_strokes',
  'bending_qc_stroke_deviation_reason',
  'bending_qc_quality_check_at',
  'bending_qc_quality_check_by',
  'is_qc_blocked',
  'qc_block_reason',
  'qc_block_stage',
  'qc_blocked_at',
  'qc_blocked_by',
  'qc_unblocked_at',
  'qc_unblocked_by',
  'charge_qty',
  'unit_price',
  'charges_amount',
  'po_job_card_count',
  'po_total_qty',
  'po_total_amount',
  'part_length_mm',
  'part_width_mm',
  'material_weight_kg',
  'material_cost',
  'cutting_cost',
  'punch_cost',
  'bending_cost',
  'total_job_cost',
  'cost_calculated_at',
  'charges_marked_at',
  'charges_marked_by',
  'bending_machine_no',
  'bending_started_at',
  'bending_completed_at',
  'bending_qc_status',
  'bending_qc_reject_reason',
  'bending_qc_reject_note',
  'bending_qc_passed_at',
  'bending_qc_rejected_at',
  'actual_parts_bent',
  'actual_bends_per_part',
  'bending_qc_deviation_reason',
  'status',
  'date_of_dispatch',
  'dispatch_status',
  'dispatch_user_id',
  'dispatch_user',
  'dispatch_assigned_at',
  'dispatch_assigned_by',
  'tax_invoice_id',
  'billing_status',
  'delivery_challan_invoice_id',
  'challan_number',
  'challan_date',
  'vehicle_number',
  'driver_name',
  'transporter_name',
  'lr_number',
  'dispatched_at',
  'job_date',
  'is_draft',
  'ready_for_cutting',
  'designer_released_at',
  'with_po',
  'customer_po_no',
  'created_at',
  'updated_at',
];

const JOB_CARD_DETAIL_ATTRIBUTES = [
  ...JOB_CARD_LIST_ATTRIBUTES,
  'programmer_name',
  'auto_card_drawing',
  'bending_drawing_attached',
  'fabrication_required',
  'fabrication_qty',
  'powder_coating_required',
  'powder_coating_qty',
  'customer_challan_no',
  'our_bill_challan',
  'billing_date',
  'job_date',
  'is_draft',
  'customer_email',
  'customer_mobile',
  'customer_address',
  'invoice_number',
  'invoice_date',
  'bill_number',
  'bill_date',
  'cutting_status',
  'cutting_remarks',
  'bending_status',
  'bending_remarks',
  'cutting_qc_remarks',
  'bending_qc_remarks',
];

const CUSTOMER_ATTRIBUTES = ['id', 'name', 'company_name', 'mobile', 'email', 'address', 'gst_number'];
const DRAWING_ATTRIBUTES = ['id', 'drawing_code', 'filename', 'file_type', 'version', 'file_path'];
const PROCESS_ATTRIBUTES = ['id', 'job_card_id', 'particular', 'required_qty', 'actual_qty', 'remark'];
const ATTACHMENT_ATTRIBUTES = ['id', 'job_card_id', 'attachment_type', 'filename', 'file_path', 'file_size', 'uploaded_by', 'created_at'];
const INVOICE_SUMMARY_ATTRIBUTES = ['id', 'job_card_id', 'customer_id', 'invoice_number', 'invoice_type', 'subtotal', 'tax_rate_pct', 'tax_amount', 'total_amount', 'status', 'invoice_date', 'due_date', 'created_at'];

function formatInvoiceSummary(invoice) {
  if (!invoice) return null;
  const plain = invoice.get ? invoice.get({ plain: true }) : invoice;
  return {
    id: plain.id,
    invoice_number: plain.invoice_number,
    invoice_type: plain.invoice_type,
    subtotal: plain.subtotal,
    tax_rate_pct: plain.tax_rate_pct,
    tax_amount: plain.tax_amount,
    total_amount: plain.total_amount,
    status: plain.status,
    invoice_date: plain.invoice_date || plain.created_at,
  };
}

function formatUserSummary(user) {
  if (!user) return null;
  const plain = user.get ? user.get({ plain: true }) : user;
  return {
    id: plain.id,
    full_name: plain.full_name,
    username: plain.username,
    user_code: plain.user_code,
  };
}

async function generateJobNumber(JobCard) {
  return generateSequentialCode(JobCard, 'job_number', 'JC');
}

function getBaseJobQuantity(processes) {
  const jobQty = (processes || []).find((process) => process.particular === 'Job Qty');
  return jobQty?.required_qty ?? null;
}

function getCuttingRepetitionCycles(jobCard) {
  const parsed = parseInt(jobCard?.cutting_repetition_cycles, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function getJobQuantity(processes, jobCard = null) {
  const baseQty = getBaseJobQuantity(processes);
  if (baseQty === null || baseQty === undefined) {
    return null;
  }
  const numericBase = Number(baseQty);
  if (!Number.isFinite(numericBase)) {
    return null;
  }
  const cycles = getCuttingRepetitionCycles(jobCard);
  return numericBase * cycles;
}

function getExpectedPartQuantity(jobCard, processes = jobCard?.processes) {
  return getJobQuantity(processes, jobCard);
}

function getBendingStrokes(processes) {
  const bendingStrokes = (processes || []).find((process) => process.particular === 'Bending Stroke');
  return bendingStrokes?.required_qty ?? null;
}

function formatMachineSummary(machine) {
  if (!machine) return null;
  const plain = machine.get ? machine.get({ plain: true }) : machine;
  return {
    id: plain.id,
    name: plain.name,
    capacity: plain.capacity || null,
  };
}

function formatMachineLabel(machineNo, machine) {
  const summary = formatMachineSummary(machine);
  if (summary?.name) {
    return summary.capacity ? `${summary.name} (${summary.capacity})` : summary.name;
  }
  if (!machineNo) return 'Unassigned';
  return `M/C No. ${machineNo}`;
}

function formatBendingMachineLabel(machineNo, machine) {
  const summary = formatMachineSummary(machine);
  if (summary?.name) {
    return summary.capacity ? `${summary.name} (${summary.capacity})` : summary.name;
  }
  if (!machineNo) return 'Unassigned';
  return `Bending M/C ${machineNo}`;
}

function formatDispatchStatusLabel(jobCard) {
  if (jobCard.status === 'Completed') return 'Dispatched';
  if (jobCard.dispatch_status === 'ready_to_dispatch') return 'Ready to Dispatch';
  if (jobCard.dispatch_status === 'ready_for_dispatch') return 'Ready for Dispatch';
  if (jobCard.status === 'Dispatch') return 'In Dispatch';
  return 'N/A';
}

function resolveJobCardSubCategories(plain) {
  if (Array.isArray(plain.subCategories) && plain.subCategories.length) {
    return plain.subCategories
      .filter((sub) => sub && (sub.id != null || sub.name))
      .map((sub) => ({ id: sub.id, name: sub.name }));
  }
  if (plain.sub_material_id || plain.sub_material_name) {
    return [{
      id: plain.sub_material_id || null,
      name: plain.sub_material_name || '',
    }].filter((sub) => sub.id || sub.name);
  }
  return [];
}

function formatJobCardListItem(jobCard) {
  const plain = jobCard.get ? jobCard.get({ plain: true }) : jobCard;
  const processes = plain.processes || [];
  const subCategories = resolveJobCardSubCategories(plain);
  const subCategoryIds = subCategories.map((sub) => sub.id).filter((id) => id != null);
  // Display-only join for existing list/view/print UIs; DB stores relational rows + primary legacy fields.
  const subMaterialDisplay = subCategories.length
    ? subCategories.map((sub) => sub.name).filter(Boolean).join(', ')
    : (plain.sub_material_name || null);
  return {
    id: plain.id,
    job_number: plain.job_number,
    customer_id: plain.customer_id,
    drawing_id: plain.drawing_id,
    material_name: plain.material_name,
    sub_material_name: subMaterialDisplay || null,
    sub_material_id: subCategoryIds[0] || plain.sub_material_id || null,
    sub_categories: subCategories,
    sub_category_ids: subCategoryIds,
    thickness_mm: plain.thickness_mm,
    gas_type: plain.gas_type,
    with_material: Boolean(plain.with_material),
    machine_no: plain.machine_no,
    machine_type: plain.machine_type || 'Laser',
    machine: formatMachineSummary(plain.machine),
    machine_label: formatMachineLabel(plain.machine_no, plain.machine),
    machine_operator: plain.machine_operator,
    machine_operator_id: plain.machine_operator_id,
    bending_required: plain.bending_required,
    bending_operator: plain.bending_operator,
    bending_operator_id: plain.bending_operator_id,
    programmer_user_id: plain.programmer_user_id,
    assigned_by: plain.assigned_by,
    assigned_at: plain.assigned_at,
    is_paused: plain.is_paused,
    priority: plain.priority || 'Normal',
    pause_reason: plain.pause_reason,
    pause_reason_note: plain.pause_reason_note,
    cutting_started_at: plain.cutting_started_at,
    cutting_completed_at: plain.cutting_completed_at,
    cutting_repetition_cycles: getCuttingRepetitionCycles(plain),
    cutting_completed_cycles: Number(plain.cutting_completed_cycles) || 0,
    cutting_qc_status: plain.cutting_qc_status,
    cutting_qc_reject_reason: plain.cutting_qc_reject_reason,
    cutting_qc_reject_note: plain.cutting_qc_reject_note,
    cutting_qc_passed_at: plain.cutting_qc_passed_at,
    cutting_qc_rejected_at: plain.cutting_qc_rejected_at,
    cutting_qc_actual_qty: plain.cutting_qc_actual_qty,
    cutting_qc_qty_deviation_reason: plain.cutting_qc_qty_deviation_reason,
    cutting_qc_quality_check_at: plain.cutting_qc_quality_check_at,
    cutting_qc_quality_check_by: plain.cutting_qc_quality_check_by,
    cutting_qc_material_name: plain.cutting_qc_material_name,
    cutting_qc_thickness_mm: plain.cutting_qc_thickness_mm,
    bending_qc_actual_strokes: plain.bending_qc_actual_strokes,
    bending_qc_stroke_deviation_reason: plain.bending_qc_stroke_deviation_reason,
    bending_qc_quality_check_at: plain.bending_qc_quality_check_at,
    bending_qc_quality_check_by: plain.bending_qc_quality_check_by,
    is_qc_blocked: Boolean(plain.is_qc_blocked),
    qc_block_reason: plain.qc_block_reason,
    qc_block_stage: plain.qc_block_stage,
    qc_blocked_at: plain.qc_blocked_at,
    qc_blocked_by: plain.qc_blocked_by,
    qc_unblocked_at: plain.qc_unblocked_at,
    qc_unblocked_by: plain.qc_unblocked_by,
    charge_qty: plain.charge_qty,
    unit_price: plain.unit_price,
    charges_amount: plain.charges_amount,
    po_job_card_count: plain.po_job_card_count != null ? Number(plain.po_job_card_count) : null,
    po_total_qty: plain.po_total_qty != null ? Number(plain.po_total_qty) : null,
    po_total_amount: plain.po_total_amount != null ? Number(plain.po_total_amount) : null,
    part_length_mm: plain.part_length_mm,
    part_width_mm: plain.part_width_mm,
    material_weight_kg: plain.material_weight_kg,
    material_cost: plain.material_cost,
    cutting_cost: plain.cutting_cost,
    punch_cost: plain.punch_cost,
    bending_cost: plain.bending_cost,
    total_job_cost: plain.total_job_cost,
    cost_calculated_at: plain.cost_calculated_at,
    charges_marked_at: plain.charges_marked_at,
    charges_marked_by: plain.charges_marked_by,
    bending_machine_no: plain.bending_machine_no,
    bendingMachine: formatMachineSummary(plain.bendingMachine),
    bending_started_at: plain.bending_started_at,
    bending_completed_at: plain.bending_completed_at,
    bending_qc_status: plain.bending_qc_status,
    bending_qc_reject_reason: plain.bending_qc_reject_reason,
    bending_qc_reject_note: plain.bending_qc_reject_note,
    bending_qc_passed_at: plain.bending_qc_passed_at,
    bending_qc_rejected_at: plain.bending_qc_rejected_at,
    actual_parts_bent: plain.actual_parts_bent,
    actual_bends_per_part: plain.actual_bends_per_part,
    bending_qc_deviation_reason: plain.bending_qc_deviation_reason,
    bending_machine_label: formatBendingMachineLabel(plain.bending_machine_no, plain.bendingMachine),
    status: plain.status,
    billing_status: plain.billing_status || 'UNBILLED',
    date_of_dispatch: plain.date_of_dispatch,
    dispatch_status: plain.dispatch_status,
    dispatch_user_id: plain.dispatch_user_id || null,
    dispatch_user: plain.dispatch_user || null,
    dispatch_assigned_at: plain.dispatch_assigned_at || null,
    dispatch_assigned_by: plain.dispatch_assigned_by || null,
    tax_invoice_id: plain.tax_invoice_id,
    delivery_challan_invoice_id: plain.delivery_challan_invoice_id,
    challan_number: plain.challan_number,
    challan_date: plain.challan_date,
    vehicle_number: plain.vehicle_number,
    driver_name: plain.driver_name,
    transporter_name: plain.transporter_name,
    lr_number: plain.lr_number,
    challan_remarks: plain.challan_remarks,
    dispatched_at: plain.dispatched_at,
    dispatch_status_label: formatDispatchStatusLabel(plain),
    job_date: plain.job_date,
    is_draft: plain.is_draft,
    is_locked: isJobCardLocked(plain),
    ready_for_cutting: Boolean(plain.ready_for_cutting),
    designer_released_at: plain.designer_released_at,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    base_job_qty: getBaseJobQuantity(processes),
    expected_total_qty: getJobQuantity(processes, plain),
    job_qty: getJobQuantity(processes, plain),
    bending_strokes: getBendingStrokes(processes),
    with_po: Boolean(plain.with_po),
    customer_po_no: plain.customer_po_no,
    customer: plain.customer || null,
    drawing: plain.drawing || null,
    machineOperatorUser: formatUserSummary(plain.machineOperatorUser),
    bendingOperatorUser: formatUserSummary(plain.bendingOperatorUser),
    programmerUser: formatUserSummary(plain.programmerUser),
    assignedByUser: formatUserSummary(plain.assignedByUser),
    qualityCheckInspector: formatUserSummary(plain.qualityCheckInspector),
    bendingQualityCheckInspector: formatUserSummary(plain.bendingQualityCheckInspector),
    chargesMarkedByUser: formatUserSummary(plain.chargesMarkedByUser),
    dispatchUser: formatUserSummary(plain.dispatchUser),
    dispatchAssignedByUser: formatUserSummary(plain.dispatchAssignedByUser),
  };
}

function formatJobCardDetail(jobCard) {
  const plain = jobCard.get ? jobCard.get({ plain: true }) : jobCard;
  return {
    ...formatJobCardListItem(jobCard),
    programmer_name: plain.programmer_name,
    auto_card_drawing: plain.auto_card_drawing,
    with_material: plain.with_material,
    with_po: plain.with_po,
    bending_drawing_attached: plain.bending_drawing_attached,
    fabrication_required: plain.fabrication_required,
    fabrication_qty: plain.fabrication_qty,
    powder_coating_required: plain.powder_coating_required,
    powder_coating_qty: plain.powder_coating_qty,
    customer_challan_no: plain.customer_challan_no,
    our_bill_challan: plain.our_bill_challan,
    customer_po_no: plain.customer_po_no,
    billing_date: plain.billing_date,
    job_date: plain.job_date,
    is_draft: plain.is_draft,
    is_locked: isJobCardLocked(plain),
    customer_email: plain.customer_email,
    customer_mobile: plain.customer_mobile,
    customer_address: plain.customer_address,
    invoice_number: plain.invoice_number,
    invoice_date: plain.invoice_date,
    bill_number: plain.bill_number,
    bill_date: plain.bill_date,
    cutting_status: plain.cutting_status,
    cutting_remarks: plain.cutting_remarks,
    bending_status: plain.bending_status,
    bending_remarks: plain.bending_remarks,
    cutting_qc_remarks: plain.cutting_qc_remarks,
    bending_qc_remarks: plain.bending_qc_remarks,
    cutting_qc_actual_qty: plain.cutting_qc_actual_qty,
    cutting_qc_qty_deviation_reason: plain.cutting_qc_qty_deviation_reason,
    cutting_qc_quality_check_at: plain.cutting_qc_quality_check_at,
    cutting_qc_quality_check_by: plain.cutting_qc_quality_check_by,
    cutting_qc_material_name: plain.cutting_qc_material_name,
    cutting_qc_thickness_mm: plain.cutting_qc_thickness_mm,
    bending_qc_actual_strokes: plain.bending_qc_actual_strokes,
    bending_qc_stroke_deviation_reason: plain.bending_qc_stroke_deviation_reason,
    bending_qc_quality_check_at: plain.bending_qc_quality_check_at,
    bending_qc_quality_check_by: plain.bending_qc_quality_check_by,
    is_qc_blocked: Boolean(plain.is_qc_blocked),
    qc_block_reason: plain.qc_block_reason,
    qc_block_stage: plain.qc_block_stage,
    qc_blocked_at: plain.qc_blocked_at,
    qc_blocked_by: plain.qc_blocked_by,
    qc_unblocked_at: plain.qc_unblocked_at,
    qc_unblocked_by: plain.qc_unblocked_by,
    processes: plain.processes || [],
    attachments: (plain.attachments || []).map(formatAttachment),
    productionReport: plain.productionReport || null,
    taxInvoice: formatInvoiceSummary(plain.taxInvoice),
    deliveryChallanInvoice: formatInvoiceSummary(plain.deliveryChallanInvoice),
    billing_status: plain.billing_status || 'UNBILLED',
  };
}

function jobCardStatusAt(job) {
  if (!job) return null;
  if (job.is_qc_blocked) return job.qc_blocked_at || job.updated_at || null;
  if (job.qc_rework) {
    return job.cutting_qc_rejected_at || job.bending_qc_rejected_at || job.updated_at || null;
  }
  if (job.is_paused) return job.updated_at || null;

  switch (job.status) {
    case 'Pending':
      return job.created_at || job.job_date || null;
    case 'Cutting':
      return job.cutting_started_at || job.designer_released_at || job.updated_at || null;
    case 'Cutting QC':
      return job.cutting_completed_at || job.cutting_qc_quality_check_at || job.updated_at || null;
    case 'Bending':
      return job.bending_started_at || job.updated_at || null;
    case 'Bending QC':
      return job.bending_completed_at || job.bending_qc_quality_check_at || job.updated_at || null;
    case 'Charges':
      return job.charges_marked_at
        || job.bending_qc_passed_at
        || job.cutting_qc_passed_at
        || job.cost_calculated_at
        || job.updated_at
        || null;
    case 'Invoicing':
      return job.charges_marked_at || job.updated_at || null;
    case 'Dispatch':
      return job.dispatch_assigned_at || job.dispatched_at || job.updated_at || null;
    case 'Completed':
      return job.dispatched_at || job.updated_at || null;
    case 'Cancelled':
      return job.updated_at || null;
    default:
      return job.updated_at || job.created_at || null;
  }
}

function formatJobCardStatusAt(job) {
  const at = jobCardStatusAt(job);
  if (!at) return '';
  return new Date(at).toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function assignmentIncludes() {
  const { User, Machine } = require('../models');
  return [
    { model: Machine, as: 'machine', attributes: ['id', 'name', 'capacity'] },
    { model: Machine, as: 'bendingMachine', attributes: ['id', 'name', 'capacity'] },
    { model: User, as: 'machineOperatorUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'bendingOperatorUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'programmerUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'assignedByUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'qualityCheckInspector', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'bendingQualityCheckInspector', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'chargesMarkedByUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'dispatchUser', attributes: USER_SUMMARY_ATTRIBUTES },
    { model: User, as: 'dispatchAssignedByUser', attributes: USER_SUMMARY_ATTRIBUTES },
  ];
}

module.exports = {
  generateJobNumber,
  getBaseJobQuantity,
  getCuttingRepetitionCycles,
  getExpectedPartQuantity,
  getJobQuantity,
  getBendingStrokes,
  formatMachineLabel,
  formatBendingMachineLabel,
  formatDispatchStatusLabel,
  formatInvoiceSummary,
  INVOICE_SUMMARY_ATTRIBUTES,
  JOB_CARD_LIST_ATTRIBUTES,
  JOB_CARD_DETAIL_ATTRIBUTES,
  CUSTOMER_ATTRIBUTES,
  DRAWING_ATTRIBUTES,
  PROCESS_ATTRIBUTES,
  ATTACHMENT_ATTRIBUTES,
  USER_SUMMARY_ATTRIBUTES,
  formatJobCardListItem,
  formatJobCardDetail,
  assignmentIncludes,
  jobCardStatusAt,
  formatJobCardStatusAt,
};
