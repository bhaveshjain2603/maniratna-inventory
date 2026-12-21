import mongoose from 'mongoose';

const ledgerEntrySchema = new mongoose.Schema({
  ledgerType: { type: String, enum: ['SALES', 'PURCHASE'], required: true },
  partyType: { type: String, enum: ['CUSTOMER', 'FACTORY'], required: true },
  partyId: { type: mongoose.Schema.Types.ObjectId, required: true },
  partyNameSnapshot: { type: String, default: '' },
  entryType: { type: String, enum: ['OPENING_BALANCE', 'RECEIVED', 'ISSUED', 'REVERSAL', 'ADJUSTMENT'], required: true },
  status: { type: String, enum: ['Draft', 'Posted'], default: 'Posted', index: true },
  transactionDate: { type: Date, required: true },
  periodKey: { type: String, default: '' },
  referenceType: { type: String, default: '' },
  referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  referenceNumber: { type: String, trim: true, default: '' },
  receivedFineWeight: { type: Number, default: 0 },
  issuedFineWeight: { type: Number, default: 0 },
  receivedStoneAmount: { type: Number, default: 0 },
  issuedStoneAmount: { type: Number, default: 0 },
  openingFineWeight: { type: Number, default: 0 },
  openingStoneAmount: { type: Number, default: 0 },
  particulars: { type: String, trim: true, default: '' },
  remarks: { type: String, trim: true, default: '' },
  source: { type: String, default: 'MANUAL' },
  idempotencyKey: { type: String, sparse: true, unique: true },
  reversedEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerEntry', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  confirmedAt: Date,
}, { timestamps: true });

ledgerEntrySchema.index({ ledgerType: 1, partyType: 1, partyId: 1, transactionDate: 1, createdAt: 1, _id: 1 });
ledgerEntrySchema.index({ referenceType: 1, referenceId: 1, entryType: 1 }, { unique: true, partialFilterExpression: { referenceId: { $type: 'objectId' } } });
ledgerEntrySchema.index({ ledgerType: 1, partyId: 1, periodKey: 1, entryType: 1 }, { unique: true, partialFilterExpression: { entryType: 'OPENING_BALANCE', status: 'Posted' } });

export default mongoose.model('LedgerEntry', ledgerEntrySchema);
