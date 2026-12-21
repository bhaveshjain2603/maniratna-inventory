import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import LedgerEntry from '../models/LedgerEntry.js';

const partyId = new mongoose.Types.ObjectId();

test('ledger model rejects a factory in Sales Ledger', async () => {
  const entry = new LedgerEntry({
    ledgerType: 'SALES', partyType: 'FACTORY', partyId, entryType: 'RECEIVED', transactionDate: new Date(),
    receivedFineWeight: 1, receivedStoneAmount: 0,
  });
  await assert.rejects(entry.validate(), /Sales ledger entries must reference a customer/);
});

test('ledger model rejects values in both directions for a normal entry', async () => {
  const entry = new LedgerEntry({
    ledgerType: 'SALES', partyType: 'CUSTOMER', partyId, entryType: 'RECEIVED', transactionDate: new Date(),
    receivedFineWeight: 1, issuedStoneAmount: 2,
  });
  await assert.rejects(entry.validate(), /Received entries cannot include issued amounts/);
});

test('signed opening balances validate without being converted to transactions', async () => {
  const entry = new LedgerEntry({
    ledgerType: 'PURCHASE', partyType: 'FACTORY', partyId, entryType: 'OPENING_BALANCE',
    transactionDate: new Date(), openingFineWeight: -45.25, openingStoneAmount: -2500,
    status: 'Draft',
  });
  await entry.validate();
  assert.equal(entry.openingFineWeight, -45.25);
  assert.equal(entry.openingStoneAmount, -2500);
  assert.equal(entry.receivedFineWeight, 0);
  assert.equal(entry.issuedFineWeight, 0);
});

test('issued historical entries retain the Excel weight and percentage details', async () => {
  const entry = new LedgerEntry({
    ledgerType: 'SALES', partyType: 'CUSTOMER', partyId, entryType: 'ISSUED', transactionDate: new Date(),
    issuedGrossWeight: 14.99, issuedStoneWeight: 0.02, issuedTagLessWeight: 0.12,
    issuedNetWeight: 14.87, issuedPercentage: 96, issuedFineWeight: 14.275, issuedStoneAmount: 20,
  });
  await entry.validate();
  assert.equal(entry.issuedGrossWeight, 14.99);
  assert.equal(entry.issuedStoneWeight, 0.02);
  assert.equal(entry.issuedTagLessWeight, 0.12);
  assert.equal(entry.issuedNetWeight, 14.87);
  assert.equal(entry.issuedPercentage, 96);
  assert.equal(entry.issuedFineWeight, 14.275);
});

test('issued historical percentage cannot exceed 100', async () => {
  const entry = new LedgerEntry({
    ledgerType: 'SALES', partyType: 'CUSTOMER', partyId, entryType: 'ISSUED', transactionDate: new Date(),
    issuedFineWeight: 1, issuedPercentage: 101,
  });
  await assert.rejects(entry.validate(), /Path `issuedPercentage` \(101\) is more than maximum allowed value \(100\)/);
});
