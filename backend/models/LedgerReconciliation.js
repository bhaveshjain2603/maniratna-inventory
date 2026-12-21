import mongoose from 'mongoose';

const reconciliationSchema = new mongoose.Schema({
  ledgerType: { type: String, enum: ['SALES', 'PURCHASE'], required: true },
  partyType: { type: String, enum: ['CUSTOMER', 'FACTORY'], required: true },
  partyId: { type: mongoose.Schema.Types.ObjectId, required: true },
  partyNameSnapshot: { type: String, default: '' },
  applicationFineWeight: { type: Number, required: true },
  applicationStoneAmount: { type: Number, required: true },
  comparedFineWeight: { type: Number, required: true },
  comparedStoneAmount: { type: Number, required: true },
  fineWeightDifference: { type: Number, required: true },
  stoneAmountDifference: { type: Number, required: true },
  status: { type: String, enum: ['MATCHED', 'DIFFERENCE FOUND'], required: true },
  remarks: { type: String, trim: true, default: '' },
  reconciledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reconciledAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });

reconciliationSchema.index({ ledgerType: 1, partyType: 1, partyId: 1, reconciledAt: -1 });

export default mongoose.model('LedgerReconciliation', reconciliationSchema);
