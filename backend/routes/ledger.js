import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { accounts, statement, manualEntry, reverseEntry, updateSalesFine, periods, setPeriod, importVouchers } from '../controllers/ledgerController.js';

const router = express.Router();
router.use(authenticate);
router.get('/accounts', accounts);
router.get('/statement', statement);
router.post('/entries', manualEntry);
router.post('/entries/:id/reverse', reverseEntry);
router.patch('/entries/:id/sales-groups/:index', updateSalesFine);
router.get('/periods', periods);
router.put('/periods/:year', setPeriod);
router.post('/import', importVouchers);
export default router;
