const { Op, Transaction } = require('sequelize');
const { sequelize, Quotation, QuotationItem, Customer, JobCard, MaterialMaster, CustomerMaterialRate } = require('../models');
const { parseProductionReportFile } = require('./productionReportParser.service');
const normalizer = require('./productionReportNormalizer.service');
const { validateProductionReportUpload } = require('../validations/productionReport.validation');
const {
  calculateJobCost,
  resolveChargeInputDimensions,
  resolveCostThicknessMm,
  resolveCustomerMaterialPricing,
  roundCurrency,
} = require('./jobCostCalculation.service');
const { decimalToNumber } = require('../utils/decimalHelpers');

const COMPANY_GSTIN_STATE = '27';
const TAX_RATE = 18;
const STATUSES = ['Draft', 'Sent', 'Approved', 'Rejected'];
const LOCKED_STATUSES = ['Approved', 'Rejected'];

const DEFAULT_PAYMENT_TERMS = '50% advance before start of work';
const DEFAULT_TERMS = [
  '1. Order Confirmation - Confirmation mail is must for start of work.',
  '2. Payment Terms - 50% Advance Payment before start of work.',
  '3. Payment Terms - Goods will be delivered after realization of payment.',
  '4. Delivery Condition - Courier charges / transport charges extra at actual.',
].join('\n');

function roundMoney(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
}

function money(value) {
  return roundMoney(value);
}

function gstStateCode(gstNumber) {
  const value = String(gstNumber || '').trim().toUpperCase();
  if (value.length < 2) return null;
  return value.slice(0, 2);
}

function calculateTotals(items, extraAmount, customerGstNumber, discountAmount = 0) {
  const taxable = roundMoney(items.reduce((sum, item) => sum + item.amount, 0));
  const extra = roundMoney(extraAmount);
  const discount = roundMoney(discountAmount);
  if (discount > roundMoney(taxable + extra)) {
    throw new Error('Discount cannot be more than the total amount');
  }
  const base = roundMoney(taxable + extra - discount);
  const taxAmount = roundMoney((base * TAX_RATE) / 100);
  const customerState = gstStateCode(customerGstNumber);
  const intraState = !customerState || customerState === COMPANY_GSTIN_STATE;

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (intraState) {
    cgst = roundMoney(taxAmount / 2);
    sgst = roundMoney(taxAmount - cgst);
  } else {
    igst = taxAmount;
  }

  const exactGrand = roundMoney(base + cgst + sgst + igst);
  const grandTotal = Math.round(exactGrand);
  const roundOff = roundMoney(grandTotal - exactGrand);

  return {
    taxable_amount: taxable,
    extra_amount: extra,
    discount_amount: discount,
    tax_rate_pct: TAX_RATE,
    cgst_amount: cgst,
    sgst_amount: sgst,
    igst_amount: igst,
    round_off: roundOff,
    grand_total: grandTotal,
  };
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('Add at least one quotation item');
  }

  return rawItems.map((item, index) => {
    const particular = String(item.particular || '').trim();
    const quantity = Number(item.quantity);
    const rate = Number(item.rate);
    const unit = String(item.unit || 'SET').trim().toUpperCase() || 'SET';

    if (!particular) {
      throw new Error(`Item ${index + 1} needs a description`);
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Item ${index + 1} needs a quantity greater than 0`);
    }
    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error(`Item ${index + 1} needs a rate of 0 or more`);
    }

    return {
      sr_no: index + 1,
      particular,
      quantity: roundMoney(quantity),
      unit: unit.slice(0, 20),
      rate: roundMoney(rate),
      amount: roundMoney(quantity * rate),
    };
  });
}

function formatItem(item) {
  const plain = item.get ? item.get({ plain: true }) : item;
  return {
    id: plain.id,
    sr_no: plain.sr_no,
    particular: plain.particular,
    quantity: money(plain.quantity),
    unit: plain.unit,
    rate: money(plain.rate),
    amount: money(plain.amount),
  };
}

function formatQuotation(quotation) {
  const plain = quotation.get ? quotation.get({ plain: true }) : quotation;
  return {
    id: plain.id,
    quotation_number: plain.quotation_number,
    quotation_date: plain.quotation_date,
    customer_id: plain.customer_id,
    customer_name: plain.customer_name,
    customer_address: plain.customer_address || '',
    customer_gst_number: plain.customer_gst_number || '',
    status: plain.status,
    payment_terms: plain.payment_terms || '',
    notes: plain.notes || '',
    terms_and_conditions: plain.terms_and_conditions || '',
    extra_amount: money(plain.extra_amount),
    discount_amount: money(plain.discount_amount),
    taxable_amount: money(plain.taxable_amount),
    tax_rate_pct: money(plain.tax_rate_pct),
    cgst_amount: money(plain.cgst_amount),
    sgst_amount: money(plain.sgst_amount),
    igst_amount: money(plain.igst_amount),
    round_off: money(plain.round_off),
    grand_total: money(plain.grand_total),
    job_card_id: plain.job_card_id || null,
    inquiry_id: plain.inquiry_id || null,
    job_number: plain.jobCard?.job_number || null,
    report_filename: plain.report_filename || '',
    material_weight_kg: plain.material_weight_kg != null ? Number(plain.material_weight_kg) : null,
    material_cost: plain.material_cost != null ? money(plain.material_cost) : null,
    cutting_cost: plain.cutting_cost != null ? money(plain.cutting_cost) : null,
    punch_cost: plain.punch_cost != null ? money(plain.punch_cost) : null,
    bending_cost: plain.bending_cost != null ? money(plain.bending_cost) : null,
    fabrication_cost: plain.fabrication_cost != null ? money(plain.fabrication_cost) : null,
    powder_coating_cost: plain.powder_coating_cost != null ? money(plain.powder_coating_cost) : null,
    welding_required: Boolean(plain.welding_required),
    welding_type: plain.welding_type || null,
    welding_cost: plain.welding_cost != null ? money(plain.welding_cost) : null,
    items: (plain.items || []).map(formatItem),
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

async function nextQuotationNumber(transaction) {
  const latest = await Quotation.findOne({
    attributes: ['id'],
    order: [['id', 'DESC']],
    transaction,
    lock: Transaction.LOCK.UPDATE,
  });
  const next = (latest?.id || 0) + 1;
  return `Q-${String(next).padStart(4, '0')}`;
}

async function readHeader(data) {
  const customerId = parseInt(data.customer_id, 10);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error('Customer is required');
  }

  const customerName = String(data.customer_name || '').trim();
  if (!customerName) {
    throw new Error('Customer name is required');
  }

  const quotationDate = String(data.quotation_date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(quotationDate)) {
    throw new Error('Quotation date is required');
  }

  const extraAmount = Number(data.extra_amount || 0);
  if (!Number.isFinite(extraAmount) || extraAmount < 0) {
    throw new Error('Extra amount must be 0 or more');
  }

  const { isFeatureEnabled } = require('./featureFlag.service');
  const discountEnabled = await isFeatureEnabled('QUOTATION_DISCOUNT');
  const discountAmount = discountEnabled ? Number(data.discount_amount || 0) : 0;
  if (!Number.isFinite(discountAmount) || discountAmount < 0) {
    throw new Error('Discount must be 0 or more');
  }

  return {
    customer_id: customerId,
    customer_name: customerName.slice(0, 200),
    customer_address: String(data.customer_address || '').trim() || null,
    customer_gst_number: String(data.customer_gst_number || '').trim().toUpperCase().slice(0, 20) || null,
    quotation_date: quotationDate,
    payment_terms: String(data.payment_terms || DEFAULT_PAYMENT_TERMS).trim().slice(0, 200) || null,
    notes: String(data.notes || '').trim() || null,
    terms_and_conditions: String(data.terms_and_conditions || DEFAULT_TERMS).trim() || null,
    extra_amount: roundMoney(extraAmount),
    discount_amount: roundMoney(discountAmount),
  };
}

async function assertCustomer(customerId, transaction) {
  const customer = await Customer.findByPk(customerId, {
    attributes: ['id', 'is_blocked'],
    transaction,
  });
  if (!customer) {
    throw new Error('Customer not found');
  }
  if (customer.is_blocked) {
    throw new Error('This customer is blocked');
  }
}

const detailInclude = [
  { model: QuotationItem, as: 'items', separate: true, order: [['sr_no', 'ASC']] },
  { model: JobCard, as: 'jobCard', attributes: ['id', 'job_number'], required: false },
];

async function list({ search, status, page = 1, limit = 25 }) {
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const where = {};

  if (status && STATUSES.includes(status)) {
    where.status = status;
  }

  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    where[Op.or] = [
      { quotation_number: { [Op.iLike]: term } },
      { customer_name: { [Op.iLike]: term } },
    ];
  }

  const { count, rows } = await Quotation.findAndCountAll({
    where,
    include: detailInclude,
    distinct: true,
    limit: parsedLimit,
    offset: (parsedPage - 1) * parsedLimit,
    order: [['id', 'DESC']],
  });

  return {
    total: count,
    page: parsedPage,
    limit: parsedLimit,
    quotations: rows.map(formatQuotation),
  };
}

async function getById(id) {
  const quotation = await Quotation.findByPk(id, { include: detailInclude });
  return quotation ? formatQuotation(quotation) : null;
}

async function create(data, userId) {
  const header = await readHeader(data);
  const items = normalizeItems(data.items);
  const totals = calculateTotals(items, header.extra_amount, header.customer_gst_number, header.discount_amount);

  return sequelize.transaction(async (transaction) => {
    await assertCustomer(header.customer_id, transaction);
    const quotation = await Quotation.create({
      ...header,
      ...totals,
      quotation_number: await nextQuotationNumber(transaction),
      status: 'Draft',
      created_by: userId || null,
      job_card_id: data.job_card_id || null,
      report_filename: data.report_filename || null,
      material_weight_kg: data.material_weight_kg ?? null,
      material_cost: data.material_cost ?? null,
      cutting_cost: data.cutting_cost ?? null,
      punch_cost: data.punch_cost ?? null,
      bending_cost: data.bending_cost ?? null,
      fabrication_cost: data.fabrication_cost ?? null,
      powder_coating_cost: data.powder_coating_cost ?? null,
      welding_required: Boolean(data.welding_required),
      welding_type: data.welding_type || null,
      welding_cost: data.welding_cost ?? null,
    }, { transaction });

    await QuotationItem.bulkCreate(
      items.map((item) => ({ ...item, quotation_id: quotation.id })),
      { transaction }
    );

    const created = await Quotation.findByPk(quotation.id, { include: detailInclude, transaction });
    return formatQuotation(created);
  });
}

async function update(id, data) {
  const header = await readHeader(data);
  const items = normalizeItems(data.items);
  const totals = calculateTotals(items, header.extra_amount, header.customer_gst_number, header.discount_amount);

  return sequelize.transaction(async (transaction) => {
    const quotation = await Quotation.findByPk(id, { transaction, lock: Transaction.LOCK.UPDATE });
    if (!quotation) return null;
    if (LOCKED_STATUSES.includes(quotation.status)) {
      throw new Error(`A ${quotation.status.toLowerCase()} quotation cannot be edited. Reopen it first.`);
    }

    await assertCustomer(header.customer_id, transaction);
    await quotation.update({ ...header, ...totals }, { transaction });
    await QuotationItem.destroy({ where: { quotation_id: quotation.id }, transaction });
    await QuotationItem.bulkCreate(
      items.map((item) => ({ ...item, quotation_id: quotation.id })),
      { transaction }
    );

    const updated = await Quotation.findByPk(quotation.id, { include: detailInclude, transaction });
    return formatQuotation(updated);
  });
}

async function updateStatus(id, status) {
  if (!STATUSES.includes(status)) {
    throw new Error('Status must be Draft, Sent, Approved, or Rejected');
  }

  const quotation = await Quotation.findByPk(id);
  if (!quotation) return null;
  await quotation.update({ status });
  const updated = await Quotation.findByPk(id, { include: detailInclude });
  return formatQuotation(updated);
}

async function remove(id) {
  const quotation = await Quotation.findByPk(id);
  if (!quotation) return null;
  if (quotation.status !== 'Draft') {
    throw new Error('Only a draft quotation can be deleted');
  }
  await quotation.destroy();
  return true;
}

function defaults() {
  return {
    payment_terms: DEFAULT_PAYMENT_TERMS,
    terms_and_conditions: DEFAULT_TERMS,
    tax_rate_pct: TAX_RATE,
  };
}

function flagOn(value) {
  return value === true || value === 'true' || value === '1' || value === 'on';
}

function weldingSelection(options) {
  const required = flagOn(options.weldingRequired);
  if (!required) return { required: false, type: null, cost: 0 };
  const type = String(options.weldingType || '').trim();
  if (type !== 'only_welding' && type !== 'laser_welding') {
    throw new Error('Select Only welding or Laser welding.');
  }
  const amount = Number(options.weldingCost);
  return {
    required: true,
    type,
    cost: Number.isFinite(amount) && amount > 0 ? amount : 0,
  };
}

/** Bodor table reports print MaterialName on the header row and the name on the next row. */
function materialNameFromTableText(rawText) {
  const text = normalizer.normalizeOcrText(rawText || '');
  const sameLine = text.match(/NumOfSheet\s+([A-Za-z][A-Za-z0-9./_-]*)\s+\d+(?:\.\d+)?\s*mm/i);
  if (sameLine && !/^(Thickness|SheetSize|CuttingSize|NumOfSheet)$/i.test(sameLine[1])) {
    return sameLine[1];
  }

  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const headerIdx = lines.findIndex((line) => /MaterialName/i.test(line) && /Thickness/i.test(line));
  if (headerIdx < 0) return '';

  const valueLine = lines.slice(headerIdx + 1, headerIdx + 8).find((line) =>
    /\d+(?:\.\d+)?\s*mm/i.test(line)
    && !/\b(MaterialName|SheetSize|CuttingSize|BuildTime|Utilization)\b/i.test(line)
  );
  if (!valueLine) return '';

  const token = valueLine.match(/^([A-Za-z][A-Za-z0-9./_-]*)/);
  if (!token || /^(Thickness|SheetSize|CuttingSize|NumOfSheet|mm)$/i.test(token[1])) return '';
  return token[1];
}

function resolvePunchCostFromReport(productionReport) {
  const punchNum = decimalToNumber(productionReport?.punch_num);
  const punchPriceTotal = decimalToNumber(productionReport?.punch_price);

  if (punchNum != null && punchNum > 0) return punchNum;
  if (punchPriceTotal != null && punchPriceTotal > 0) return punchPriceTotal;
  if (punchNum != null) return punchNum;
  return 0;
}

async function searchJobCards(search) {
  const term = String(search || '').trim();
  if (term.length < 2) return [];

  const like = `%${term}%`;
  const customers = await Customer.findAll({
    where: {
      [Op.or]: [
        { company_name: { [Op.iLike]: like } },
        { name: { [Op.iLike]: like } },
      ],
    },
    attributes: ['id'],
    limit: 20,
  });
  const customerIds = customers.map((customer) => customer.id);
  const or = [{ job_number: { [Op.iLike]: like } }];
  if (customerIds.length) {
    or.push({ customer_id: { [Op.in]: customerIds } });
  }

  const rows = await JobCard.findAll({
    where: { [Op.or]: or },
    attributes: ['id', 'job_number', 'job_date', 'customer_id', 'material_name', 'thickness_mm', 'status'],
    include: [{
      model: Customer,
      as: 'customer',
      attributes: ['id', 'company_name', 'name'],
    }],
    order: [['id', 'DESC']],
    limit: 15,
  });

  return rows.map((row) => {
    const plain = row.get({ plain: true });
    return {
      id: plain.id,
      job_number: plain.job_number,
      job_date: plain.job_date,
      status: plain.status,
      material_name: plain.material_name,
      thickness_mm: plain.thickness_mm != null ? Number(plain.thickness_mm) : null,
      customer_id: plain.customer_id,
      customer_name: plain.customer?.company_name || plain.customer?.name || '',
    };
  });
}

async function calculateFromProductionReport(customerId, file, options = {}) {
  const fileErrors = validateProductionReportUpload(file);
  if (fileErrors.length) {
    throw new Error(fileErrors[0].message);
  }

  const id = parseInt(customerId, 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Select a customer');
  }

  const customer = await Customer.findByPk(id, {
    attributes: ['id', 'company_name', 'name', 'address', 'gst_number', 'cutting_rate', 'is_blocked'],
  });
  if (!customer) throw new Error('Customer not found');
  if (customer.is_blocked) throw new Error('This customer is blocked');

  const parsed = await parseProductionReportFile(file.buffer, file.originalname);
  const legacy = parsed.data ? normalizer.toLegacyFields(parsed.data) : null;
  if (!legacy || legacy.cut_length_m == null) {
    throw new Error(parsed.error || 'Could not read the production report. Upload the PDF or image from the laser software.');
  }

  const materialName = String(legacy.material_name || options.materialName || options.material || '').trim()
    || materialNameFromTableText(parsed.rawText || '');
  if (!materialName) {
    throw new Error('The production report has no material name.');
  }

  const material = await MaterialMaster.findOne({
    where: { material_name: { [Op.iLike]: materialName } },
    attributes: ['id', 'material_name', 'material_rate', 'density'],
  });
  if (!material) {
    throw new Error(`Material "${materialName}" from the report is not in Material Master. Add it there with the same name, rate, and density.`);
  }

  const productionReport = {
    sheet_size: legacy.sheet_size,
    cutting_size: legacy.cutting_size,
    thickness: legacy.thickness || (options.thickness ? `${options.thickness}mm` : null),
    num_of_sheets: legacy.num_of_sheets || 1,
    cut_length_m: legacy.cut_length_m,
    punch_num: legacy.punch_num,
    punch_price: legacy.punch_price,
  };

  const customerProvidesMaterial = flagOn(options.customerProvidesMaterial);
  const dimensions = resolveChargeInputDimensions({}, productionReport);
  const thicknessMm = resolveCostThicknessMm(null, productionReport.thickness);
  const cuttingLengthMm = roundCurrency(Number(productionReport.cut_length_m) * 1000);
  const bendingInput = Number(options.bendingCost);
  const bendingCostManual = Number.isFinite(bendingInput) && bendingInput > 0 ? bendingInput : 0;
  const fabricationInput = Number(options.fabricationCost);
  const fabricationCostManual = Number.isFinite(fabricationInput) && fabricationInput > 0 ? fabricationInput : 0;
  const powderCoatingInput = Number(options.powderCoatingCost);
  const powderCoatingCostManual = Number.isFinite(powderCoatingInput) && powderCoatingInput > 0 ? powderCoatingInput : 0;
  const welding = weldingSelection(options);

  const resolvedPricing = await resolveCustomerMaterialPricing({
    customerId: customer.id,
    materialId: material.id,
    materialName: material.material_name,
    thicknessMm,
    customer,
    material,
  });

  const typedCuttingRate = Number(options.cuttingRate);
  const hasInlineCuttingRate = Number.isFinite(typedCuttingRate) && typedCuttingRate > 0;
  let effectiveCuttingRate = resolvedPricing.cuttingRate;

  if (!resolvedPricing.rateConfig) {
    if (!hasInlineCuttingRate) {
      const thicknessText = thicknessMm > 0 ? ` (${thicknessMm} mm)` : '';
      const err = new Error(
        `Cutting rate for ${material.material_name}${thicknessText} is not configured for ${customer.company_name || customer.name}. Enter a cutting rate to calculate.`
      );
      err.code = 'MISSING_CUSTOMER_MATERIAL_RATE';
      err.details = {
        customer_id: customer.id,
        customer_name: customer.company_name || customer.name,
        material_id: material.id,
        material_name: material.material_name,
        thickness_mm: thicknessMm > 0 ? thicknessMm : null,
      };
      throw err;
    }

    effectiveCuttingRate = typedCuttingRate;

    if (flagOn(options.saveCuttingRate)) {
      const targetThickness = thicknessMm > 0 ? thicknessMm : null;
      const existingRate = await CustomerMaterialRate.findOne({
        where: {
          customer_id: customer.id,
          material_id: material.id,
          sub_category_id: null,
          thickness_mm: targetThickness,
        },
      });
      if (existingRate) {
        await existingRate.update({
          cutting_rate: typedCuttingRate,
          material_rate: existingRate.material_rate ?? resolvedPricing.materialRate,
          is_active: true,
        });
      } else {
        await CustomerMaterialRate.create({
          customer_id: customer.id,
          material_id: material.id,
          sub_category_id: null,
          thickness_mm: targetThickness,
          material_rate: resolvedPricing.materialRate,
          cutting_rate: typedCuttingRate,
          is_active: true,
        });
      }
    }
  }

  const breakdown = calculateJobCost({
    sheetLengthMm: dimensions.sheetLengthMm,
    sheetWidthMm: dimensions.sheetWidthMm,
    numOfSheets: productionReport.num_of_sheets,
    thicknessMm,
    density: material.density,
    materialRate: customerProvidesMaterial ? null : resolvedPricing.materialRate,
    cuttingLengthMm,
    cuttingRate: effectiveCuttingRate,
    punchCount: resolvePunchCostFromReport(productionReport),
    bendingCostManual,
    fabricationCostManual,
    powderCoatingCostManual,
    weldingCostManual: welding.cost,
    requireCuttingRate: true,
    requireMaterialRate: !customerProvidesMaterial,
  });

  if (breakdown.errors.length) {
    throw new Error(breakdown.errors.join(' '));
  }

  const thicknessLabel = thicknessMm > 0 ? `${thicknessMm} mm` : '';
  const particular = ['Laser cutting', material.material_name, thicknessLabel]
    .filter(Boolean)
    .join(' — ');

  return {
    job_card_id: null,
    job_number: '',
    customer_id: customer.id,
    customer_name: customer.company_name || customer.name,
    customer_address: customer.address || '',
    customer_gst_number: customer.gst_number || '',
    report_filename: file.originalname,
    particular,
    quantity: 1,
    unit: 'NOS',
    rate: breakdown.totalJobCost,
    amount: breakdown.totalJobCost,
    material_weight_kg: breakdown.materialWeight,
    material_cost: breakdown.materialCost,
    cutting_cost: breakdown.cuttingCost,
    punch_cost: breakdown.punchCost,
    bending_cost: breakdown.bendingCost,
    fabrication_cost: breakdown.fabricationCost,
    powder_coating_cost: breakdown.powderCoatingCost,
    welding_required: welding.required,
    welding_type: welding.type,
    welding_cost: breakdown.weldingCost,
    total_job_cost: breakdown.totalJobCost,
    formulas: breakdown.formulas,
    warnings: breakdown.warnings,
  };
}

async function createFromProductionReport(fields, file, userId) {
  const calculated = await calculateFromProductionReport(fields.customer_id, file, {
    bendingCost: fields.bending_cost,
    fabricationCost: fields.fabrication_cost,
    powderCoatingCost: fields.powder_coating_cost,
    weldingRequired: fields.welding_required,
    weldingType: fields.welding_type,
    weldingCost: fields.welding_cost,
    customerProvidesMaterial: fields.customer_provides_material,
    cuttingRate: fields.cutting_rate,
    saveCuttingRate: fields.save_cutting_rate,
  });
  return create({
    customer_id: calculated.customer_id,
    customer_name: String(fields.customer_name || '').trim() || calculated.customer_name,
    customer_address: fields.customer_address != null && String(fields.customer_address).trim()
      ? fields.customer_address
      : calculated.customer_address,
    customer_gst_number: fields.customer_gst_number != null && String(fields.customer_gst_number).trim()
      ? fields.customer_gst_number
      : calculated.customer_gst_number,
    quotation_date: fields.quotation_date,
    payment_terms: fields.payment_terms,
    notes: fields.notes,
    terms_and_conditions: fields.terms_and_conditions,
    extra_amount: fields.extra_amount || 0,
    discount_amount: fields.discount_amount || 0,
    items: [{
      particular: calculated.particular,
      quantity: calculated.quantity,
      unit: calculated.unit,
      rate: calculated.rate,
    }],
    job_card_id: null,
    report_filename: calculated.report_filename,
    material_weight_kg: calculated.material_weight_kg,
    material_cost: calculated.material_cost,
    cutting_cost: calculated.cutting_cost,
    punch_cost: calculated.punch_cost,
    bending_cost: calculated.bending_cost,
    fabrication_cost: calculated.fabrication_cost,
    powder_coating_cost: calculated.powder_coating_cost,
    welding_required: calculated.welding_required,
    welding_type: calculated.welding_type,
    welding_cost: calculated.welding_cost,
  }, userId);
}

async function calculateFromReportWithRate(file, options = {}) {
  const fileErrors = validateProductionReportUpload(file);
  if (fileErrors.length) {
    throw new Error(fileErrors[0].message);
  }

  const cuttingRate = Number(options.cuttingRate);
  if (!Number.isFinite(cuttingRate) || cuttingRate <= 0) {
    throw new Error('Enter the cutting rate for this enquiry.');
  }

  const parsed = await parseProductionReportFile(file.buffer, file.originalname);
  const legacy = parsed.data ? normalizer.toLegacyFields(parsed.data) : null;
  if (!legacy || legacy.cut_length_m == null) {
    throw new Error(parsed.error || 'Could not read the production report. Upload the PDF or image from the laser software.');
  }

  const materialName = String(legacy.material_name || options.materialName || options.material || '').trim()
    || materialNameFromTableText(parsed.rawText || '');
  if (!materialName) {
    throw new Error('The production report has no material name.');
  }

  const material = await MaterialMaster.findOne({
    where: { material_name: { [Op.iLike]: materialName } },
    attributes: ['id', 'material_name', 'material_rate', 'density'],
  });
  if (!material) {
    throw new Error(`Material "${materialName}" from the report is not in Material Master. Add it there with the same name, rate, and density.`);
  }

  const productionReport = {
    sheet_size: legacy.sheet_size,
    cutting_size: legacy.cutting_size,
    thickness: legacy.thickness || (options.thickness ? `${options.thickness}mm` : null),
    num_of_sheets: legacy.num_of_sheets || 1,
    cut_length_m: legacy.cut_length_m,
    punch_num: legacy.punch_num,
    punch_price: legacy.punch_price,
  };

  const customerProvidesMaterial = flagOn(options.customerProvidesMaterial);
  const dimensions = resolveChargeInputDimensions({}, productionReport);
  const thicknessMm = resolveCostThicknessMm(null, productionReport.thickness);
  const cuttingLengthMm = roundCurrency(Number(productionReport.cut_length_m) * 1000);
  const bendingInput = Number(options.bendingCost);
  const bendingCostManual = Number.isFinite(bendingInput) && bendingInput > 0 ? bendingInput : 0;

  const breakdown = calculateJobCost({
    sheetLengthMm: dimensions.sheetLengthMm,
    sheetWidthMm: dimensions.sheetWidthMm,
    numOfSheets: productionReport.num_of_sheets,
    thicknessMm,
    density: material.density,
    materialRate: customerProvidesMaterial ? null : material.material_rate,
    cuttingLengthMm,
    cuttingRate,
    punchCount: resolvePunchCostFromReport(productionReport),
    bendingCostManual,
    requireCuttingRate: true,
    requireMaterialRate: !customerProvidesMaterial,
  });

  if (breakdown.errors.length) {
    throw new Error(breakdown.errors.join(' '));
  }

  const thicknessLabel = thicknessMm > 0 ? `${thicknessMm} mm` : '';
  const particular = ['Laser cutting', material.material_name, thicknessLabel]
    .filter(Boolean)
    .join(' — ');

  return {
    particular,
    quantity: 1,
    unit: 'NOS',
    rate: breakdown.totalJobCost,
    report_filename: file.originalname,
    material_weight_kg: breakdown.materialWeight,
    material_cost: breakdown.materialCost,
    cutting_cost: breakdown.cuttingCost,
    punch_cost: breakdown.punchCost,
    bending_cost: breakdown.bendingCost,
    total_job_cost: breakdown.totalJobCost,
    warnings: breakdown.warnings,
  };
}

async function createFromInquiryReport(inquiry, file, fields, userId) {
  const typedRate = Number(fields.cutting_rate);
  const savedRate = decimalToNumber(inquiry.customer?.cutting_rate);
  const cuttingRate = Number.isFinite(typedRate) && typedRate > 0 ? typedRate : savedRate;
  const calculated = await calculateFromReportWithRate(file, {
    cuttingRate,
    bendingCost: fields.bending_cost,
    customerProvidesMaterial: fields.customer_provides_material,
  });

  const customerId = inquiry.customer_id || null;
  const customerName = String(
    inquiry.customer?.company_name
    || inquiry.customer?.name
    || inquiry.company_name
    || inquiry.customer_name
    || ''
  ).trim();
  if (!customerName) {
    throw new Error('The inquiry needs a company or contact name');
  }

  const customerAddress = inquiry.customer?.address || inquiry.address || null;
  const customerGst = inquiry.customer?.gst_number || inquiry.gst_number || null;
  const items = normalizeItems([{
    particular: calculated.particular,
    quantity: calculated.quantity,
    unit: calculated.unit,
    rate: calculated.rate,
  }]);
  const totals = calculateTotals(items, 0, customerGst);
  const today = new Date();
  const quotationDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return sequelize.transaction(async (transaction) => {
    if (customerId) {
      await assertCustomer(customerId, transaction);
    }
    const quotation = await Quotation.create({
      customer_id: customerId,
      inquiry_id: inquiry.id,
      customer_name: customerName.slice(0, 200),
      customer_address: customerAddress,
      customer_gst_number: customerGst ? String(customerGst).trim().toUpperCase().slice(0, 20) : null,
      quotation_date: quotationDate,
      payment_terms: DEFAULT_PAYMENT_TERMS,
      notes: null,
      terms_and_conditions: DEFAULT_TERMS,
      extra_amount: 0,
      ...totals,
      quotation_number: await nextQuotationNumber(transaction),
      status: 'Draft',
      created_by: userId || null,
      job_card_id: null,
      report_filename: calculated.report_filename,
      material_weight_kg: calculated.material_weight_kg,
      material_cost: calculated.material_cost,
      cutting_cost: calculated.cutting_cost,
      punch_cost: calculated.punch_cost,
      bending_cost: calculated.bending_cost,
    }, { transaction });

    await QuotationItem.bulkCreate(
      items.map((item) => ({ ...item, quotation_id: quotation.id })),
      { transaction }
    );

    const created = await Quotation.findByPk(quotation.id, { include: detailInclude, transaction });
    return formatQuotation(created);
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
  defaults,
  searchJobCards,
  calculateFromProductionReport,
  createFromProductionReport,
  createFromInquiryReport,
};
