import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import Counter from '../models/VoucherCounter.js';
import { StockAudit, StockAuditItem, StockAuditEvent } from '../models/StockAudit.js';
import { exactFactoryTag, numberedInventoryIds } from '../utils/factoryTag.js';
import Voucher from '../models/Voucher.js';
import FactoryVoucher from '../models/FactoryVoucher.js';

const bulk = ['Earrings (Without Tag)', 'Gents Ring (Without Tag)', 'Ladies Ring (Without Tag)', 'Baby Rings (Without Tag)'];
const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const snapshot = (p) => ({
  product: p._id, productCode: p.productCode, factoryTagNumber: p.factoryTagNumber || p.productCode,
  category: p.category, gross: Number(p.weight?.gross || 0), stone: Number(p.weight?.stone || 0), net: Number(p.weight?.net || 0),
});
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const respondError = (res, error) => res.status(error.status || 500).json({ message: error.status ? error.message : 'Unable to complete stock audit action', error: error.message });
const transaction = async (work) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  }
  finally { await session.endSession(); }
};
const lockAudit = async (id, session, allowed = ['Draft', 'Review']) => {
  if (!validId(id)) throw fail('Invalid audit ID');
  const audit = await StockAudit.findOneAndUpdate({ _id: id, status: { $in: allowed } }, { $inc: { revision: 1 } }, { new: true, session });
  if (!audit) throw fail('Audit not found or already finalized', 409);
  return audit;
};
const weightSummary = (items) => {
  const sum = items.reduce((s, i) => {
    const gross = Math.round((i.gross || 0) * 1000);
    s.gross += gross; s.stone += Math.round((i.stone || 0) * 1000); s.net += Math.round((i.net || 0) * 1000);
    if (i.stone > 0) s.stoneGross += gross; else s.plainGross += gross;
    return s;
  }, { gross: 0, stone: 0, net: 0, plainGross: 0, stoneGross: 0 });
  return Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, value / 1000]));
};
const summarize = (items, events, status) => {
  const expected = items.filter((i) => i.expected);
  const verified = expected.filter((i) => i.scannedAt);
  const missing = expected.filter((i) => i.disposition === 'Missing');
  const moved = expected.filter((i) => i.disposition === 'Moved During Audit');
  return {
    expected: expected.length, verified: verified.length, remaining: expected.filter((i) => !i.scannedAt && i.disposition !== 'Moved During Audit').length,
    missing: missing.length, moved: moved.length, unexpected: items.filter((i) => !i.expected).length + events.length,
    mismatches: items.filter((i) => i.disposition === 'Weight Mismatch').length,
    accuracy: expected.length ? Math.round(verified.length / expected.length * 10000) / 100 : 0,
    expectedWeight: weightSummary(expected), verifiedWeight: weightSummary(verified),
    pendingWeight: weightSummary(expected.filter((i) => !i.scannedAt && i.disposition !== 'Moved During Audit')),
  };
};
const reconcile = async (audit, session) => {
  const items = await StockAuditItem.find({ audit: audit._id }).session(session).lean();
  const pending = items.filter((i) => i.expected && !i.scannedAt);
  const ids = pending.map((i) => i.product);
  const products = await Product.find({ _id: { $in: ids } }).select('status').session(session).lean();
  const statusById = new Map(products.map((p) => [String(p._id), p.status]));
  const movements = await Transaction.find({ product: { $in: ids }, createdAt: { $gte: audit.startedAt }, statusType: { $in: ['Sold', 'Returned', 'In Stock'] } })
    .sort({ createdAt: -1, _id: -1 }).session(session).lean();
  const latest = new Map();
  for (const m of movements) if (!latest.has(String(m.product))) latest.set(String(m.product), m);
  const changes = items.map((i) => {
    let disposition = !i.expected ? 'Unexpected' : i.scannedAt ? 'Verified' : 'Missing';
    let movement = null;
    if (i.scannedAt && i.actualGross != null && Math.abs(i.actualGross - i.gross) > i.tolerance + 1e-9) disposition = 'Weight Mismatch';
    if (i.expected && !i.scannedAt) {
      const m = latest.get(String(i.product));
      const current = statusById.get(String(i.product));
      if (m && ['Sold', 'Returned'].includes(m.statusType) && current === m.statusType) {
        disposition = 'Moved During Audit';
        movement = { status: m.statusType, reference: m.voucherNumber || m.factoryVoucherNumber || '', date: m.createdAt };
      }
    }
    return { ...i, disposition, movement };
  });
  if (changes.length) await StockAuditItem.bulkWrite(changes.map((i) => ({ updateOne: { filter: { _id: i._id }, update: { $set: { disposition: i.disposition, movement: i.movement } } } })), { session });
  return changes;
};

export const startAudit = async (req, res) => {
  try {
    const { auditType, category, auditDate, productIds, remarks } = req.body;
    if (!['Full', 'Category', 'Selected'].includes(auditType)) throw fail('Select an audit type');
    if (auditType === 'Category' && !String(category || '').trim()) throw fail('Select a category');
    if (auditType === 'Selected' && (!Array.isArray(productIds) || !productIds.length || productIds.some((id) => !validId(id)))) throw fail('Select valid products');
    const date = new Date(auditDate);
    if (!auditDate || Number.isNaN(date.getTime())) throw fail('Select a valid audit date');
    const result = await transaction(async (session) => {
      const filter = { status: 'In Stock' };
      if (auditType === 'Full') filter.category = { $nin: bulk };
      if (auditType === 'Category') filter.category = category;
      if (auditType === 'Selected') filter._id = { $in: [...new Set(productIds)] };
      const products = await Product.find(filter).session(session).lean();
      if (auditType === 'Selected' && products.length !== new Set(productIds).size) throw fail('Selected products must be in stock');
      if (!products.length) throw fail('No in-stock products in this audit scope');
      const productIdsInScope = products.map((p) => p._id);
      const salesDrafts = await Voucher.find({ status: 'Draft', 'items.product': { $in: productIdsInScope } }).select('voucherNumber items.product').session(session).lean();
      const factoryDrafts = await FactoryVoucher.find({ status: 'Draft', 'items.product': { $in: productIdsInScope } }).select('factoryVoucherNumber items.product').session(session).lean();
      const reservations = new Map();
      for (const [drafts, field] of [[salesDrafts, 'voucherNumber'], [factoryDrafts, 'factoryVoucherNumber']]) {
        for (const draft of drafts) for (const item of draft.items) {
          const key = String(item.product);
          reservations.set(key, [...(reservations.get(key) || []), draft[field]]);
        }
      }
      const year = date.getUTCFullYear();
      const counter = await Counter.findOneAndUpdate({ _id: `stock-audit-${year}` }, { $inc: { sequence: 1 } }, { upsert: true, new: true, session });
      const existing = await StockAudit.exists({ auditNumber: { $regex: `^AUD-${year}-` } }).session(session);
      if (!existing) {
        counter.sequence = 1;
        await counter.save({ session });
      }
      const [audit] = await StockAudit.create([{ auditNumber: `AUD-${year}-${String(counter.sequence).padStart(3, '0')}`, auditDate: date, auditType,
        category: auditType === 'Category' ? category : '', createdBy: req.user.id, conductorName: req.user.name || '', remarks: String(remarks || '') }], { session });
      await StockAuditItem.insertMany(products.map((p) => ({ audit: audit._id, ...snapshot(p), expected: true, draftReservations: reservations.get(String(p._id)) || [] })), { session });
      return audit;
    });
    res.status(201).json({ audit: result });
  } catch (error) { respondError(res, error); }
};

export const listAudits = async (req, res) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = 50;
    const [audits, total, lastCompleted] = await Promise.all([
      StockAudit.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      StockAudit.countDocuments(),
      StockAudit.findOne({ status: 'Finalized' }).sort({ completedAt: -1 }).select('_id').lean(),
    ]);
    const ids = audits.map((a) => a._id);
    const counts = await StockAuditItem.aggregate([{ $match: { audit: { $in: ids } } }, { $group: { _id: '$audit',
      expected: { $sum: { $cond: ['$expected', 1, 0] } }, verified: { $sum: { $cond: [{ $and: ['$expected', { $ne: [{ $ifNull: ['$scannedAt', null] }, null] }] }, 1, 0] } },
      missing: { $sum: { $cond: [{ $eq: ['$disposition', 'Missing'] }, 1, 0] } } } }]);
    const map = new Map(counts.map((c) => [String(c._id), c]));
    const stock = await Product.countDocuments({ status: 'In Stock', category: { $nin: bulk } });
    res.json({ audits: audits.map((a) => ({ ...a, counts: map.get(String(a._id)) || {} })), availableStock: stock, total, page, lastCompletedId: lastCompleted?._id });
  } catch (error) { respondError(res, error); }
};

export const getAudit = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail('Invalid audit ID');
    const audit = await StockAudit.findById(req.params.id).lean();
    if (!audit) throw fail('Audit not found', 404);
    const [items, events] = await Promise.all([
      StockAuditItem.find({ audit: audit._id }).sort({ productCode: 1 }).lean(),
      StockAuditEvent.find({ audit: audit._id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ audit, items, events, summary: summarize(items, events, audit.status) });
  } catch (error) { respondError(res, error); }
};

export const scanAudit = async (req, res) => {
  try {
    const code = String(req.body.code || '').trim();
    if (!code || code.length > 150) throw fail('Enter a valid tag or inventory ID');
    const result = await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session);
      const matches = await Product.find({ $or: [
        { productCode: code.toUpperCase() }, { factoryTagNumber: exactFactoryTag(code) },
        { productCode: numberedInventoryIds(code) }, { barcode: code.toUpperCase() },
      ] }).session(session).lean();
      const inStock = matches.filter((p) => p.status === 'In Stock');
      if (inStock.length > 1 && !req.body.productId) {
        const existing = await StockAuditItem.find({ audit: audit._id, product: { $in: inStock.map((p) => p._id) } }).session(session).lean();
        const scanned = new Set(existing.filter((i) => i.scannedAt).map((i) => String(i.product)));
        return { candidates: inStock.map((p) => ({ ...snapshot(p), verified: scanned.has(String(p._id)) })) };
      }
      let product = req.body.productId
        ? inStock.find((p) => String(p._id) === String(req.body.productId))
        : inStock[0];
      if (req.body.productId && !product) throw fail('Selected product is no longer in stock', 409);
      if (!product) {
        const reason = matches.length ? `Product is ${[...new Set(matches.map((p) => p.status))].join(', ')}` : 'Product not found';
        const prior = await StockAuditEvent.findOne({ audit: audit._id, code: code.toUpperCase(), reason }).session(session);
        if (prior) throw fail('This exception is already recorded', 409);
        await StockAuditEvent.create([{ audit: audit._id, code: code.toUpperCase(), reason, user: req.user.id }], { session });
        if (audit.status === 'Review') await StockAuditItem.updateMany({ audit: audit._id }, { $set: { disposition: '', movement: null } }, { session });
        audit.status = 'Draft'; await audit.save({ session });
        return { exception: reason };
      }
      const item = await StockAuditItem.findOne({ audit: audit._id, product: product._id }).session(session);
      if (item?.scannedAt) throw fail('This product has already been verified', 409);
      if (audit.status === 'Review') await StockAuditItem.updateMany({ audit: audit._id }, { $set: { disposition: '', movement: null } }, { session });
      if (item) {
        item.scannedAt = new Date(); item.scannedBy = req.user.id; item.disposition = 'Verified';
        await item.save({ session });
      } else {
        await StockAuditItem.create([{ audit: audit._id, ...snapshot(product), expected: false, scannedAt: new Date(), scannedBy: req.user.id, disposition: 'Unexpected' }], { session });
      }
      audit.status = 'Draft'; await audit.save({ session });
      return { verified: Boolean(item?.expected), unexpected: !item?.expected, productCode: product.productCode };
    });
    res.json(result);
  } catch (error) { respondError(res, error); }
};

export const reviewAudit = async (req, res) => {
  try {
    await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session);
      await reconcile(audit, session);
      audit.status = 'Review'; await audit.save({ session });
    });
    res.json({ message: 'Audit ready for review' });
  } catch (error) { respondError(res, error); }
};

export const undoAuditScan = async (req, res) => {
  try {
    if (!validId(req.params.itemId)) throw fail('Invalid item ID');
    await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session);
      const item = await StockAuditItem.findOne({ _id: req.params.itemId, audit: audit._id }).session(session);
      if (!item?.scannedAt) throw fail('Scan not found', 404);
      if (item.expected) {
        item.scannedAt = undefined; item.scannedBy = undefined; item.actualGross = null;
        item.disposition = ''; item.movement = null; item.resolution = ''; item.remarks = '';
        await item.save({ session });
      } else await item.deleteOne({ session });
      await StockAuditItem.updateMany({ audit: audit._id }, { $set: { disposition: '', movement: null } }, { session });
      audit.status = 'Draft'; await audit.save({ session });
    });
    res.json({ message: 'Scan removed' });
  } catch (error) { respondError(res, error); }
};

export const updateAuditItem = async (req, res) => {
  try {
    if (!validId(req.params.itemId)) throw fail('Invalid item ID');
    await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session);
      const item = await StockAuditItem.findOne({ _id: req.params.itemId, audit: audit._id }).session(session);
      if (!item) throw fail('Audit item not found', 404);
      for (const field of ['actualGross', 'tolerance', 'quantity']) {
        if (req.body[field] === undefined) continue;
        const value = req.body[field] === '' || req.body[field] === null ? null : Number(req.body[field]);
        if (value !== null && (!Number.isFinite(value) || value < 0)) throw fail('Weights and quantities must be nonnegative');
        if (field === 'tolerance' && value === null) throw fail('Tolerance is required');
        item[field] = value;
      }
      if (req.body.remarks !== undefined) item.remarks = String(req.body.remarks);
      if (req.body.resolution !== undefined) item.resolution = String(req.body.resolution).trim();
      await item.save({ session });
      if (audit.status === 'Review') await reconcile(audit, session);
    });
    res.json({ message: 'Audit item updated' });
  } catch (error) { respondError(res, error); }
};

export const updateAuditEvent = async (req, res) => {
  try {
    if (!validId(req.params.eventId)) throw fail('Invalid exception ID');
    await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session);
      const event = await StockAuditEvent.findOneAndUpdate({ _id: req.params.eventId, audit: audit._id }, { $set: { remarks: String(req.body.remarks || '').trim() } }, { session, new: true });
      if (!event) throw fail('Exception not found', 404);
    });
    res.json({ message: 'Exception updated' });
  } catch (error) { respondError(res, error); }
};

export const finalizeAudit = async (req, res) => {
  try {
    await transaction(async (session) => {
      const audit = await lockAudit(req.params.id, session, ['Review']);
      const items = await reconcile(audit, session);
      const events = await StockAuditEvent.find({ audit: audit._id }).session(session).lean();
      if (items.some((i) => ['Missing', 'Unexpected', 'Weight Mismatch'].includes(i.disposition) && !i.resolution && !i.remarks) || events.some((e) => !e.remarks))
        throw fail('Record a reason for each unresolved discrepancy before finalizing');
      audit.status = 'Finalized'; audit.completedAt = new Date(); await audit.save({ session });
    });
    res.json({ message: 'Audit finalized' });
  } catch (error) { respondError(res, error); }
};

export const deleteAudit = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail('Invalid audit ID');
    await transaction(async (session) => {
      const audit = await StockAudit.findOneAndUpdate(
        { _id: req.params.id }, { $inc: { revision: 1 } }, { new: true, session },
      );
      if (!audit) throw fail('Audit not found', 404);
      await StockAuditItem.deleteMany({ audit: audit._id }, { session });
      await StockAuditEvent.deleteMany({ audit: audit._id }, { session });
      await audit.deleteOne({ session });
    });
    res.json({ message: 'Stock audit deleted' });
  } catch (error) { respondError(res, error); }
};
