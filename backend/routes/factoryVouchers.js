import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  createFactory,
  createFactoryVoucherDraft,
  deleteFactoryVoucherDraft,
  finalizeFactoryVoucher,
  getFactories,
  getFactoryStats,
  getFactoryVoucher,
  getFactoryVouchers,
  lookupFactoryProduct,
  updateFactoryVoucherDraft,
} from '../controllers/factoryVoucherController.js';

const router = express.Router();
router.use(authenticate);
router.get('/factories', getFactories);
router.post('/factories', createFactory);
router.get('/stats', getFactoryStats);
router.get('/products/:code', lookupFactoryProduct);
router.get('/', getFactoryVouchers);
router.post('/drafts', createFactoryVoucherDraft);
router.get('/:id', getFactoryVoucher);
router.put('/:id/draft', updateFactoryVoucherDraft);
router.delete('/:id/draft', deleteFactoryVoucherDraft);
router.post('/:id/finalize', finalizeFactoryVoucher);

export default router;
