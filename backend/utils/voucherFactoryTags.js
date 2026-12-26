import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';

// Enrich responses without changing historical voucher snapshots or product references.
export async function fillVoucherFactoryTags(vouchers) {
  const ids = [...new Set(vouchers.flatMap((voucher) =>
    (voucher.items || []).filter((item) => item.product).map((item) => String(item.product))
  ))];
  if (!ids.length) return vouchers;
  const products = await Product.find({ _id: { $in: ids } }).select('factoryTagNumber productCode').lean();
  const tags = new Map(products.filter((product) => product.factoryTagNumber)
    .map((product) => [String(product._id), product.factoryTagNumber]));
  const missingIds = ids.filter((id) => !tags.has(id));
  if (missingIds.length) {
    const edits = await Transaction.find({ product: { $in: missingIds },
      'metadata.oldData.productCode': { $type: 'string' } })
      .sort({ createdAt: 1, _id: 1 }).select('product metadata.oldData').lean();
    for (const edit of edits) {
      const id = String(edit.product);
      if (!tags.has(id)) tags.set(id, edit.metadata.oldData.factoryTagNumber || edit.metadata.oldData.productCode);
    }
  }
  const codes = new Map(products.map((product) => [String(product._id), product.productCode]));
  return vouchers.map((voucher) => ({ ...voucher, items: (voucher.items || []).map((item) => ({
    ...item,
    factoryTagNumber: tags.get(String(item.product)) || item.factoryTagNumber || codes.get(String(item.product)) || item.productCode,
  })) }));
}
