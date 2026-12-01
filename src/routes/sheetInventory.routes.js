const express = require('express');
const router = express.Router();
const sheetInventoryController = require('../controllers/sheetInventory.controller');
const { authenticateToken, authorize } = require('../middleware/auth');
const { requireFeature } = require('../middleware/featureGate');

router.use(authenticateToken);
router.use(requireFeature('SHEET_INVENTORY'));

router.get(
  '/availability',
  authorize('sheet_inventory.view', 'production.cutting.manage', 'jobcards.view'),
  sheetInventoryController.getAvailability
);
router.get('/', authorize('sheet_inventory.view'), sheetInventoryController.list);
router.get('/:id/ledger', authorize('sheet_inventory.view'), sheetInventoryController.ledger);
router.post('/stock-in', authorize('sheet_inventory.manage'), sheetInventoryController.stockIn);
router.put('/:id/adjust', authorize('sheet_inventory.manage'), sheetInventoryController.adjust);

module.exports = router;
