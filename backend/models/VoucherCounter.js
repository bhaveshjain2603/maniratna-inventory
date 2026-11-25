import mongoose from 'mongoose';

const voucherCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, default: 0 },
});

export default mongoose.model('VoucherCounter', voucherCounterSchema);
