const express = require('express');
const router = express.Router();
const independentChallanController = require('../controllers/independentChallan.controller');
const { authenticateToken, authorize } = require('../middleware/auth');

router.use(authenticateToken);
router.use(authorize('challan.independent.manage'));

router.get('/customers', independentChallanController.listCustomers);
router.get('/vendors', independentChallanController.listVendors);
router.get('/', independentChallanController.listChallans);
router.get('/:id', independentChallanController.getChallanById);
router.post('/', independentChallanController.createChallan);

module.exports = router;
