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
  issuedGrossWeight: { type: Number, min: 0, default: 0 },
  issuedStoneWeight: { type: Number, min: 0, default: 0 },
  issuedTagLessWeight: { type: Number, min: 0, default: 0 },
  issuedNetWeight: { type: Number, min: 0, default: 0 },
  issuedPercentage: { type: Number, min: 0, max: 100, default: 0 },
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

ledgerEntrySchema.pre('validate', function validateLedgerDirection() {
  if (this.ledgerType === 'SALES' && this.partyType !== 'CUSTOMER') {
    this.invalidate('partyType', 'Sales ledger entries must reference a customer');
  }
  if (this.ledgerType === 'PURCHASE' && this.partyType !== 'FACTORY') {
    this.invalidate('partyType', 'Purchase ledger entries must reference a factory');
  }
  const receivedValues = Number(this.receivedFineWeight || 0) !== 0 || Number(this.receivedStoneAmount || 0) !== 0;
  const issuedValues = Number(this.issuedFineWeight || 0) !== 0 || Number(this.issuedStoneAmount || 0) !== 0;
  if (this.entryType === 'RECEIVED' && issuedValues) this.invalidate('issuedFineWeight', 'Received entries cannot include issued amounts');
  if (this.entryType === 'ISSUED' && receivedValues) this.invalidate('receivedFineWeight', 'Issued entries cannot include received amounts');
  if (this.entryType === 'OPENING_BALANCE' && (receivedValues || issuedValues)) {
    this.invalidate('entryType', 'Opening balances must use opening balance fields');
  }
});

ledgerEntrySchema.index({ ledgerType: 1, partyType: 1, partyId: 1, transactionDate: 1, createdAt: 1, _id: 1 });
ledgerEntrySchema.index({ referenceType: 1, referenceId: 1, entryType: 1 }, { unique: true, partialFilterExpression: { referenceId: { $type: 'objectId' } } });
ledgerEntrySchema.index({ ledgerType: 1, partyId: 1, periodKey: 1, entryType: 1 }, { unique: true, partialFilterExpression: { entryType: 'OPENING_BALANCE', status: 'Posted' } });

export default mongoose.model('LedgerEntry', ledgerEntrySchema);
