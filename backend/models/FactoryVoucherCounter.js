import mongoose from 'mongoose';

const factoryVoucherCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, default: 0 },
});

export default mongoose.model('FactoryVoucherCounter', factoryVoucherCounterSchema);
