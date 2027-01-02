import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { accounts, statement, manualEntry, reverseEntry, periods, setPeriod, importVouchers } from '../controllers/ledgerController.js';

const router = express.Router();
router.use(authenticate);
router.get('/accounts', accounts);
router.get('/statement', statement);
router.post('/entries', manualEntry);
router.post('/entries/:id/reverse', reverseEntry);
router.get('/periods', periods);
router.put('/periods/:year', setPeriod);
router.post('/import', importVouchers);
export default router;
