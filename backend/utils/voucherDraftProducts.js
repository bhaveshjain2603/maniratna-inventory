import Product from '../models/Product.js';
import Voucher from '../models/Voucher.js';
import FactoryVoucher from '../models/FactoryVoucher.js';

export const checkDraftProducts = async (ids, { type, draftId, session } = {}) => {
  if (!ids.length) return;
  // Writing the same product documents serializes competing draft saves in transactions.
  if (session) await Product.updateMany({ _id: { $in: ids } }, { $inc: { draftRevision: 1 } }, { session });
  const filter = { status: 'Draft', 'items.product': { $in: ids } };
  const salesFilter = { ...filter, ...(type === 'sales' && draftId ? { _id: { $ne: draftId } } : {}) };
  const factoryFilter = { ...filter, ...(type === 'factory' && draftId ? { _id: { $ne: draftId } } : {}) };
  const sales = await Voucher.findOne(salesFilter).session(session || null).select('voucherNumber');
  const factory = await FactoryVoucher.findOne(factoryFilter).session(session || null).select('factoryVoucherNumber');
  if (sales || factory) throw new Error(`Product already added to another draft voucher (${sales?.voucherNumber || factory?.factoryVoucherNumber})`);
};
