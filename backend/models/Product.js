import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    productCode: {
      type: String,
      required: [true, 'Please provide product code'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    factoryTagNumber: { type: String, trim: true, default: '' },
    category: {
      type: String,
      required: [true, 'Please provide a category'],
      enum: [
        'Earrings',
        'Earrings (Without Tag)',
        'Gents Ring',
        'Gents Ring (Without Tag)',
        'Ladies Ring',
        'Ladies Ring (Without Tag)',
        'Baby Rings',
        'Baby Rings (Without Tag)',
        'Couple Ring',
        'God Ring',
        'Bracelets',
        'Chain',
        'Baby Bangle',
        'Pendant',
        'Other'
      ],
    },
    weight: {
      gross: {
        type: Number,
        required: [true, 'Please provide gross weight'],
        min: 0,
      },
      stone: {
        type: Number,
        default: 0,
        min: 0,
      },
      tag: {
        type: Number,
        default: 0,
        min: 0,
      },
      net: {
        type: Number,
        required: true,
      },
    },
    status: {
      type: String,
      enum: ['In Stock', 'Sold', 'Returned'],
      default: 'In Stock',
    },
    reason: {
      type: String,
      enum: ['In Stock', 'Customer Sale', 'Returned to Factory'],
      default: 'In Stock',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    lastModifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    soldVoucher: { type: mongoose.Schema.Types.ObjectId, ref: 'Voucher', default: null },
    draftRevision: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Auto-calculate net weight before saving
productSchema.pre('save', function(next) {
  this.weight.net = this.weight.gross - this.weight.stone - this.weight.tag;
  next();
});

// Index for faster searches
productSchema.index({ productCode: 1 });
productSchema.index({ factoryTagNumber: 1 });
productSchema.index({ factoryTagNumber: 1 }, { name: 'factory_tag_case_insensitive', collation: { locale: 'en', strength: 2 } });
productSchema.index({ category: 1 });
productSchema.index({ status: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ status: 1, category: 1, 'weight.gross': 1 });

export default mongoose.model('Product', productSchema);
