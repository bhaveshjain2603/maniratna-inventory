import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { LedgerAccount, LedgerEntry, LedgerPeriod } from '../models/Ledger.js';
import Customer from '../models/Customer.js';
import Factory from '../models/Factory.js';
import Voucher from '../models/Voucher.js';
import FactoryVoucher from '../models/FactoryVoucher.js';
import Purchase from '../models/FactoryPurchaseVoucher.js';
import { financialYear, units, postEntry, postVoucher, assertOpen } from '../utils/ledgerPosting.js';
import { salesLedgerGroups } from '../utils/salesLedgerGroups.js';
import { fineWeightUnits, fineWeightFromUnits } from '../utils/fineWeight.js';

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const respond = (res, error) => res.status(error.status || 409).json({ message: error.message || 'Ledger operation failed' });
const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const user = (req) => validId(req.user?.id) ? req.user.id : undefined;
const dateValue = (value) => {
  if (!value || Number.isNaN(new Date(value).getTime())) throw bad('Enter a valid date');
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00+05:30' : value);
};
const dimensions = ['gold', 'stone', 'cash'];
const zero = () => ({ gold: 0, stone: 0, cash: 0 });
// Stored postings use receivables as positive. Present balances in inventory convention.
const inventoryBalance = (value) => Object.fromEntries(dimensions.map((key) => [key, -(value[key] || 0) || 0]));
const add = (a, b) => { for (const key of dimensions) a[key] += b[key] || 0; return a; };
async function partyFor(type, id) {
  if (!['Customer', 'Factory'].includes(type) || !validId(id)) throw bad('Select a valid account');
  const party = await (type === 'Customer' ? Customer : Factory).findById(id).lean();
  if (!party) throw bad('Account not found');
  return { partyType: type, party: party._id, name: party.name };
}
async function inTransaction(work) {
  const session = await mongoose.startSession();
  try { let result; await session.withTransaction(async () => { result = await work(session); }); return result; }
  finally { await session.endSession(); }
}

export const accounts = async (req, res) => {
  try {
    const type = req.query.type;
    if (type && !['Customer', 'Factory'].includes(type)) throw bad('Invalid account type');
    const [customers, factories, ledgerAccounts] = await Promise.all([
      !type || type === 'Customer' ? Customer.find().select('name phone').sort({ name: 1 }).lean() : [],
      !type || type === 'Factory' ? Factory.find().select('name phone').sort({ name: 1 }).lean() : [],
      LedgerAccount.find(type ? { partyType: type } : {}).lean(),
    ]);
    const sums = await LedgerEntry.aggregate([{ $match: { account: { $in: ledgerAccounts.map((a) => a._id) } } },
      { $group: { _id: '$account', gold: { $sum: '$gold' }, stone: { $sum: '$stone' },
        cash: { $sum: '$cash' }, lastDate: { $max: '$date' } } }]);
    const byParty = new Map(ledgerAccounts.map((a) => [`${a.partyType}:${a.party}`, a]));
    const byAccount = new Map(sums.map((s) => [String(s._id), s]));
    const result = [[customers, 'Customer'], [factories, 'Factory']].flatMap(([parties, partyType]) =>
      parties.map((p) => {
        const a = byParty.get(`${partyType}:${p._id}`);
        return { party: p._id, partyType, name: p.name, phone: p.phone, account: a?._id,
          balance: inventoryBalance(byAccount.get(String(a?._id)) || zero()) };
      }));
    res.json({ accounts: result });
  } catch (error) { respond(res, error); }
};

export const statement = async (req, res) => {
  try {
    const { type, party, year, from, to } = req.query;
    const info = await partyFor(type, party);
    const account = await LedgerAccount.findOne({ partyType: type, party }).lean();
    const fy = year || financialYear(new Date());
    if (!/^\d{4}$/.test(fy)) throw bad('Invalid financial year');
    const start = from ? dateValue(from) : new Date(`${fy}-04-01T00:00:00+05:30`);
    const end = to ? new Date(dateValue(to).getTime() + 86400000) : new Date(`${Number(fy) + 1}-04-01T00:00:00+05:30`);
    if (end <= start) throw bad('Invalid date range');
    const entries = account ? await LedgerEntry.find({ account: account._id, date: { $lt: end } })
      .select('-reference -remarks').sort({ date: 1, _id: 1 }).lean() : [];
    const legacySales = entries.filter((e) => e.sourceType === 'Sales' && !e.salesGroups?.length);
    if (legacySales.length) {
      const vouchers = await Voucher.find({ _id: { $in: legacySales.map((e) => e.sourceId) } }).lean();
      const byId = new Map(vouchers.map((v) => [String(v._id), v]));
      for (const entry of legacySales) {
        const voucher = byId.get(String(entry.sourceId));
        if (voucher) entry.salesGroups = salesLedgerGroups(voucher);
      }
    }
    // Stone weights follow the same posting direction as fine gold, in milligrams.
    const entryById = new Map(entries.map((entry) => [String(entry._id), entry]));
    const stoneWeightUnits = (entry) => {
      const source = entry.reversalOf ? entryById.get(String(entry.reversalOf)) || entry : entry;
      const weight = source.weights?.stone ?? source.salesGroups?.reduce((sum, group) => sum + Number(group.stone || 0), 0) ?? 0;
      return Math.sign(entry.gold || 0) * Math.round(Number(weight) * 1000);
    };
    const opening = zero();
    let openingStoneWeight = 0;
    const rows = [];
    for (const entry of entries) {
      if (entry.date < start) {
        add(opening, entry);
        openingStoneWeight += stoneWeightUnits(entry);
      }
      else rows.push(entry);
    }
    const balance = { ...opening };
    const totals = zero();
    const lines = rows.map((entry) => {
      add(balance, entry); add(totals, entry);
      return { ...entry, ...inventoryBalance(entry), balance: inventoryBalance(balance) };
    });
    const periodStoneWeight = rows.reduce((sum, entry) => sum + stoneWeightUnits(entry), 0);
    const closingStoneWeight = -(openingStoneWeight + periodStoneWeight) || 0;
    res.json({ account: { ...info, id: account?._id }, year: fy,
      opening: { ...inventoryBalance(opening), stoneWeight: -openingStoneWeight || 0, stone: -openingStoneWeight * 100 || 0 },
      totals: inventoryBalance(totals), closing: { ...inventoryBalance(balance), stoneWeight: closingStoneWeight, stone: closingStoneWeight * 100 }, entries: lines });
  } catch (error) { respond(res, error); }
};

export const manualEntry = async (req, res) => {
  try {
    const body = req.body;
    const info = await partyFor(body.partyType, body.party);
    const date = dateValue(body.date);
    if (!['Opening balance', 'Gold received', 'Gold issued', 'Payment received'].includes(body.type))
      throw bad('Select an entry type');
    const amounts = Object.fromEntries(dimensions.map((key) => [key, units(body[key] || 0, key === 'gold' ? 1000 : 100)]));
    if (body.type === 'Opening balance') {
      for (const key of dimensions) amounts[key] = -amounts[key];
    }
    let weights;
    let percentage;
    let fineWeightOverride = false;
    if (body.type === 'Gold issued' || body.type === 'Gold received') {
      const issued = body.partyType === 'Factory'
        ? body.type === 'Gold received'
        : body.type === 'Gold issued';
      const detailedWeights = body.partyType === 'Factory' || issued;
      const gross = Number(detailedWeights ? body.grossWeight : body.weight);
      const stone = detailedWeights ? Number(body.stoneWeight || 0) : 0;
      const tag = detailedWeights ? Number(body.tagWeight || 0) : 0;
      percentage = Number(body.percentage);
      if (![gross, stone, tag, percentage].every(Number.isFinite) || gross <= 0 || stone < 0 || tag < 0 ||
        stone + tag > gross || body.percentage === '' || body.percentage == null || percentage < 0 || percentage > 100)
        throw bad('Enter valid weights and a percentage from 0 to 100');
      const net = Math.round(gross * 1000 - Math.round(stone * 1000) - Math.round(tag * 1000)) / 1000;
      let fine = fineWeightFromUnits(fineWeightUnits(net, percentage));
      if (body.fineWeight !== undefined && body.fineWeight !== null && body.fineWeight !== '') {
        fine = Number(body.fineWeight);
        if (!Number.isFinite(fine) || fine < 0 || fine > net || Math.abs(fine * 1000000 - Math.round(fine * 1000000)) > 0.00001)
          throw bad('Enter a fine weight between zero and net weight, with up to 6 decimal places');
        fineWeightOverride = true;
      }
      weights = { gross: Math.round(gross * 1000) / 1000, stone: Math.round(stone * 1000) / 1000,
        tag: Math.round(tag * 1000) / 1000, net, fine };
      const issuedSign = info.partyType === 'Factory' ? -1 : 1;
      amounts.gold = (issued ? issuedSign : -issuedSign) * (Math.round(fine * 1000000) / 1000);
      if (issued) amounts.stone = units(weights.stone * 1000, 100);
      else if (amounts.stone < 0) throw bad('Stone amount must be positive');
    }
    const issued = body.type === 'Gold issued';
    const direction = info.partyType === 'Factory' ? -1 : 1;
    const directional = {
      'Gold received': { keys: ['gold', 'stone'], sign: direction * (issued ? 1 : -1) },
      'Gold issued': { keys: ['gold', 'stone'], sign: direction * (issued ? 1 : -1) },
      'Payment received': { keys: ['cash'], sign: -1 },
    }[body.type];
    if (directional) {
      for (const key of dimensions) {
        if (!directional.keys.includes(key) && amounts[key]) throw bad('Amount does not match the entry type');
        amounts[key] = Math.abs(amounts[key]) * directional.sign;
      }
    }
    if (dimensions.every((key) => amounts[key] === 0)) throw bad('Enter at least one amount');
    const key = body.type === 'Opening balance' ? `Opening:${info.partyType}:${info.party}:${financialYear(date)}` : `Manual:${randomUUID()}`;
    const entry = await inTransaction(async (session) => {
      if (body.type === 'Opening balance') {
        const account = await LedgerAccount.findOne({ partyType: info.partyType, party: info.party }).session(session);
        if (account && await LedgerEntry.exists({ account: account._id, date: { $lte: date } }).session(session))
          throw bad('This account already has entries. Carried balances are automatic.');
        if (await LedgerEntry.exists({ sourceKey: key }).session(session)) throw bad('Opening balance already exists');
      }
      return postEntry({
        ...info, date, type: body.type,
        sourceKey: key, sourceType: 'Manual', ...amounts, weights, percentage, fineWeightOverride, createdBy: user(req),
      }, session);
    });
    res.status(201).json({ entry });
  } catch (error) { respond(res, error); }
};

export const reverseEntry = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw bad('Invalid entry ID');
    const entry = await inTransaction(async (session) => {
      const original = await LedgerEntry.findById(req.params.id).session(session);
      if (!original || original.sourceType !== 'Manual' || original.reversalOf) throw bad('Only original manual entries can be reversed here');
      if (await LedgerEntry.exists({ sourceKey: 'ManualReversal:' + original._id }).session(session))
        throw bad('This entry has already been reversed');
      const account = await LedgerAccount.findById(original.account).session(session);
      return postEntry({ partyType: account.partyType, party: account.party, name: account.name,
        date: new Date(), type: 'Manual reversal', sourceKey: `ManualReversal:${original._id}`,
        sourceType: 'ManualReversal', reversalOf: original._id,
        ...Object.fromEntries(dimensions.map((key) => [key, -original[key]])),
        createdBy: user(req) }, session);
    });
    res.json({ entry });
  } catch (error) { respond(res, error); }
};

export const updateSalesFine = async (req, res) => {
  try {
    const index = Number(req.params.index);
    const fine = Number(req.body.fine);
    if (!validId(req.params.id) || !Number.isInteger(index) || index < 0 ||
      req.body.fine === '' || req.body.fine == null || !Number.isFinite(fine) || fine < 0 ||
      Math.abs(fine * 1000000 - Math.round(fine * 1000000)) > 0.00001)
      throw bad('Enter a valid fine weight with up to 6 decimal places');
    await inTransaction(async (session) => {
      const entry = await LedgerEntry.findOne({ _id: req.params.id, sourceType: 'Sales' }).session(session);
      if (!entry) throw bad('Sales ledger entry not found');
      await assertOpen(entry.date, session);
      const voucher = await Voucher.findById(entry.sourceId).session(session).lean();
      if (!voucher || voucher.status !== 'Finalized') throw bad('Only finalized sales entries can be edited');
      const groups = entry.salesGroups?.length ? entry.salesGroups.map((g) => ({ ...g })) : salesLedgerGroups(voucher);
      if (!groups[index] || fine > groups[index].net) throw bad('Fine weight must be between zero and net weight');
      groups[index].fine = fine;
      groups[index].fineWeightOverride = true;
      entry.salesGroups = groups;
      entry.gold = Math.round(groups.reduce((sum, g) => sum + Math.round(g.fine * 1000000), 0)) / 1000;
      entry.weights = { ...entry.weights, fine: entry.gold / 1000 };
      entry.fineWeightOverride = true;
      entry.markModified('salesGroups');
      await entry.save({ session });
    });
    res.json({ message: 'Ledger fine weight updated' });
  } catch (error) { respond(res, error); }
};

export const periods = async (_req, res) => {
  try { res.json({ periods: await LedgerPeriod.find().sort({ year: -1 }).lean() }); }
  catch (error) { respond(res, error); }
};
export const setPeriod = async (req, res) => {
  try {
    if (!/^\d{4}$/.test(req.params.year) || typeof req.body.closed !== 'boolean') throw bad('Invalid financial year');
    const period = await LedgerPeriod.findOneAndUpdate({ year: req.params.year }, {
      $set: { closed: req.body.closed, closedAt: req.body.closed ? new Date() : null, closedBy: user(req) },
    }, { upsert: true, new: true });
    res.json({ period });
  } catch (error) { respond(res, error); }
};

// Import only finalized vouchers in an explicitly selected date range.
export const importVouchers = async (req, res) => {
  try {
    const start = dateValue(req.body.from);
    const end = dateValue(req.body.to);
    if (end < start) throw bad('Invalid date range');
    const kinds = [['Sales', Voucher, 'customer'], ['Return', FactoryVoucher, 'factory'], ['Purchase', Purchase, 'factory']];
    let count = 0;
    let missingParty = 0;
    for (const [kind, model, partyField] of kinds) {
      const vouchers = await model.find({ status: 'Finalized', voucherDate: { $gte: start, $lt: new Date(end.getTime() + 86400000) } }).lean();
      for (const voucher of vouchers) {
        if (!voucher[partyField]) { missingParty++; continue; }
        const exists = await LedgerEntry.exists({ sourceKey: `${kind}:${voucher._id}` });
        if (exists) continue;
        if (kind === 'Purchase' && !voucher.settlementType) {
          if (!['Outright', 'Manufacturing'].includes(req.body.legacyPurchaseType))
            throw bad('Select a settlement type for historical purchases');
          voucher.settlementType = req.body.legacyPurchaseType;
        }
        await inTransaction((session) => postVoucher(kind, voucher, user(req), session));
        count++;
      }
    }
    res.json({ imported: count, missingParty });
  } catch (error) { respond(res, error); }
};
