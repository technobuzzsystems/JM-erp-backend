const quotationService = require('../services/quotation.service');

// OCR on image-based PDFs can take a long time; cap it so the gateway never times out first.
const CALCULATE_TIMEOUT_MS = 55_000; // 55 s — safely under typical 60-120 s gateway limits

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(
        'Reading the production report took too long. Please upload a text-based PDF export from the laser software instead of a screenshot/image.'
      )), ms)
    ),
  ]);
}

exports.searchJobCards = async (req, res) => {
  try {
    const jobCards = await quotationService.searchJobCards(req.query.search);
    res.json({ jobCards });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.calculate = async (req, res) => {
  try {
    const result = await withTimeout(
      quotationService.calculateFromProductionReport(
        req.body.customer_id,
        req.file,
        {
          bendingCost: req.body.bending_cost,
          fabricationCost: req.body.fabrication_cost,
          powderCoatingCost: req.body.powder_coating_cost,
          weldingRequired: req.body.welding_required,
          weldingType: req.body.welding_type,
          weldingCost: req.body.welding_cost,
          customerProvidesMaterial: req.body.customer_provides_material,
          materialName: req.body.material_name || req.body.material,
          thickness: req.body.thickness,
          cuttingRate: req.body.cutting_rate,
          saveCuttingRate: req.body.save_cutting_rate,
        }
      ),
      CALCULATE_TIMEOUT_MS
    );
    res.json(result);
  } catch (error) {
    const payload = { error: error.message };
    if (error.code) payload.code = error.code;
    if (error.details) payload.details = error.details;
    res.status(400).json(payload);
  }
};

exports.createFromReport = async (req, res) => {
  try {
    const quotation = await quotationService.createFromProductionReport(req.body, req.file, req.user?.id);
    res.status(201).json(quotation);
  } catch (error) {
    const payload = { error: error.message };
    if (error.code) payload.code = error.code;
    if (error.details) payload.details = error.details;
    res.status(400).json(payload);
  }
};

exports.getDefaults = async (_req, res) => {
  res.json(quotationService.defaults());
};

exports.getAll = async (req, res) => {
  try {
    const result = await quotationService.list(req.query);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const quotation = await quotationService.getById(req.params.id);
    if (!quotation) {
      return res.status(404).json({ error: 'Quotation not found' });
    }
    res.json(quotation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.create = async (req, res) => {
  try {
    const quotation = await quotationService.create(req.body, req.user?.id);
    res.status(201).json(quotation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.update = async (req, res) => {
  try {
    const quotation = await quotationService.update(req.params.id, req.body);
    if (!quotation) {
      return res.status(404).json({ error: 'Quotation not found' });
    }
    res.json(quotation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const quotation = await quotationService.updateStatus(req.params.id, req.body.status);
    if (!quotation) {
      return res.status(404).json({ error: 'Quotation not found' });
    }
    res.json(quotation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const removed = await quotationService.remove(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Quotation not found' });
    }
    res.json({ message: 'Quotation deleted' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};
