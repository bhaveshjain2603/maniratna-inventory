import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  productCode: { type: String, required: true },
  factoryTagNumber: { type: String, required: true },
  category: { type: String, required: true },
  grossWeight: { type: Number, required: true },
  stoneWeight: { type: Number, default: 0 },
  tagWeight: { type: Number, default: 0 },
  netWeight: { type: Number, required: true },
  percentage: { type: Number, default: null },
  fineWeight: { type: Number, default: 0 },
  stoneRate: { type: Number, default: 1000 },
  stoneAmount: { type: Number, default: 0 },
}, { _id: false });

const schema = new mongoose.Schema({
  factoryVoucherNumber: { type: String, required: true, unique: true },
  voucherDate: { type: Date, required: true },
  factory: { type: mongoose.Schema.Types.ObjectId, ref: 'Factory', required: true },
  factorySnapshot: { name: String, phone: String, address: String },
  stoneLess: { type: Boolean, default: true },
  settlementType: { type: String, enum: ['Outright', 'Manufacturing'], default: 'Outright' },
  purchaseValue: { type: Number, min: 0, default: 0 },
  makingCharges: { type: Number, min: 0, default: 0 },
  items: [itemSchema],
  totals: mongoose.Schema.Types.Mixed,
  status: { type: String, enum: ['Draft', 'Finalized'], default: 'Draft' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  finalizedAt: Date,
}, { timestamps: true, optimisticConcurrency: true });

export default mongoose.model('FactoryPurchaseVoucher', schema);
