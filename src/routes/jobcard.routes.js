const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const jobCardController = require('../controllers/jobcard.controller');
const { authenticateToken, authorize, requireRole } = require('../middleware/auth');
const { requireFeature } = require('../middleware/featureGate');
const { WORKFLOW_ROUTE_PERMISSIONS } = require('../utils/jobCardWorkflow');
const { ATTACHMENT_EXTENSIONS } = require('../utils/jobCardCreationHelpers');

const storage = multer.memoryStorage();

const allowedExtensions = new Set(
  Object.values(ATTACHMENT_EXTENSIONS).flatMap((extensions) => extensions)
);

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExtensions.has(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error(`Invalid file type. Allowed extensions: ${[...allowedExtensions].join(', ')}`));
  },
});

router.use(authenticateToken);

router.get('/all-operators', requireFeature('JOB_CARD'), authorize('jobcards.view'), jobCardController.getAllOperatorsGrouped);
router.get('/assignable-operators', requireFeature('JOB_CARD'), authorize('jobcards.create', 'jobcards.assign', 'production.dispatch.assign'), jobCardController.getAssignableOperators);
router.get('/cutting-workflow', requireFeature('CUTTING_WORKFLOW'), authorize('production.cutting.view'), jobCardController.getCuttingWorkflow);
router.get('/bending-workflow', requireFeature('BENDING_WORKFLOW'), authorize('production.bending.view'), jobCardController.getBendingWorkflow);
router.get('/bending-qc-workflow', requireFeature('BENDING_QC'), authorize('production.bending_qc.view'), jobCardController.getBendingQcWorkflow);
router.get('/dispatch-workflow', requireFeature('DISPATCH_WORKFLOW'), authorize('production.dispatch.view', 'production.dispatch.manage', 'production.dispatch.assign'), jobCardController.getDispatchWorkflow);
router.get('/cutting-qc-workflow', requireFeature('CUTTING_QC'), authorize('production.cutting_qc.view'), jobCardController.getCuttingQcWorkflow);
router.get('/', requireFeature('JOB_CARD'), authorize('jobcards.view'), jobCardController.getAll);
router.get('/billable', requireFeature('INVOICING_WORKFLOW'), authorize('production.invoicing.view', 'production.invoicing.manage'), jobCardController.listBillable);
router.get('/:id', requireFeature('JOB_CARD'), authorize('jobcards.view', 'production.cutting.view', 'production.bending.view', 'production.cutting_qc.view', 'production.bending_qc.view', 'production.dispatch.view', 'production.dispatch.assign', ...WORKFLOW_ROUTE_PERMISSIONS), jobCardController.getById);
router.get('/:id/stop-logs', requireFeature('JOB_CARD'), authorize('jobcards.view', 'production.cutting.view', 'production.bending.view'), jobCardController.getStopLogs);
router.get('/:id/stage-logs', requireFeature('JOB_CARD'), authorize('jobcards.view', 'jobcards.view_all', 'production.cutting.view', 'production.bending.view', 'production.cutting_qc.view', 'production.bending_qc.view'), jobCardController.getStageLogs);
router.post('/', requireFeature('JOB_CARD'), authorize('jobcards.create'), jobCardController.create);
router.put('/:id', requireFeature('JOB_CARD'), authorize('jobcards.create', 'jobcards.edit'), jobCardController.update);
router.put('/:id/assign', requireFeature('JOB_CARD'), authorize('jobcards.assign'), jobCardController.assign);
router.put('/:id/assign-dispatch', requireFeature('DISPATCH_WORKFLOW'), authorize('production.dispatch.assign', 'jobcards.view_all'), jobCardController.assignDispatch);
router.put('/:id/workflow', requireFeature('JOB_CARD'), authorize(...WORKFLOW_ROUTE_PERMISSIONS), jobCardController.transitionWorkflow);
router.post('/:id/cutting-quality-check', requireFeature('CUTTING_QC'), authorize('production.cutting_qc.manage'), jobCardController.submitCuttingQualityCheck);
router.post('/:id/bending-quality-check', requireFeature('BENDING_QC'), authorize('production.bending_qc.manage'), jobCardController.submitBendingQualityCheck);
router.post('/:id/unblock-qc', requireFeature('JOB_CARD'), requireRole(['Admin']), jobCardController.unblockQcBlockedJob);
router.post('/:id/mark-charges', requireFeature('CHARGES_WORKFLOW'), authorize('production.charges.manage'), jobCardController.markJobCharges);
router.get('/:id/cost-breakdown', requireFeature('CHARGES_WORKFLOW'), authorize('production.charges.manage', 'production.invoicing.manage', 'jobcards.view'), jobCardController.getCostBreakdown);
router.post('/:id/sync-production-report', requireFeature('PRODUCTION_REPORT_OCR'), authorize('jobcards.create', 'jobcards.edit', 'production.charges.manage', 'production.cutting.view'), jobCardController.syncProductionReport);
router.post('/:id/cost-inputs', requireFeature('CHARGES_WORKFLOW'), authorize('production.charges.manage'), jobCardController.saveJobCostInputs);
router.post('/:id/production-report-metrics', requireFeature('PRODUCTION_REPORT_OCR'), authorize('production.charges.manage', 'jobcards.edit'), jobCardController.saveProductionReportMetrics);
router.put('/:id/process', requireFeature('JOB_CARD'), authorize('jobcards.edit'), jobCardController.updateProcess);
router.post(
  '/:id/attachments',
  requireFeature('JOB_CARD'),
  authorize('jobcards.create', 'jobcards.edit', 'production.charges.manage'),
  upload.single('file'),
  jobCardController.uploadAttachment
);
router.delete(
  '/:id/attachments/:attachmentId',
  requireFeature('JOB_CARD'),
  authorize('jobcards.create', 'jobcards.edit', 'production.charges.manage'),
  jobCardController.deleteAttachment
);

module.exports = router;
