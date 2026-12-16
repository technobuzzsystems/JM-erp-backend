const asyncHandler = require('express-async-handler');
const independentChallanService = require('../services/independentChallan.service');
const { BadRequestError, NotFoundError } = require('../utils/errors');

exports.listCustomers = asyncHandler(async (_req, res) => {
  const result = await independentChallanService.listCustomersForChallan();
  res.json(result);
});

exports.listVendors = asyncHandler(async (_req, res) => {
  const result = await independentChallanService.listVendorsForChallan();
  res.json(result);
});

exports.listChallans = asyncHandler(async (req, res) => {
  const result = await independentChallanService.listIndependentChallans(req.query);
  res.json(result);
});

exports.getChallanById = asyncHandler(async (req, res) => {
  const challan = await independentChallanService.getIndependentChallanById(req.params.id);
  if (!challan) {
    throw new NotFoundError('Delivery Challan not found');
  }
  res.json(challan);
});

exports.createChallan = asyncHandler(async (req, res) => {
  try {
    const challan = await independentChallanService.createIndependentChallan(req.body, req.user?.id);
    res.status(201).json(challan);
  } catch (error) {
    throw new BadRequestError(error.message);
  }
});
