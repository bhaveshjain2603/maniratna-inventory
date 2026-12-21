import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Factory from '../models/Factory.js';
import LedgerEntry from '../models/LedgerEntry.js';
import LedgerReconciliation from '../models/LedgerReconciliation.js';
import { calculateLedgerBalance } from '../utils/ledgerBalance.js';

const roundWeight = (value) => Number(Number(value || 0).toFixed(3));
const roundMoney = (value) => Number(Number(value || 0).toFixed(2));
const periodFor = (date) => {
  const value = new Date(date);
  const year = value.getMonth() >= 3 ? value.getFullYear() : value.getFullYear() - 1;
  return `FY${year}-${String(year + 1).slice(-2)}`;
};
const partyConfig = (ledgerType) => ledgerType === 'SALES'
  ? { partyType: 'CUSTOMER', Model: Customer }
  : { partyType: 'FACTORY', Model: Factory };
const validLedgerType = (value) => ['SALES', 'PURCHASE'].includes(value);
const validId = (value) => mongoose.Types.ObjectId.isValid(value);
const configuredCutoverDate = () => {
  const date = process.env.LEDGER_CUTOVER_DATE ? new Date(process.env.LEDGER_CUTOVER_DATE) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};
const getPostedEntries = (filter) => LedgerEntry.find({ ...filter, status: 'Posted' })
  .sort({ transactionDate: 1, createdAt: 1, _id: 1 });

const parseDateFilter = (query) => {
  const date = {};
  if (query.startDate && !Number.isNaN(new Date(query.startDate).getTime())) date.$gte = new Date(query.startDate);
  if (query.endDate && !Number.isNaN(new Date(query.endDate).getTime())) {
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);
    date.$lte = end;
  }
  return Object.keys(date).length ? date : null;
};

export const getLedgerParties = async (req, res) => {
  try {
    const ledgerType = req.params.ledgerType;
    if (!validLedgerType(ledgerType)) return res.status(400).json({ message: 'Invalid ledger type' });
    const { partyType, Model } = partyConfig(ledgerType);
    const [parties, entries] = await Promise.all([
      Model.find().sort({ name: 1 }).lean(),
      LedgerEntry.find({ ledgerType, partyType, status: 'Posted' }).sort({ transactionDate: 1, createdAt: 1, _id: 1 }).lean(),
    ]);
    const byParty = new Map();
    for (const entry of entries) {
      const key = String(entry.partyId);
      if (!byParty.has(key)) byParty.set(key, []);
      byParty.get(key).push(entry);
    }
    const result = parties.map((party) => {
      const rows = byParty.get(String(party._id)) || [];
      const opening = [...rows].reverse().find((entry) => entry.entryType === 'OPENING_BALANCE');
      const active = opening
        ? [opening, ...rows.filter((entry) => entry._id.toString() !== opening._id.toString() && new Date(entry.transactionDate) >= new Date(opening.transactionDate))]
        : rows;
      const balance = calculateLedgerBalance(active);
      const last = active[active.length - 1];
      return {
        ...party,
        openingFineWeight: Number(opening?.openingFineWeight || 0),
        openingStoneAmount: Number(opening?.openingStoneAmount || 0),
        fineWeightBalance: balance.fineWeight,
        stoneAmountBalance: balance.stoneAmount,
        lastTransactionDate: last?.transactionDate || null,
        ledgerPeriod: opening?.periodKey || periodFor(last?.transactionDate || new Date()),
      };
    });
    const search = String(req.query.search || '').trim().toLowerCase();
    const filtered = search ? result.filter((party) => party.name.toLowerCase().includes(search)) : result;
    res.json({ parties: filtered, cutoverDate: configuredCutoverDate() });
  } catch {
    res.status(500).json({ message: 'Unable to load ledger parties' });
  }
};

export const getPartyLedger = async (req, res) => {
  try {
    const ledgerType = req.params.ledgerType;
    const partyId = req.params.partyId;
    if (!validLedgerType(ledgerType) || !validId(partyId)) return res.status(400).json({ message: 'Invalid ledger or party ID' });
    const { partyType, Model } = partyConfig(ledgerType);
    const party = await Model.findById(partyId).lean();
    if (!party) return res.status(404).json({ message: 'Party not found' });
    const allEntries = (await getPostedEntries({ ledgerType, partyType, partyId })).map((entry) => entry.toObject());
    const opening = [...allEntries].reverse().find((entry) => entry.entryType === 'OPENING_BALANCE');
    const baseRows = opening
      ? [opening, ...allEntries.filter((entry) => entry._id.toString() !== opening._id.toString() && new Date(entry.transactionDate) >= new Date(opening.transactionDate))]
      : allEntries;
    let balance = { fineWeight: 0, stoneAmount: 0 };
    const withBalances = baseRows.map((entry) => {
      balance = {
        fineWeight: roundWeight(balance.fineWeight + Number(entry.openingFineWeight || 0) + Number(entry.receivedFineWeight || 0) - Number(entry.issuedFineWeight || 0)),
        stoneAmount: roundMoney(balance.stoneAmount + Number(entry.openingStoneAmount || 0) + Number(entry.receivedStoneAmount || 0) - Number(entry.issuedStoneAmount || 0)),
      };
      return { ...entry, fineWeightBalance: balance.fineWeight, stoneAmountBalance: balance.stoneAmount };
    });
    const current = withBalances.at(-1) || calculateLedgerBalance(baseRows);
    const totals = baseRows.filter((entry) => entry.source === 'LEGACY_MANUAL').reduce((sum, entry) => ({
      receivedFineWeight: roundWeight(sum.receivedFineWeight + Number(entry.receivedFineWeight || 0)),
      issuedFineWeight: roundWeight(sum.issuedFineWeight + Number(entry.issuedFineWeight || 0)),
      receivedStoneAmount: roundMoney(sum.receivedStoneAmount + Number(entry.receivedStoneAmount || 0)),
      issuedStoneAmount: roundMoney(sum.issuedStoneAmount + Number(entry.issuedStoneAmount || 0)),
    }), { receivedFineWeight: 0, issuedFineWeight: 0, receivedStoneAmount: 0, issuedStoneAmount: 0 });
    const startDate = parseDateFilter({ startDate: req.query.startDate });
    const endDate = parseDateFilter({ endDate: req.query.endDate });
    const reference = String(req.query.reference || '').trim().toLowerCase();
    const filtered = withBalances.filter((entry) => {
      const time = new Date(entry.transactionDate).getTime();
      if (startDate?.$gte && time < startDate.$gte.getTime()) return false;
      if (endDate?.$lte && time > endDate.$lte.getTime()) return false;
      if (reference && !String(entry.referenceNumber || '').toLowerCase().includes(reference)) return false;
      return true;
    });
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    res.json({
      party,
      openingFineWeight: Number(opening?.openingFineWeight || 0),
      openingStoneAmount: Number(opening?.openingStoneAmount || 0),
      fineWeightBalance: current.fineWeight,
      stoneAmountBalance: current.stoneAmount,
      totals,
      ledgerPeriod: opening?.periodKey || periodFor(current?.transactionDate || new Date()),
      cutoverDate: configuredCutoverDate(),
      entries: filtered.slice((page - 1) * limit, page * limit),
      total: filtered.length,
      page,
      pages: Math.ceil(filtered.length / limit),
    });
  } catch {
    res.status(500).json({ message: 'Unable to load party ledger' });
  }
};

export const getLedgerConfig = (_req, res) => {
  res.json({ cutoverDate: configuredCutoverDate() });
};

const createManualEntry = async (req, res, ledgerType, entryType, source) => {
  const { partyType, Model } = partyConfig(ledgerType);
  const partyId = req.body.partyId;
  if (!validId(partyId)) return res.status(400).json({ message: 'Select a valid party' });
  const transactionDate = new Date(req.body.transactionDate);
  const fine = Number(req.body.fineWeight || 0);
  const amount = Number(req.body.stoneAmount || 0);
  if (Number.isNaN(transactionDate.getTime())) return res.status(400).json({ message: 'Transaction date is required' });
  if (![fine, amount].every(Number.isFinite) || fine < 0 || amount < 0 || (fine === 0 && amount === 0)) {
    return res.status(400).json({ message: 'Enter a positive fine weight or stone amount' });
  }
  try {
    const party = await Model.findById(partyId).lean();
    if (!party) return res.status(404).json({ message: 'Party not found' });
    const received = entryType === 'RECEIVED';
    const entry = await LedgerEntry.create({
      ledgerType, partyType, partyId, partyNameSnapshot: party.name, entryType,
      transactionDate, referenceType: source, referenceNumber: String(req.body.referenceNumber || '').trim(),
      receivedFineWeight: received ? roundWeight(fine) : 0,
      issuedFineWeight: received ? 0 : roundWeight(fine),
      receivedStoneAmount: received ? roundMoney(amount) : 0,
      issuedStoneAmount: received ? 0 : roundMoney(amount),
      particulars: String(req.body.particulars || '').trim(),
      idempotencyKey: req.body.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
      source,
      createdBy: req.user.id,
    });
    res.status(201).json({ entry });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'This ledger submission was already saved' : 'Unable to save ledger entry' });
  }
};

export const createSalesReceipt = (req, res) => createManualEntry(req, res, 'SALES', 'RECEIVED', 'MANUAL_RECEIPT');
export const createPurchaseSettlement = (req, res) => createManualEntry(req, res, 'PURCHASE', 'ISSUED', 'MANUAL_SETTLEMENT');
export const createSalesHistoricalEntry = (req, res) => createHistoricalEntry(req, res, 'SALES');
export const createPurchaseHistoricalEntry = (req, res) => createHistoricalEntry(req, res, 'PURCHASE');

const createHistoricalEntry = async (req, res, ledgerType) => {
  const entryType = String(req.body.entryType || '');
  if (!['RECEIVED', 'ISSUED'].includes(entryType)) return res.status(400).json({ message: 'Select RECEIVED or ISSUED' });
  const { partyType, Model } = partyConfig(ledgerType);
  const partyId = req.body.partyId;
  const transactionDate = new Date(req.body.transactionDate);
  const receivedFineWeight = Number(req.body.receivedFineWeight || 0);
  const issuedFineWeight = Number(req.body.issuedFineWeight || 0);
  const receivedStoneAmount = Number(req.body.receivedStoneAmount || 0);
  const issuedStoneAmount = Number(req.body.issuedStoneAmount || 0);
  const issuedGrossWeight = Number(req.body.issuedGrossWeight || 0);
  const issuedStoneWeight = Number(req.body.issuedStoneWeight || 0);
  const issuedTagLessWeight = Number(req.body.issuedTagLessWeight || 0);
  const issuedNetWeight = Number(req.body.issuedNetWeight || 0);
  const issuedPercentage = Number(req.body.issuedPercentage || 0);
  if (!validId(partyId)) return res.status(400).json({ message: 'Select a valid party' });
  if (Number.isNaN(transactionDate.getTime())) return res.status(400).json({ message: 'Transaction date is required' });
  const values = [receivedFineWeight, issuedFineWeight, receivedStoneAmount, issuedStoneAmount, issuedGrossWeight, issuedStoneWeight, issuedTagLessWeight, issuedNetWeight, issuedPercentage];
  if (!values.every((value) => Number.isFinite(value) && value >= 0)) return res.status(400).json({ message: 'Amounts must be zero or positive' });
  if (issuedPercentage > 100) return res.status(400).json({ message: 'Percentage must be between 0 and 100' });
  const isReceived = entryType === 'RECEIVED';
  if ((isReceived && (issuedFineWeight !== 0 || issuedStoneAmount !== 0)) || (!isReceived && (receivedFineWeight !== 0 || receivedStoneAmount !== 0))) return res.status(400).json({ message: 'Only values for the selected transaction direction can be entered' });
  if (isReceived ? receivedFineWeight === 0 && receivedStoneAmount === 0 : issuedFineWeight === 0 && issuedStoneAmount === 0) return res.status(400).json({ message: 'Enter a positive fine weight or stone amount' });
  try {
    const party = await Model.findById(partyId).lean();
    if (!party) return res.status(404).json({ message: 'Party not found' });
    const entry = await LedgerEntry.create({
      ledgerType, partyType, partyId, partyNameSnapshot: party.name, entryType, status: 'Posted',
      transactionDate, referenceType: 'LEGACY_MANUAL', referenceNumber: String(req.body.referenceNumber || '').trim(),
      receivedFineWeight: isReceived ? roundWeight(receivedFineWeight) : 0,
      issuedFineWeight: isReceived ? 0 : roundWeight(issuedFineWeight),
      receivedStoneAmount: isReceived ? roundMoney(receivedStoneAmount) : 0,
      issuedStoneAmount: isReceived ? 0 : roundMoney(issuedStoneAmount),
      issuedGrossWeight: isReceived ? 0 : roundWeight(issuedGrossWeight),
      issuedStoneWeight: isReceived ? 0 : roundWeight(issuedStoneWeight),
      issuedTagLessWeight: isReceived ? 0 : roundWeight(issuedTagLessWeight),
      issuedNetWeight: isReceived ? 0 : roundWeight(issuedNetWeight),
      issuedPercentage: isReceived ? 0 : Number(issuedPercentage.toFixed(2)),
      particulars: String(req.body.particulars || '').trim(), remarks: String(req.body.particulars || '').trim(),
      source: 'LEGACY_MANUAL', idempotencyKey: req.body.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
      createdBy: req.user.id,
    });
    res.status(201).json({ entry });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'This historical entry was already saved' : 'Unable to save historical ledger entry' });
  }
};

export const createOpeningBalance = async (req, res) => {
  try {
    const { ledgerType, partyId, effectiveDate } = req.body;
    if (!validLedgerType(ledgerType)) return res.status(400).json({ message: 'Select a valid ledger type' });
    if (!validId(partyId)) return res.status(400).json({ message: 'Select a valid party' });
    const { partyType, Model } = partyConfig(ledgerType);
    const party = await Model.findById(partyId).lean();
    if (!party) return res.status(404).json({ message: 'Party not found' });
    const date = new Date(effectiveDate);
    const fine = Number(req.body.openingFineWeight || 0);
    const amount = Number(req.body.openingStoneAmount || 0);
    if (Number.isNaN(date.getTime()) || !Number.isFinite(fine) || !Number.isFinite(amount)) return res.status(400).json({ message: 'Enter a valid date and opening balances' });
    const entry = await LedgerEntry.create({
      ledgerType, partyType, partyId, partyNameSnapshot: party.name, entryType: 'OPENING_BALANCE', status: 'Draft',
      transactionDate: date, periodKey: periodFor(date), openingFineWeight: roundWeight(fine), openingStoneAmount: roundMoney(amount),
      referenceType: 'OPENING_BALANCE', referenceNumber: String(req.body.sourceReference || '').trim(),
      particulars: String(req.body.remarks || '').trim(), remarks: String(req.body.remarks || '').trim(), source: 'OPENING_BALANCE', createdBy: req.user.id,
    });
    res.status(201).json({ entry });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'An opening balance already exists for this party and period' : 'Unable to save opening balance draft' });
  }
};

export const getOpeningBalances = async (_req, res) => {
  try {
    const entries = await LedgerEntry.find({ entryType: 'OPENING_BALANCE' }).sort({ transactionDate: -1, createdAt: -1 });
    res.json({ entries });
  } catch {
    res.status(500).json({ message: 'Unable to load opening balances' });
  }
};

export const getOpeningBalance = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid opening balance ID' });
    const entry = await LedgerEntry.findOne({ _id: req.params.id, entryType: 'OPENING_BALANCE' });
    if (!entry) return res.status(404).json({ message: 'Opening balance not found' });
    res.json({ entry });
  } catch {
    res.status(500).json({ message: 'Unable to load opening balance' });
  }
};

export const updateOpeningBalance = async (req, res) => {
  try {
    const entry = await LedgerEntry.findOne({ _id: req.params.id, entryType: 'OPENING_BALANCE', status: 'Draft' });
    if (!entry) return res.status(404).json({ message: 'Opening balance draft not found' });
    if (entry.createdBy && String(entry.createdBy) !== String(req.user.id)) return res.status(403).json({ message: 'You cannot edit this draft' });
    const date = new Date(req.body.effectiveDate);
    const fine = Number(req.body.openingFineWeight || 0);
    const amount = Number(req.body.openingStoneAmount || 0);
    if (Number.isNaN(date.getTime()) || !Number.isFinite(fine) || !Number.isFinite(amount)) return res.status(400).json({ message: 'Enter a valid date and opening balances' });
    entry.transactionDate = date;
    entry.periodKey = periodFor(date);
    entry.openingFineWeight = roundWeight(fine);
    entry.openingStoneAmount = roundMoney(amount);
    entry.referenceNumber = String(req.body.sourceReference || '').trim();
    entry.remarks = String(req.body.remarks || '').trim();
    entry.particulars = entry.remarks;
    await entry.save();
    res.json({ entry });
  } catch {
    res.status(500).json({ message: 'Unable to update opening balance draft' });
  }
};

export const confirmOpeningBalance = async (req, res) => {
  try {
    const entry = await LedgerEntry.findOne({ _id: req.params.id, entryType: 'OPENING_BALANCE', status: 'Draft' });
    if (!entry) return res.status(404).json({ message: 'Opening balance draft not found' });
    if (entry.createdBy && String(entry.createdBy) !== String(req.user.id)) return res.status(403).json({ message: 'You cannot confirm this draft' });
    entry.status = 'Posted';
    entry.confirmedBy = req.user.id;
    entry.confirmedAt = new Date();
    await entry.save();
    res.json({ entry });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'A confirmed opening balance already exists for this party and period' : 'Unable to confirm opening balance' });
  }
};

export const postSalesVoucher = async (voucher, userId, session) => {
  if (!voucher.customer) return;
  const exists = await LedgerEntry.findOne({ referenceType: 'SALES_VOUCHER', referenceId: voucher._id, entryType: 'ISSUED' }).session(session);
  if (exists) return;
  await LedgerEntry.create([{
    ledgerType: 'SALES', partyType: 'CUSTOMER', partyId: voucher.customer,
    partyNameSnapshot: voucher.customerSnapshot?.name || '', entryType: 'ISSUED', status: 'Posted',
    transactionDate: voucher.voucherDate, referenceType: 'SALES_VOUCHER', referenceId: voucher._id,
    referenceNumber: voucher.voucherNumber, issuedFineWeight: roundWeight(voucher.totals?.totalFineWeight),
    issuedStoneAmount: roundMoney(voucher.totals?.totalStoneAmount), particulars: 'Sales voucher',
    source: 'AUTO_VOUCHER', createdBy: userId,
  }], { session });
};

export const reverseSalesVoucher = async (voucher, userId, session) => {
  const original = await LedgerEntry.findOne({ referenceType: 'SALES_VOUCHER', referenceId: voucher._id, entryType: 'ISSUED' }).session(session);
  if (!original) return;
  const exists = await LedgerEntry.findOne({ entryType: 'REVERSAL', reversedEntryId: original._id }).session(session);
  if (exists) return;
  await LedgerEntry.create([{
    ledgerType: 'SALES', partyType: 'CUSTOMER', partyId: original.partyId,
    partyNameSnapshot: original.partyNameSnapshot, entryType: 'REVERSAL', status: 'Posted',
    transactionDate: new Date(), referenceType: 'SALES_VOUCHER_REVERSAL', referenceId: voucher._id,
    referenceNumber: voucher.voucherNumber, receivedFineWeight: original.issuedFineWeight,
    receivedStoneAmount: original.issuedStoneAmount, particulars: 'Sales voucher cancellation reversal',
    source: 'REVERSAL', reversedEntryId: original._id, createdBy: userId,
  }], { session });
};

export const reverseLedgerEntry = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid ledger entry ID' });
    const original = await LedgerEntry.findOne({ _id: req.params.id, status: 'Posted' });
    if (!original) return res.status(404).json({ message: 'Posted ledger entry not found' });
    if (original.entryType === 'REVERSAL') return res.status(400).json({ message: 'A reversal entry cannot be reversed directly' });
    const prior = await LedgerEntry.findOne({ entryType: 'REVERSAL', reversedEntryId: original._id });
    if (prior) return res.status(409).json({ message: 'This ledger entry has already been reversed' });
    const transactionDate = req.body.transactionDate ? new Date(req.body.transactionDate) : new Date();
    if (Number.isNaN(transactionDate.getTime())) return res.status(400).json({ message: 'Enter a valid reversal date' });
    const entry = await LedgerEntry.create({
      ledgerType: original.ledgerType, partyType: original.partyType, partyId: original.partyId,
      partyNameSnapshot: original.partyNameSnapshot, entryType: 'REVERSAL', status: 'Posted',
      transactionDate, referenceType: 'LEDGER_REVERSAL', referenceId: original._id,
      referenceNumber: original.referenceNumber,
      receivedFineWeight: original.entryType === 'OPENING_BALANCE'
        ? Math.max(-Number(original.openingFineWeight || 0), 0) : original.issuedFineWeight,
      issuedFineWeight: original.entryType === 'OPENING_BALANCE'
        ? Math.max(Number(original.openingFineWeight || 0), 0) : original.receivedFineWeight,
      receivedStoneAmount: original.entryType === 'OPENING_BALANCE'
        ? Math.max(-Number(original.openingStoneAmount || 0), 0) : original.issuedStoneAmount,
      issuedStoneAmount: original.entryType === 'OPENING_BALANCE'
        ? Math.max(Number(original.openingStoneAmount || 0), 0) : original.receivedStoneAmount,
      particulars: String(req.body.remarks || `Reversal of ${original.referenceNumber || 'ledger entry'}`).trim(),
      remarks: String(req.body.remarks || '').trim(), source: 'REVERSAL',
      reversedEntryId: original._id, createdBy: req.user.id,
    });
    res.status(201).json({ entry });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'This ledger entry has already been reversed' : 'Unable to reverse ledger entry' });
  }
};

export const createReconciliation = async (req, res) => {
  try {
    const { ledgerType, partyId } = req.body;
    if (!validLedgerType(ledgerType) || !validId(partyId)) return res.status(400).json({ message: 'Select a valid ledger and party' });
    const { partyType, Model } = partyConfig(ledgerType);
    const party = await Model.findById(partyId).lean();
    if (!party) return res.status(404).json({ message: 'Party not found' });
    const entries = (await getPostedEntries({ ledgerType, partyType, partyId })).map((entry) => entry.toObject());
    const opening = [...entries].reverse().find((entry) => entry.entryType === 'OPENING_BALANCE');
    const active = opening ? [opening, ...entries.filter((entry) => entry._id.toString() !== opening._id.toString() && new Date(entry.transactionDate) >= new Date(opening.transactionDate))] : entries;
    const balance = calculateLedgerBalance(active);
    const comparedFineWeight = Number(req.body.comparedFineWeight);
    const comparedStoneAmount = Number(req.body.comparedStoneAmount);
    if (!Number.isFinite(comparedFineWeight) || !Number.isFinite(comparedStoneAmount)) return res.status(400).json({ message: 'Enter both comparison balances' });
    const fineWeightDifference = roundWeight(balance.fineWeight - comparedFineWeight);
    const stoneAmountDifference = roundMoney(balance.stoneAmount - comparedStoneAmount);
    const record = await LedgerReconciliation.create({
      ledgerType, partyType, partyId, partyNameSnapshot: party.name,
      applicationFineWeight: balance.fineWeight, applicationStoneAmount: balance.stoneAmount,
      comparedFineWeight: roundWeight(comparedFineWeight), comparedStoneAmount: roundMoney(comparedStoneAmount),
      fineWeightDifference, stoneAmountDifference,
      status: fineWeightDifference === 0 && stoneAmountDifference === 0 ? 'MATCHED' : 'DIFFERENCE FOUND',
      remarks: String(req.body.remarks || '').trim(), reconciledBy: req.user.id, reconciledAt: new Date(),
    });
    res.status(201).json({ reconciliation: record });
  } catch {
    res.status(500).json({ message: 'Unable to save reconciliation' });
  }
};

export const getPartyReconciliations = async (req, res) => {
  try {
    const { partyType, partyId } = req.params;
    const ledgerType = partyType === 'CUSTOMER' ? 'SALES' : partyType === 'FACTORY' ? 'PURCHASE' : '';
    if (!ledgerType || !validId(partyId)) return res.status(400).json({ message: 'Invalid party type or ID' });
    const reconciliations = await LedgerReconciliation.find({ ledgerType, partyType, partyId }).sort({ reconciledAt: -1 });
    res.json({ reconciliations });
  } catch {
    res.status(500).json({ message: 'Unable to load reconciliation history' });
  }
};
