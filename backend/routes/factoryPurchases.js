import express from 'express';
import { authenticate } from '../middleware/auth.js';
import * as purchases from '../controllers/factoryPurchaseController.js';

const router = express.Router();
router.use(authenticate);
router.get('/categories', purchases.categories);
router.get('/stats', purchases.stats);
router.get('/', purchases.list);
router.post('/drafts', purchases.createDraft);
router.get('/:id', purchases.get);
router.put('/:id/draft', purchases.updateDraft);
router.delete('/:id/draft', purchases.deleteDraft);
router.post('/:id/finalize', purchases.finalize);
export default router;
