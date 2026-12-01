const express = require('express');
const router = express.Router();
const customerInventoryController = require('../controllers/customerInventory.controller');
const { authenticateToken, authorize } = require('../middleware/auth');
const { requireFeature } = require('../middleware/featureGate');

router.use(authenticateToken);
router.use(requireFeature('CUSTOMER_INVENTORY'));

router.get(
  '/availability',
  authorize('customer_inventory.view', 'production.cutting.manage', 'jobcards.view'),
  customerInventoryController.getAvailability
);
router.get('/', authorize('customer_inventory.view'), customerInventoryController.list);
router.get('/:id/ledger', authorize('customer_inventory.view'), customerInventoryController.ledger);
router.post('/stock-in', authorize('customer_inventory.manage'), customerInventoryController.stockIn);
router.put('/:id/adjust', authorize('customer_inventory.manage'), customerInventoryController.adjust);

module.exports = router;
