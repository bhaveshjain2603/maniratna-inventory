import mongoose from 'mongoose';

const voucherNumberReservationSchema = new mongoose.Schema({
  voucherNumber: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });

export default mongoose.model('VoucherNumberReservation', voucherNumberReservationSchema);
