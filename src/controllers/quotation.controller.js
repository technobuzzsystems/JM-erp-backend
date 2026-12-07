const quotationService = require('../services/quotation.service');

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
    const result = await quotationService.calculateFromProductionReport(
      req.body.customer_id,
      req.file,
      {
        bendingCost: req.body.bending_cost,
        customerProvidesMaterial: req.body.customer_provides_material,
        machineType: req.body.machine_type,
      }
    );
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.createFromReport = async (req, res) => {
  try {
    const quotation = await quotationService.createFromProductionReport(req.body, req.file, req.user?.id);
    res.status(201).json(quotation);
  } catch (error) {
    res.status(400).json({ error: error.message });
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
