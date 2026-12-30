import mongoose from 'mongoose';
import Factory from '../models/Factory.js';
import FactoryVoucher from '../models/FactoryVoucher.js';
import FactoryVoucherCounter from '../models/FactoryVoucherCounter.js';
import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import Voucher from '../models/Voucher.js';
import { fineWeightFromUnits, fineWeightUnits } from '../utils/fineWeight.js';
import { checkDraftProducts } from '../utils/voucherDraftProducts.js';
import { fillVoucherFactoryTags } from '../utils/voucherFactoryTags.js';
import { postVoucher } from '../utils/ledgerPosting.js';
import { exactFactoryTag, numberedInventoryIds } from '../utils/factoryTag.js';

const round = (value) => Number(Number(value || 0).toFixed(3));
const currentUserId = (req) => mongoose.Types.ObjectId.isValid(req.user?.id) ? req.user.id : undefined;
const nextFactoryVoucherNumber = async () => {
  const year = new Date().getFullYear();
  const counter = await FactoryVoucherCounter.findOneAndUpdate(
    { _id: `factory-voucher-${year}` },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return `FCH-${year}-${String(counter.sequence).padStart(4, '0')}`;
};

export const getFactories = async (_req, res) => {
  try {
    const factories = await Factory.find().sort({ name: 1 }).limit(200);
    res.json({ factories });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load factories', error: error.message });
  }
};

export const createFactory = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Factory name is required' });
    const factory = await Factory.create({
      name,
      phone: String(req.body.phone || '').trim(),
      address: String(req.body.address || '').trim(),
    });
    res.status(201).json({ factory });
  } catch (error) {
    res.status(500).json({ message: 'Unable to save factory', error: error.message });
  }
};

export const lookupFactoryProduct = async (req, res) => {
  try {
    const productCode = String(req.params.code || '').trim().toUpperCase();
    const matches = await Product.find({ $or: [{ productCode }, { productCode: numberedInventoryIds(req.params.code.trim()) }, { factoryTagNumber: exactFactoryTag(req.params.code.trim()) }] }).sort({ createdAt: 1 });
    if (matches.length > 1) {
      const products = [];
      for (const match of matches) {
        let unavailableReason = match.status !== 'In Stock' ? `Product is ${match.status}` : '';
        if (['Earrings (Without Tag)', 'Gents Ring (Without Tag)', 'Ladies Ring (Without Tag)', 'Baby Rings (Without Tag)'].includes(match.category)) unavailableReason = 'Bulk inventory product';
        if (!unavailableReason) {
          try {
            await checkDraftProducts([match._id], { type: 'factory', draftId: mongoose.Types.ObjectId.isValid(req.query.draftId) ? req.query.draftId : null });
          } catch (error) { unavailableReason = error.message; }
        }
        products.push({ id: match._id, productCode: match.productCode, factoryTagNumber: match.factoryTagNumber || match.productCode, category: match.category, status: match.status,
          grossWeight: Number(match.weight?.gross || 0), stoneWeight: Number(match.weight?.stone || 0), netWeight: Number(match.weight?.net || 0),
          eligible: !unavailableReason, unavailableReason });
      }
      return res.json({ products });
    }
    const product = matches[0];
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.status !== 'In Stock') {
      return res.status(409).json({ message: `${product.productCode} is ${product.status}` });
    }
    if (['Earrings (Without Tag)', 'Gents Ring (Without Tag)', 'Ladies Ring (Without Tag)', 'Baby Rings (Without Tag)'].includes(product.category)) {
      return res.status(400).json({ message: 'Bulk inventory products cannot be added to an individual factory voucher' });
    }
    const excludeFactoryVoucher = mongoose.Types.ObjectId.isValid(req.query.draftId)
      ? { _id: { $ne: req.query.draftId } }
      : {};
    const [factoryDraft, salesDraft] = await Promise.all([
      FactoryVoucher.findOne({ status: 'Draft', 'items.product': product._id, ...excludeFactoryVoucher }),
      Voucher.findOne({ status: 'Draft', 'items.product': product._id }),
    ]);
    if (factoryDraft || salesDraft) {
      return res.status(409).json({ message: 'Product is already included in another draft voucher' });
    }
    res.json({ product: {
      id: product._id,
      productCode: product.productCode,
      factoryTagNumber: product.factoryTagNumber || product.productCode,
      category: product.category,
      grossWeight: Number(product.weight?.gross),
      stoneWeight: Number(product.weight?.stone || 0),
      netWeight: Number(product.weight?.net),
      status: product.status,
    } });
  } catch (error) {
    res.status(500).json({ message: 'Unable to look up product', error: error.message });
  }
};

const prepareItems = async (items = [], session, excludeDraftId = null, stoneLess = true, requirePercentages = false) => {
  if (!Array.isArray(items) || (requirePercentages && !items.length)) throw new Error('Add at least one product');
  const ids = items.map((item) => String(item.productId || ''));
  if (ids.some((id) => !mongoose.Types.ObjectId.isValid(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Invalid or duplicate product in factory voucher');
  }
  const products = await Product.find({ _id: { $in: ids } }).session(session);
  if (products.length !== ids.length) throw new Error('One or more products no longer exist');
  await checkDraftProducts(ids, { type: 'factory', draftId: excludeDraftId, session });
  const byId = new Map(products.map((product) => [String(product._id), product]));
  const savedItems = items.map((input) => {
    const { productId } = input;
    const product = byId.get(String(productId));
    if (!product || product.status !== 'In Stock') throw new Error(`${product?.productCode || 'Product'} is no longer available`);
    const gross = Number(product.weight?.gross);
    const stone = Number(product.weight?.stone || 0);
    const net = Number(product.weight?.net);
    const percentage = input.percentage == null || input.percentage === '' ? null : Number(input.percentage);
    const stoneRate = stoneLess ? (input.stoneRate == null || input.stoneRate === '' ? 1000 : Number(input.stoneRate)) : null;
    if (![gross, stone, net].every(Number.isFinite) || gross <= 0 || stone < 0 || net < 0) {
      throw new Error(`Invalid weight details for ${product.productCode}`);
    }
    if (requirePercentages && (percentage == null || !Number.isFinite(percentage) || percentage < 0 || percentage > 100)) throw new Error(`Enter a percentage from 0 to 100 for ${product.productCode}`);
    if (percentage != null && (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)) throw new Error(`Invalid percentage for ${product.productCode}`);
    if (stoneLess && (!Number.isFinite(stoneRate) || stoneRate < 0)) throw new Error(`Invalid stone rate for ${product.productCode}`);
    const effectiveNet = stoneLess ? net : gross;
    const fineWeight = percentage == null ? 0 : fineWeightFromUnits(fineWeightUnits(round(effectiveNet), percentage));
    return {
      product: product._id,
      productCode: product.productCode,
      factoryTagNumber: product.factoryTagNumber || product.productCode,
      category: product.category,
      grossWeight: round(gross),
      stoneWeight: round(stone),
      netWeight: round(effectiveNet),
      percentage,
      fineWeight,
      stoneRate,
      stoneAmount: stoneLess ? round(stone * stoneRate, 2) : null,
    };
  }).sort((a, b) => Number(a.stoneWeight > 0) - Number(b.stoneWeight > 0));
  const totals = savedItems.reduce((sum, item) => ({
    totalProducts: sum.totalProducts + 1,
    totalGrossWeight: round(sum.totalGrossWeight + item.grossWeight),
    totalStoneWeight: round(sum.totalStoneWeight + (stoneLess ? item.stoneWeight : 0)),
    totalNetWeight: round(sum.totalNetWeight + item.netWeight),
    totalFineWeight: sum.totalFineWeight + fineWeightUnits(item.netWeight, item.percentage ?? 0),
    totalStoneAmount: round(sum.totalStoneAmount + (item.stoneAmount || 0), 2),
  }), { totalProducts: 0, totalGrossWeight: 0, totalStoneWeight: 0, totalNetWeight: 0, totalFineWeight: 0, totalStoneAmount: 0 });
  totals.totalFineWeight = fineWeightFromUnits(totals.totalFineWeight);
  return { savedItems, totals, byId };
};

const resolveFactory = async (factoryId, session) => {
  if (!factoryId || !mongoose.Types.ObjectId.isValid(factoryId)) throw new Error('Select a factory');
  const factory = await Factory.findById(factoryId).session(session);
  if (!factory) throw new Error('Factory not found');
  return factory;
};

export const createFactoryVoucherDraft = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const factory = await resolveFactory(req.body.factoryId, session);
    const stoneLess = req.body.stoneLess !== false;
    const { savedItems, totals } = await prepareItems(req.body.items, session, null, stoneLess);
    const factoryVoucherNumber = await nextFactoryVoucherNumber();
    const [voucher] = await FactoryVoucher.create([{
      factoryVoucherNumber,
      voucherDate: req.body.voucherDate ? new Date(req.body.voucherDate) : new Date(),
      factory: factory._id,
      factorySnapshot: { name: factory.name, phone: factory.phone, address: factory.address },
      stoneLess,
      items: savedItems,
      totals,
      status: 'Draft',
      createdBy: currentUserId(req),
    }], { session });
    await session.commitTransaction();
    res.status(201).json({ voucher });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to save factory voucher draft' });
  } finally {
    if (session.inTransaction()) await session.abortTransaction();
    await session.endSession();
  }
};

export const updateFactoryVoucherDraft = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const draft = await FactoryVoucher.findOne({ _id: req.params.id, status: 'Draft' }).session(session);
    if (!draft) return res.status(404).json({ message: 'Factory voucher draft not found' });
    if (draft.createdBy && String(draft.createdBy) !== String(req.user.id)) return res.status(403).json({ message: 'You cannot edit this draft' });
    const factory = await resolveFactory(req.body.factoryId, session);
    const stoneLess = req.body.stoneLess !== false;
    const { savedItems, totals } = await prepareItems(req.body.items, session, draft._id, stoneLess);
    draft.factory = factory._id;
    draft.factorySnapshot = { name: factory.name, phone: factory.phone, address: factory.address };
    draft.voucherDate = req.body.voucherDate ? new Date(req.body.voucherDate) : draft.voucherDate;
    draft.stoneLess = stoneLess;
    draft.items = savedItems;
    draft.totals = totals;
    await draft.save({ session });
    await session.commitTransaction();
    res.json({ voucher: draft });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to update factory voucher draft' });
  } finally {
    if (session.inTransaction()) await session.abortTransaction();
    await session.endSession();
  }
};

export const deleteFactoryVoucherDraft = async (req, res) => {
  try {
    const draft = await FactoryVoucher.findOne({ _id: req.params.id, status: 'Draft' });
    if (!draft) return res.status(404).json({ message: 'Factory voucher draft not found' });
    if (draft.createdBy && String(draft.createdBy) !== String(req.user.id)) return res.status(403).json({ message: 'You cannot delete this draft' });
    await draft.deleteOne();
    res.json({ message: 'Factory voucher draft deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Unable to delete factory voucher draft', error: error.message });
  }
};

export const finalizeFactoryVoucher = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let finalized;
    await session.withTransaction(async () => {
      const draft = await FactoryVoucher.findOne({ _id: req.params.id, status: 'Draft' }).session(session);
      if (!draft) throw new Error('Factory voucher draft not found or already finalized');
      if (draft.createdBy && String(draft.createdBy) !== String(req.user.id)) throw new Error('You cannot finalize this draft');
      const stoneLess = draft.stoneLess !== false;
      const { savedItems, totals, byId } = await prepareItems(draft.items.map((item) => ({ productId: item.product, percentage: item.percentage, stoneRate: item.stoneRate })), session, draft._id, stoneLess, true);
      draft.items = savedItems;
      draft.totals = totals;
      draft.status = 'Finalized';
      draft.finalizedAt = new Date();
      finalized = await draft.save({ session });
      await postVoucher('Return', finalized, currentUserId(req), session);
      for (const item of savedItems) {
        const inventoryProduct = byId.get(String(item.product));
        const updated = await Product.updateOne(
          { _id: item.product, status: 'In Stock' },
          { $set: { status: 'Returned', reason: 'Returned to Factory', lastModifiedBy: currentUserId(req) } },
          { session },
        );
        if (updated.modifiedCount !== 1) throw new Error(`${item.productCode} is no longer available`);
        await Transaction.create([{
          product: item.product,
          productCode: item.productCode,
          category: item.category,
          statusType: 'Returned',
          previousStatus: 'In Stock',
          newStatus: 'Returned',
          reason: 'Returned to Factory',
          factoryVoucher: finalized._id,
          factoryVoucherNumber: finalized.factoryVoucherNumber,
          weight: {
            gross: inventoryProduct.weight.gross,
            stone: inventoryProduct.weight.stone || 0,
            tag: inventoryProduct.weight.tag || 0,
            net: inventoryProduct.weight.net,
          },
          user: currentUserId(req),
          metadata: { factoryVoucherId: finalized._id },
        }], { session });
      }
    });
    res.json({ message: 'Factory voucher finalized; products marked returned', voucher: finalized });
  } catch (error) {
    const unsupported = /replica set|mongos|transaction numbers are only allowed|does not support transactions/i.test(error.message);
    res.status(unsupported ? 503 : 409).json({
      message: unsupported ? 'Factory voucher finalization requires MongoDB transaction support' : error.message,
    });
  } finally {
    await session.endSession();
  }
};

const withCurrentFineTotal = (voucher) => {
  const units = (voucher.items || []).reduce((sum, item) => sum + (item.percentage == null
    ? Math.round(Number(item.fineWeight || 0) * 1000) * 10000
    : fineWeightUnits(item.netWeight ?? item.grossWeight ?? 0, item.percentage)), 0);
  return { ...voucher, totals: { ...voucher.totals, totalFineWeight: fineWeightFromUnits(units) } };
};

export const getFactoryVouchers = async (req, res) => {
  try {
    const { search = '', status, factoryId, startDate, endDate } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const filter = {};
    if (status) filter.status = status;
    if (factoryId && mongoose.Types.ObjectId.isValid(factoryId)) filter.factory = factoryId;
    if (startDate || endDate) {
      filter.voucherDate = {};
      if (startDate) filter.voucherDate.$gte = new Date(startDate);
      if (endDate) { const date = new Date(endDate); date.setHours(23, 59, 59, 999); filter.voucherDate.$lte = date; }
    }
    if (search.trim()) {
      const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { factoryVoucherNumber: { $regex: safeSearch, $options: 'i' } },
        { 'factorySnapshot.name': { $regex: safeSearch, $options: 'i' } },
        { 'items.productCode': { $regex: safeSearch, $options: 'i' } },
      ];
    }
    const [vouchers, total] = await Promise.all([
      FactoryVoucher.find(filter).sort({ voucherDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      FactoryVoucher.countDocuments(filter),
    ]);
    res.json({ vouchers: await fillVoucherFactoryTags(vouchers.map(withCurrentFineTotal)), total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load factory vouchers', error: error.message });
  }
};

export const getFactoryVoucher = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid factory voucher ID' });
    const voucher = await FactoryVoucher.findById(req.params.id).lean();
    if (!voucher) return res.status(404).json({ message: 'Factory voucher not found' });
    const [voucherWithTags] = await fillVoucherFactoryTags([withCurrentFineTotal(voucher)]);
    res.json({ voucher: voucherWithTags });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load factory voucher', error: error.message });
  }
};

export const getFactoryStats = async (_req, res) => {
  try {
    const [totalVouchers, draftVouchers, finalizedVouchers, returned] = await Promise.all([
      FactoryVoucher.countDocuments(),
      FactoryVoucher.countDocuments({ status: 'Draft' }),
      FactoryVoucher.countDocuments({ status: 'Finalized' }),
      FactoryVoucher.aggregate([
        { $match: { status: 'Finalized' } },
        { $group: { _id: null, totalProducts: { $sum: '$totals.totalProducts' }, totalGrossWeight: { $sum: '$totals.totalGrossWeight' }, totalNetWeight: { $sum: '$totals.totalNetWeight' } } },
      ]),
    ]);
    const recentVouchers = await FactoryVoucher.find().sort({ createdAt: -1 }).limit(5);
    res.json({
      totalVouchers,
      draftVouchers,
      finalizedVouchers,
      totalProductsReturned: returned[0]?.totalProducts || 0,
      totalGrossWeightReturned: returned[0]?.totalGrossWeight || 0,
      totalNetWeightReturned: returned[0]?.totalNetWeight || 0,
      recentVouchers,
    });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load factory dashboard', error: error.message });
  }
};
