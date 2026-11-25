import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  cancelVoucher, createCustomer, finalizeVoucher, getCustomers, reserveVoucherNumber,
  getVoucher, getVouchers, lookupVoucherProduct,
} from '../controllers/voucherController.js';

const router = express.Router();
router.use(authenticate);
router.get('/customers', getCustomers);
router.post('/customers', createCustomer);
router.post('/number', reserveVoucherNumber);
router.get('/products/:code', lookupVoucherProduct);
router.get('/', getVouchers);
router.post('/', finalizeVoucher);
router.get('/:id', getVoucher);
router.post('/:id/cancel', cancelVoucher);

export default router;
