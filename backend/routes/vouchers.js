import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  cancelVoucher, createCustomer, createVoucherDraft, finalizeVoucher, getCustomers, reserveVoucherNumber,
  getVoucher, getVoucherCustomers, getVouchers, lookupVoucherProduct,
  updateVoucherDraft,
} from '../controllers/voucherController.js';

const router = express.Router();
router.use(authenticate);
router.get('/customers/history', getVoucherCustomers);
router.get('/customers', getCustomers);
router.post('/customers', createCustomer);
router.post('/number', reserveVoucherNumber);
router.post('/drafts', createVoucherDraft);
router.get('/products/:code', lookupVoucherProduct);
router.get('/', getVouchers);
router.post('/', finalizeVoucher);
router.put('/:id/draft', updateVoucherDraft);
router.post('/:id/finalize', finalizeVoucher);
router.get('/:id', getVoucher);
router.post('/:id/cancel', cancelVoucher);

export default router;
