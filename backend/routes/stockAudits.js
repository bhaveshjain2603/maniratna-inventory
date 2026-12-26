import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { startAudit, listAudits, getAudit, scanAudit, reviewAudit, updateAuditItem, updateAuditEvent, finalizeAudit, undoAuditScan, deleteAudit } from '../controllers/stockAuditController.js';

const router = express.Router();
router.use(authenticate);
router.get('/', listAudits);
router.post('/', startAudit);
router.get('/:id', getAudit);
router.delete('/:id', deleteAudit);
router.get('/:id/report', getAudit);
router.post('/:id/scan', scanAudit);
router.post('/:id/review', reviewAudit);
router.patch('/:id/items/:itemId', updateAuditItem);
router.post('/:id/items/:itemId/undo-scan', undoAuditScan);
router.patch('/:id/events/:eventId', updateAuditEvent);
router.post('/:id/finalize', finalizeAudit);
export default router;
