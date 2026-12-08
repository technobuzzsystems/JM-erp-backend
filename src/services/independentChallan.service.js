const { Op } = require('sequelize');
const { Invoice, Customer } = require('../models');
const { sequelize } = require('../config/database');
const { generateSequentialCode } = require('../utils/codeHelpers');
const { parsePagination } = require('../utils/queryHelpers');

function normalizeText(value) {
  const str = String(value ?? '').trim();
  return str || null;
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((item) => {
      const description = String(item?.description ?? '').trim();
      const materialDetails = normalizeText(item?.material_details);
      const quantity = Number(item?.quantity);
      const unit = String(item?.unit ?? 'NOS').trim() || 'NOS';
      return {
        description,
        material_details: materialDetails,
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0,
        unit,
      };
    })
    .filter((item) => item.description && item.quantity > 0);
}

function formatIndependentChallan(invoice) {
  const plain = invoice?.get ? invoice.get({ plain: true }) : invoice;
  const details = plain.challan_details || {};
  const customer = plain.customer || null;

  return {
    id: plain.id,
    challan_number: plain.invoice_number,
    invoice_number: plain.invoice_number,
    invoice_type: plain.invoice_type,
    challan_source: plain.challan_source || 'accountant',
    challan_date: plain.invoice_date || details.challan_date || null,
    customer_id: plain.customer_id,
    customer: customer
      ? {
        id: customer.id,
        company_name: details.customer_name || customer.company_name,
        name: details.customer_name || customer.name,
        address: details.delivery_address || details.customer_address || customer.address,
        mobile: details.customer_contact || customer.mobile,
        gst_number: customer.gst_number,
      }
      : {
        id: plain.customer_id,
        company_name: details.customer_name || '',
        name: details.customer_name || '',
        address: details.delivery_address || details.customer_address || '',
        mobile: details.customer_contact || '',
      },
    customer_name: details.customer_name || customer?.company_name || customer?.name || '',
    customer_address: details.customer_address || customer?.address || '',
    customer_contact: details.customer_contact || customer?.mobile || '',
    delivery_address: details.delivery_address || details.customer_address || customer?.address || '',
    vehicle_number: details.vehicle_number || '',
    driver_name: details.driver_name || null,
    driver_contact: details.driver_contact || null,
    transporter_name: details.transporter_name || null,
    lr_number: details.lr_number || null,
    customer_po_no: details.po_number || null,
    billing_date: details.po_date || null,
    challan_remarks: details.remarks || null,
    remarks: details.remarks || null,
    items: Array.isArray(details.items) ? details.items : [],
    created_by: plain.created_by,
    created_at: plain.created_at,
  };
}

async function listCustomersForChallan() {
  const customers = await Customer.findAll({
    attributes: ['id', 'customer_code', 'name', 'company_name', 'address', 'mobile', 'gst_number'],
    order: [['company_name', 'ASC']],
  });
  return { customers };
}

async function listIndependentChallans({ search, page = 1, limit = 25 } = {}) {
  const { page: parsedPage, limit: parsedLimit, offset } = parsePagination({
    page,
    limit,
    maxLimit: 100,
    defaultLimit: 25,
  });

  const where = {
    invoice_type: 'Delivery Challan',
    challan_source: 'accountant',
  };

  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    where[Op.or] = [
      { invoice_number: { [Op.iLike]: term } },
      sequelize.where(sequelize.cast(sequelize.col('challan_details'), 'text'), { [Op.iLike]: term }),
      { '$customer.company_name$': { [Op.iLike]: term } },
      { '$customer.name$': { [Op.iLike]: term } },
    ];
  }

  const { count, rows } = await Invoice.findAndCountAll({
    where,
    include: [
      {
        model: Customer,
        as: 'customer',
        attributes: ['id', 'company_name', 'name', 'address', 'mobile', 'gst_number'],
        required: false,
      },
    ],
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: parsedLimit,
    offset,
    subQuery: false,
  });

  return {
    total: count,
    page: parsedPage,
    limit: parsedLimit,
    totalPages: Math.max(1, Math.ceil(count / parsedLimit)),
    challans: rows.map(formatIndependentChallan),
  };
}

async function getIndependentChallanById(id) {
  const challanId = parseInt(id, 10);
  if (!challanId || Number.isNaN(challanId)) {
    throw new Error('A valid challan id is required');
  }

  const invoice = await Invoice.findOne({
    where: {
      id: challanId,
      invoice_type: 'Delivery Challan',
      challan_source: 'accountant',
    },
    include: [
      {
        model: Customer,
        as: 'customer',
        attributes: ['id', 'company_name', 'name', 'address', 'mobile', 'gst_number'],
      },
    ],
  });

  return invoice ? formatIndependentChallan(invoice) : null;
}

async function createIndependentChallan(data, userId) {
  const customerId = parseInt(data.customer_id, 10);
  if (!customerId || Number.isNaN(customerId)) {
    throw new Error('Please select a valid customer');
  }

  const challanDate = normalizeText(data.challan_date);
  if (!challanDate) {
    throw new Error('Challan date is required');
  }

  const vehicleNumber = normalizeText(data.vehicle_number);
  if (!vehicleNumber) {
    throw new Error('Vehicle number is required');
  }

  const items = normalizeItems(data.items);
  if (items.length === 0) {
    throw new Error('At least one item with description and positive quantity is required');
  }

  return sequelize.transaction(async (transaction) => {
    const customer = await Customer.findByPk(customerId, {
      attributes: ['id', 'company_name', 'name', 'address', 'mobile', 'gst_number'],
      transaction,
    });
    if (!customer) {
      throw new Error('Selected customer was not found');
    }

    const autoGenerate = data.auto_generate_challan !== false;
    let challanNumber = normalizeText(data.challan_number);

    if (autoGenerate) {
      challanNumber = await generateSequentialCode(Invoice, 'invoice_number', 'CHL', transaction);
    } else {
      if (!challanNumber) {
        throw new Error('Challan number is required when auto-generate is disabled');
      }
      const existing = await Invoice.findOne({
        where: { invoice_number: challanNumber },
        attributes: ['id'],
        transaction,
      });
      if (existing) {
        throw new Error(`Challan number "${challanNumber}" already exists`);
      }
    }

    const challanDetails = {
      source: 'accountant',
      customer_name: normalizeText(data.customer_name) || customer.company_name || customer.name,
      customer_address: normalizeText(data.customer_address) || customer.address || null,
      customer_contact: normalizeText(data.customer_contact) || customer.mobile || null,
      delivery_address: normalizeText(data.delivery_address) || normalizeText(data.customer_address) || customer.address || null,
      vehicle_number: vehicleNumber,
      driver_name: normalizeText(data.driver_name),
      driver_contact: normalizeText(data.driver_contact),
      transporter_name: normalizeText(data.transporter_name),
      lr_number: normalizeText(data.lr_number),
      po_number: normalizeText(data.po_number),
      po_date: normalizeText(data.po_date),
      remarks: normalizeText(data.remarks),
      items,
    };

    const invoice = await Invoice.create({
      job_card_id: null,
      customer_id: customer.id,
      invoice_number: challanNumber,
      invoice_type: 'Delivery Challan',
      challan_source: 'accountant',
      challan_details: challanDetails,
      invoice_date: challanDate,
      subtotal: 0,
      tax_rate_pct: 0,
      tax_amount: 0,
      total_amount: 0,
      created_by: userId || null,
      status: 'Unpaid',
    }, { transaction });

    await invoice.reload({
      include: [
        {
          model: Customer,
          as: 'customer',
          attributes: ['id', 'company_name', 'name', 'address', 'mobile', 'gst_number'],
        },
      ],
      transaction,
    });

    return formatIndependentChallan(invoice);
  });
}

module.exports = {
  listCustomersForChallan,
  listIndependentChallans,
  getIndependentChallanById,
  createIndependentChallan,
};
