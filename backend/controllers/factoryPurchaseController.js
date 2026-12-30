import mongoose from 'mongoose';
import Factory from '../models/Factory.js';
import Purchase from '../models/FactoryPurchaseVoucher.js';
import Counter from '../models/FactoryVoucherCounter.js';
import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import { exactFactoryTag, numberedInventoryIds } from '../utils/factoryTag.js';
import { fineWeightFromUnits, fineWeightUnits } from '../utils/fineWeight.js';
import { postVoucher } from '../utils/ledgerPosting.js';

const categoryValues = Product.schema.path('category').enumValues;
const round = (n, digits = 3) => Number(Number(n).toFixed(digits));
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const userId = (req) => mongoose.Types.ObjectId.isValid(req.user?.id) ? req.user.id : undefined;
const validId = (id) => mongoose.Types.ObjectId.isValid(id);

function normalizeItems(items, stoneLess, final = false) {
  if (!Array.isArray(items) || !items.length) throw fail('Add at least one product');
  return items.map((item, index) => {
    const tag = String(item.factoryTagNumber || '').trim();
    const gross = Number(item.grossWeight);
    const stone = Number(item.stoneWeight || 0);
    const tagWeight = Number(item.tagWeight || 0);
    const percentage = item.percentage === '' || item.percentage == null ? null : Number(item.percentage);
    const rate = Number(item.stoneRate ?? 1000);
    if (!tag || tag.length > 100 || !categoryValues.includes(item.category)) throw fail(`Enter a factory tag and valid category for row ${index + 1}`);
    if (![gross, stone, tagWeight, rate].every(Number.isFinite) || gross <= 0 || stone < 0 || tagWeight < 0 || stone + tagWeight > gross || rate < 0)
      throw fail(`Invalid weight or stone rate in row ${index + 1}`);
    if ((final && percentage == null) || (percentage != null && (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)))
      throw fail(`Enter a percentage from 0 to 100 in row ${index + 1}`);
    const net = stoneLess ? round(gross - stone - tagWeight) : round(gross);
    return {
      factoryTagNumber: tag, productCode: tag.toUpperCase(), category: item.category,
      grossWeight: round(gross), stoneWeight: round(stone), tagWeight: round(tagWeight),
      netWeight: net, percentage, fineWeight: percentage == null ? 0 : fineWeightFromUnits(fineWeightUnits(net, percentage)),
      stoneRate: rate, stoneAmount: stoneLess ? round(stone * rate, 2) : 0,
    };
  }).sort((a, b) => Number(a.stoneWeight > 0) - Number(b.stoneWeight > 0));
}

function totalsFor(items, stoneLess) {
  return {
    totalProducts: items.length,
    totalGrossWeight: round(items.reduce((s, i) => s + i.grossWeight, 0)),
    totalStoneWeight: stoneLess ? round(items.reduce((s, i) => s + i.stoneWeight, 0)) : 0,
    totalNetWeight: round(items.reduce((s, i) => s + i.netWeight, 0)),
    totalFineWeight: fineWeightFromUnits(items.reduce((s, i) => s + fineWeightUnits(i.netWeight, i.percentage || 0), 0)),
    totalStoneAmount: round(items.reduce((s, i) => s + i.stoneAmount, 0), 2),
  };
}

async function fields(body) {
  const settlementType = body.settlementType || 'Outright';
  const purchaseValue = Number(body.purchaseValue || 0);
  const makingCharges = Number(body.makingCharges || 0);
  if (!['Outright', 'Manufacturing'].includes(settlementType) || !Number.isFinite(purchaseValue) || purchaseValue < 0 ||
    !Number.isFinite(makingCharges) || makingCharges < 0)
    throw fail('Invalid purchase settlement');
  if (!validId(body.factoryId)) throw fail('Select a factory');
  const factory = await Factory.findById(body.factoryId);
  if (!factory) throw fail('Factory not found');
  const date = new Date(body.voucherDate);
  if (!body.voucherDate || Number.isNaN(date.getTime())) throw fail('Enter a valid voucher date');
  const stoneLess = body.stoneLess !== false;
  const items = normalizeItems(body.items, stoneLess);
  return { settlementType, purchaseValue, makingCharges, factory: factory._id, factorySnapshot: { name: factory.name, phone: factory.phone, address: factory.address },
    voucherDate: date, stoneLess, items, totals: totalsFor(items, stoneLess) };
}

function respond(res, error) {
  return res.status(error.status || 500).json({ message: error.status ? error.message : 'Unable to process purchase voucher' });
}

export const categories = (_req, res) => res.json({ categories: categoryValues });
export const createDraft = async (req, res) => {
  try {
    const data = await fields(req.body);
    const year = new Date().getFullYear();
    const counter = await Counter.findOneAndUpdate({ _id: `factory-purchase-${year}` }, { $inc: { sequence: 1 } }, { upsert: true, new: true });
    const voucher = await Purchase.create({ ...data, factoryVoucherNumber: `FPV-${year}-${String(counter.sequence).padStart(4, '0')}`, createdBy: userId(req) });
    res.status(201).json({ voucher });
  } catch (error) { respond(res, error); }
};

async function editable(id, req, session = null) {
  if (!validId(id)) throw fail('Invalid voucher ID');
  const voucher = await Purchase.findOne({ _id: id, status: 'Draft' }).session(session);
  if (!voucher) throw fail('Purchase draft not found or already finalized', 404);
  if (voucher.createdBy && String(voucher.createdBy) !== String(req.user?.id)) throw fail('You cannot edit this draft', 403);
  return voucher;
}

export const updateDraft = async (req, res) => {
  try {
    const voucher = await editable(req.params.id, req);
    Object.assign(voucher, await fields(req.body));
    await voucher.save();
    res.json({ voucher });
  } catch (error) { respond(res, error); }
};
export const deleteDraft = async (req, res) => {
  try {
    const voucher = await editable(req.params.id, req);
    const result = await Purchase.deleteOne({ _id: voucher._id, status: 'Draft' });
    if (!result.deletedCount) throw fail('Draft no longer available', 409);
    res.json({ message: 'Draft deleted' });
  } catch (error) { respond(res, error); }
};
export const get = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail('Invalid voucher ID');
    const voucher = await Purchase.findById(req.params.id).lean();
    if (!voucher) throw fail('Purchase voucher not found', 404);
    res.json({ voucher });
  } catch (error) { respond(res, error); }
};
export const list = async (req, res) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = 10;
    const filter = {};
    if (['Draft', 'Finalized'].includes(req.query.status)) filter.status = req.query.status;
    const search = String(req.query.search || '').trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { factoryVoucherNumber: { $regex: escaped, $options: 'i' } },
        { 'factorySnapshot.name': { $regex: escaped, $options: 'i' } },
      ];
    }
    const [vouchers, total] = await Promise.all([
      Purchase.find(filter).sort({ voucherDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Purchase.countDocuments(filter),
    ]);
    res.json({ vouchers, total, page, pages: Math.ceil(total / limit) });
  } catch (error) { respond(res, error); }
};

export const stats = async (_req, res) => {
  try {
    const [totalVouchers, draftVouchers, finalizedVouchers, purchased, recentVouchers] = await Promise.all([
      Purchase.countDocuments(),
      Purchase.countDocuments({ status: 'Draft' }),
      Purchase.countDocuments({ status: 'Finalized' }),
      Purchase.aggregate([
        { $match: { status: 'Finalized' } },
        { $group: { _id: null, products: { $sum: '$totals.totalProducts' },
          gross: { $sum: '$totals.totalGrossWeight' }, net: { $sum: '$totals.totalNetWeight' } } },
      ]),
      Purchase.find().sort({ createdAt: -1 }).limit(5).lean(),
    ]);
    res.json({ totalVouchers, draftVouchers, finalizedVouchers,
      totalProductsPurchased: purchased[0]?.products || 0,
      totalGrossWeightPurchased: purchased[0]?.gross || 0,
      totalNetWeightPurchased: purchased[0]?.net || 0, recentVouchers });
  } catch (error) { respond(res, error); }
};

async function allocateCode(tag, session) {
  const base = tag.toUpperCase();
  const matches = await Product.find({ $or: [
    { productCode: base }, { factoryTagNumber: exactFactoryTag(base) }, { productCode: numberedInventoryIds(base) },
  ] }).select('productCode').session(session).lean();
  if (!matches.length) return base;
  const used = new Set(matches.map((p) => p.productCode));
  for (let n = 1; n <= 99999; n += 1) {
    const code = `${base}-${String(n).padStart(3, '0')}`;
    if (!used.has(code)) return code;
  }
  throw fail('No available inventory ID for this tag', 409);
}

export const finalize = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let result;
    // A concurrent purchase can claim the same ID. Retry the whole transaction.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await session.withTransaction(async () => {
          const voucher = await editable(req.params.id, req, session);
          const items = normalizeItems(voucher.items, voucher.stoneLess, true);
          for (const item of items) {
            const code = await allocateCode(item.factoryTagNumber, session);
            const [product] = await Product.create([{
              productCode: code, factoryTagNumber: item.factoryTagNumber, category: item.category,
              weight: { gross: item.grossWeight, stone: item.stoneWeight, tag: item.tagWeight, net: item.netWeight },
              status: 'In Stock', reason: 'In Stock', createdBy: userId(req),
            }], { session });
            item.product = product._id;
            item.productCode = code;
            await Transaction.create([{
              product: product._id, productCode: code, category: item.category, statusType: 'In Stock',
              newStatus: 'In Stock', reason: 'In Stock', factoryPurchaseVoucher: voucher._id,
              factoryVoucherNumber: voucher.factoryVoucherNumber, user: userId(req),
              weight: product.weight.toObject ? product.weight.toObject() : product.weight,
            }], { session });
          }
          voucher.items = items;
          voucher.totals = totalsFor(items, voucher.stoneLess);
          voucher.status = 'Finalized';
          voucher.finalizedAt = new Date();
          result = await voucher.save({ session });
          await postVoucher('Purchase', result, userId(req), session);
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.productCode || attempt === 4) throw error;
      }
    }
    res.json({ message: 'Purchase finalized; products added to In Stock', voucher: result });
  } catch (error) {
    if (/replica set|mongos|transaction numbers are only allowed|does not support transactions/i.test(error.message))
      return res.status(503).json({ message: 'Purchase finalization requires MongoDB transaction support' });
    respond(res, error);
  } finally { await session.endSession(); }
};
