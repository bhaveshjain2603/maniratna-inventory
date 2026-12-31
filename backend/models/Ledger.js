import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema({
  partyType: { type: String, enum: ['Customer', 'Factory'], required: true },
  party: { type: mongoose.Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
}, { timestamps: true });
accountSchema.index({ partyType: 1, party: 1 }, { unique: true });

const entrySchema = new mongoose.Schema({
  account: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerAccount', required: true, index: true },
  date: { type: Date, required: true, index: true },
  year: { type: String, required: true, index: true },
  type: { type: String, required: true },
  sourceKey: { type: String, unique: true, required: true },
  sourceId: mongoose.Schema.Types.ObjectId,
  sourceType: String,
  // Positive balances are receivable by Maniratna. Units are milligrams and paise.
  gold: { type: Number, default: 0 },
  stone: { type: Number, default: 0 },
  cash: { type: Number, default: 0 },
  percentage: Number,
  fineWeightOverride: Boolean,
  salesGroups: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  weights: { type: mongoose.Schema.Types.Mixed },
  settlementType: String,
  reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerEntry' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
entrySchema.index({ account: 1, date: 1, _id: 1 });
const periodSchema = new mongoose.Schema({
  year: { type: String, unique: true, required: true },
  closed: { type: Boolean, default: false },
  closedAt: Date,
  closedBy: mongoose.Schema.Types.ObjectId,
}, { timestamps: true });

export const LedgerAccount = mongoose.model('LedgerAccount', accountSchema);
export const LedgerEntry = mongoose.model('LedgerEntry', entrySchema);
export const LedgerPeriod = mongoose.model('LedgerPeriod', periodSchema);
