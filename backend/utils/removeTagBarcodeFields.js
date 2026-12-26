import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';

export const removeTagBarcodeFields = async () => {
  for (const model of [Product, Transaction]) {
    await model.collection.updateMany({ barcode: { $exists: true } }, { $unset: { barcode: '' } });
  }
  let indexes = [];
  try { indexes = await Product.collection.indexes(); }
  catch (error) { if (error.code !== 26) throw error; }
  for (const index of indexes) {
    if (Object.keys(index.key).length === 1 && index.key.barcode === 1) {
      await Product.collection.dropIndex(index.name);
    }
  }
};
