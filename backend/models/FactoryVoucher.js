import mongoose from 'mongoose';

const factoryVoucherItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productCode: { type: String, required: true },
  factoryTagNumber: String,
  category: String,
  grossWeight: { type: Number, required: true },
  stoneWeight: { type: Number, default: null },
  netWeight: { type: Number, default: null },
  percentage: { type: Number, min: 0, max: 100, default: null },
  fineWeight: { type: Number, default: 0 },
  stoneRate: { type: Number, default: null },
  stoneAmount: { type: Number, default: null },
}, { _id: false });

const factoryVoucherSchema = new mongoose.Schema({
  factoryVoucherNumber: { type: String, required: true, unique: true, index: true },
  voucherDate: { type: Date, required: true, default: Date.now },
  factory: { type: mongoose.Schema.Types.ObjectId, ref: 'Factory' },
  factorySnapshot: { name: String, phone: String, address: String },
  stoneLess: { type: Boolean, default: true },
  items: { type: [factoryVoucherItemSchema], default: [] },
  totals: {
    totalProducts: Number,
    totalGrossWeight: Number,
    totalStoneWeight: Number,
    totalNetWeight: Number,
    totalFineWeight: Number,
    totalStoneAmount: Number,
  },
  status: { type: String, enum: ['Draft', 'Finalized'], default: 'Draft', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  finalizedAt: Date,
}, { timestamps: true });

factoryVoucherSchema.index({ voucherDate: -1 });
factoryVoucherSchema.index({ 'factorySnapshot.name': 1 });

export default mongoose.model('FactoryVoucher', factoryVoucherSchema);
