const productionReportParseService = require('../services/productionReportParse.service');
const { ERROR_CODES } = require('../validations/productionReport.validation');

function mapErrorStatus(error) {
  if (error.status) return error.status;
  if (error.code === ERROR_CODES.INVALID_FILE_TYPE || error.code === ERROR_CODES.FILE_TOO_LARGE) {
    return 400;
  }
  if (error.code === ERROR_CODES.REPORT_FORMAT_NOT_RECOGNIZED
    || error.code === ERROR_CODES.NO_PRODUCTION_DATA_FOUND
    || error.code === ERROR_CODES.PDF_EXTRACTION_FAILED
    || error.code === ERROR_CODES.OCR_FAILED) {
    return 422;
  }
  return 400;
}

exports.parse = async (req, res) => {
  try {
    const result = await productionReportParseService.parseUploadedReport(req.file, {
      jobCardId: req.body?.job_card_id || req.query?.job_card_id || null,
      reqUser: req.user,
      persistDraft: true,
    });

    res.status(200).json(result);
  } catch (error) {
    const status = mapErrorStatus(error);
    res.status(status).json({
      error: error.message,
      code: error.code || null,
      rawTextPreview: error.rawTextPreview || null,
    });
  }
};

exports.confirm = async (req, res) => {
  try {
    const result = await productionReportParseService.confirmParsedReport(
      req.params.jobCardId,
      req.body,
      req.user
    );
    res.json(result);
  } catch (error) {
    const status = mapErrorStatus(error);
    res.status(status).json({ error: error.message, code: error.code || null });
  }
};
exports.getDailyReport = async (req, res) => {
  try {
    const { date, start_date, end_date, for_today } = req.query;
    const { Op } = require('sequelize');

    // Align with Job Cards list date filtering (job_date range).
    const from = start_date && end_date ? start_date : date;
    const to = start_date && end_date ? end_date : date;
    if (!from || !to) {
      return res.status(400).json({ error: 'Date range or date is required' });
    }

    const { JobCard, Customer, ProductionReport, QCInspection } = require('../models');
    const { formatJobCardStatusAt } = require('../utils/jobCardHelpers');

    const where = {
      [Op.or]: [
        { job_date: { [Op.between]: [from, to] } },
        {
          job_date: null,
          created_at: {
            [Op.gte]: `${from}T00:00:00.000`,
            [Op.lte]: `${to}T23:59:59.999`,
          },
        },
      ],
    };

    // Today's PDF only: Charges (Add Charges), Invoicing, Dispatch, Completed.
    // Custom Start/End Date PDF keeps all statuses.
    if (for_today === '1' || for_today === 'true') {
      where.status = { [Op.in]: ['Charges', 'Invoicing', 'Dispatch', 'Completed'] };
    }

    const jobCards = await JobCard.findAll({
      where,
      include: [
        { model: Customer, as: 'customer', attributes: ['name', 'company_name'] },
        { model: ProductionReport, as: 'productionReport' },
        { model: QCInspection, as: 'qcInspections', required: false }
      ],
      order: [['id', 'ASC']]
    });

    const reportData = jobCards.map((job, index) => {
      const cuttingQc = job.qcInspections?.find(qc => qc.inspection_stage === 'Cutting') || {};
      
      const thickness = job.thickness_mm || 0;
      const totalSheets = job.productionReport ? job.productionReport.num_of_sheets : 1;
      const cuttingLength = job.productionReport ? (job.productionReport.cut_length_m * 1000) : (job.part_length_mm || 0);
      
      const okQty = cuttingQc.ok_qty || job.cutting_qc_actual_qty || 0;
      const notOkQty = cuttingQc.rework_qty || cuttingQc.reject_qty || 0;
      const reason = cuttingQc.remarks || job.cutting_qc_qty_deviation_reason || '';

      return {
        'SR NO': index + 1,
        'JOB CARD NO': job.job_number,
        'CUSTOMER NAME': job.customer?.company_name || job.customer?.name || job.customer_name || 'N/A',
        'THICK NESS': thickness,
        'GRD': (job.material_name || 'MS') + (job.sub_material_name ? ' - ' + job.sub_material_name : ''),
        'WITH MATERIAL': job.with_material ? 'YES' : 'NO',
        'CUS MATERIAL': job.with_material ? 'NO' : 'YES',
        'CUTTING LENGTH': cuttingLength,
        'TOTAL SHEET': totalSheets,
        'TOTAL CUTTING LENGTH': (thickness * cuttingLength * totalSheets).toFixed(3),
        'OK QTY': okQty,
        'NOT OK QTY': notOkQty,
        'REASON': reason,
        'OPERATOR NAME': job.machine_operator || 'N/A',
        'LAST UPDATED STATUS DATE': formatJobCardStatusAt(job),
        'SHIFT': '1'
      };
    });

    res.json(reportData);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
};

