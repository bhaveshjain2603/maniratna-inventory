import mongoose from 'mongoose';

const auditSchema = new mongoose.Schema({
  auditNumber: { type: String, required: true, unique: true },
  auditDate: { type: Date, required: true },
  auditType: { type: String, enum: ['Full', 'Category', 'Selected'], required: true },
  category: String,
  status: { type: String, enum: ['Draft', 'Review', 'Finalized'], default: 'Draft', index: true },
  startedAt: { type: Date, default: Date.now },
  completedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  conductorName: String,
  remarks: { type: String, default: '' },
  revision: { type: Number, default: 0 },
}, { timestamps: true });

const auditItemSchema = new mongoose.Schema({
  audit: { type: mongoose.Schema.Types.ObjectId, ref: 'StockAudit', required: true, index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productCode: String, factoryTagNumber: String, category: String,
  gross: Number, stone: Number, tag: Number, net: Number,
  draftReservations: { type: [String], default: [] },
  expected: { type: Boolean, default: true },
  scannedAt: Date,
  scannedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actualGross: { type: Number, min: 0, default: null },
  quantity: { type: Number, min: 0, default: null },
  tolerance: { type: Number, min: 0, default: 0.002 },
  remarks: { type: String, default: '' },
  resolution: { type: String, default: '' },
  disposition: { type: String, default: '' },
  movement: { type: mongoose.Schema.Types.Mixed, default: null },
}, { timestamps: true });
auditItemSchema.index({ audit: 1, product: 1 }, { unique: true });

const eventSchema = new mongoose.Schema({
  audit: { type: mongoose.Schema.Types.ObjectId, ref: 'StockAudit', required: true, index: true },
  code: String, reason: String, remarks: { type: String, default: '' },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

export const StockAudit = mongoose.model('StockAudit', auditSchema);
export const StockAuditItem = mongoose.model('StockAuditItem', auditItemSchema);
export const StockAuditEvent = mongoose.model('StockAuditEvent', eventSchema);
