import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLedgerBalance } from '../utils/ledgerBalance.js';

test('sales ledger applies signed opening, issued voucher, and receipt balances independently', () => {
  const result = calculateLedgerBalance([
    { entryType: 'OPENING_BALANCE', openingFineWeight: -96.484, openingStoneAmount: -1370 },
    { entryType: 'ISSUED', issuedFineWeight: 10, issuedStoneAmount: 500 },
    { entryType: 'RECEIVED', receivedFineWeight: 5, receivedStoneAmount: 2000 },
  ]);
  assert.deepEqual(result, { fineWeight: -101.484, stoneAmount: 130 });
});

test('gold-only and money-only receipts affect only their own balance', () => {
  const result = calculateLedgerBalance([
    { openingFineWeight: -1.25, openingStoneAmount: 88 },
    { receivedFineWeight: 8, receivedStoneAmount: 0 },
    { receivedFineWeight: 0, receivedStoneAmount: 1500 },
  ]);
  assert.deepEqual(result, { fineWeight: 6.75, stoneAmount: 1588 });
});

test('purchase ledger calculates factory received values and settlement', () => {
  const result = calculateLedgerBalance([
    { openingFineWeight: 45.25, openingStoneAmount: 2500 },
    { receivedFineWeight: 12.5, receivedStoneAmount: 800 },
    { issuedFineWeight: 5, issuedStoneAmount: 1000 },
  ]);
  assert.deepEqual(result, { fineWeight: 52.75, stoneAmount: 2300 });
});

test('negative values are preserved and decimal precision is stable', () => {
  const result = calculateLedgerBalance([
    { openingFineWeight: -0.1, openingStoneAmount: -0.1 },
    { receivedFineWeight: 0.2, receivedStoneAmount: 0.2 },
    { issuedFineWeight: 0.05, issuedStoneAmount: 0.05 },
  ]);
  assert.deepEqual(result, { fineWeight: 0.05, stoneAmount: 0.05 });
});
