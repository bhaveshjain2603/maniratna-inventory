import Product from '../models/Product.js';

// Older drafts may predate the factory-tag snapshot.
export async function fillDraftFactoryTags(voucher) {
  if (voucher.status !== 'Draft') return voucher;
  const missing = voucher.items.filter((item) => !item.factoryTagNumber && item.product);
  if (!missing.length) return voucher;
  const products = await Product.find({ _id: { $in: missing.map((item) => item.product) } })
    .select('factoryTagNumber productCode').lean();
  const tags = new Map(products.map((product) => [String(product._id), product.factoryTagNumber || product.productCode]));
  voucher.items = voucher.items.map((item) => ({
    ...item,
    factoryTagNumber: item.factoryTagNumber || tags.get(String(item.product)) || item.productCode,
  }));
  return voucher;
}
