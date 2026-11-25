import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productCode: { type: String, required: true },
  category: String,
  grossWeight: { type: Number, required: true },
  stoneWeight: { type: Number, default: null },
  netWeight: { type: Number, required: true },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  fineWeight: { type: Number, required: true },
  stoneRate: { type: Number, default: null },
  stoneAmount: { type: Number, default: null },
}, { _id: false });

const voucherSchema = new mongoose.Schema({
  voucherNumber: { type: String, required: true, unique: true, index: true },
  voucherDate: { type: Date, required: true, default: Date.now },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  customerSnapshot: { name: String, phone: String, address: String },
  stoneLess: { type: Boolean, required: true, immutable: true },
  items: { type: [itemSchema], required: true },
  totals: {
    totalProducts: Number,
    totalGrossWeight: Number,
    totalStoneWeight: Number,
    totalNetWeight: Number,
    totalFineWeight: Number,
    totalStoneAmount: Number,
  },
  status: { type: String, enum: ['Finalized', 'Cancelled'], default: 'Finalized', index: true },
  cancelledAt: Date,
  cancellationReason: String,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

voucherSchema.index({ voucherDate: -1 });
voucherSchema.index({ 'customerSnapshot.name': 1 });

export default mongoose.model('Voucher', voucherSchema);
