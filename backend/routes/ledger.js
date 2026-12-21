import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  confirmOpeningBalance,
  createOpeningBalance,
  createPurchaseHistoricalEntry,
  createPurchaseSettlement,
  createReconciliation,
  createSalesHistoricalEntry,
  createSalesReceipt,
  getLedgerParties,
  getLedgerConfig,
  getOpeningBalance,
  getOpeningBalances,
  getPartyLedger,
  getPartyReconciliations,
  reverseLedgerEntry,
  updateOpeningBalance,
} from '../controllers/ledgerController.js';

const router = express.Router();
router.use(authenticate);
router.get('/config', getLedgerConfig);
router.get('/sales/parties', (req, res) => { req.params.ledgerType = 'SALES'; return getLedgerParties(req, res); });
router.get('/purchase/parties', (req, res) => { req.params.ledgerType = 'PURCHASE'; return getLedgerParties(req, res); });
router.get('/sales/:partyId', (req, res) => { req.params.ledgerType = 'SALES'; return getPartyLedger(req, res); });
router.get('/purchase/:partyId', (req, res) => { req.params.ledgerType = 'PURCHASE'; return getPartyLedger(req, res); });
router.post('/sales/receipts', createSalesReceipt);
router.post('/purchase/settlements', createPurchaseSettlement);
router.post('/sales/historical-entries', createSalesHistoricalEntry);
router.post('/purchase/historical-entries', createPurchaseHistoricalEntry);
router.post('/entries/:id/reverse', reverseLedgerEntry);
router.post('/reconciliation', createReconciliation);
router.get('/reconciliation/:partyType/:partyId', getPartyReconciliations);
router.get('/reports/sales-balances', (req, res) => { req.params.ledgerType = 'SALES'; return getLedgerParties(req, res); });
router.get('/reports/purchase-balances', (req, res) => { req.params.ledgerType = 'PURCHASE'; return getLedgerParties(req, res); });
router.get('/opening-balances', getOpeningBalances);
router.post('/opening-balances', createOpeningBalance);
router.get('/opening-balances/:id', getOpeningBalance);
router.patch('/opening-balances/:id', updateOpeningBalance);
router.post('/opening-balances/:id/confirm', confirmOpeningBalance);

export default router;
