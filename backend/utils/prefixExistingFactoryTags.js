import Product from '../models/Product.js';

export async function prefixExistingFactoryTags() {
  const migrations = Product.db.collection('inventory_migrations');
  const name = 'existing-factory-tags-prefix-g-v1';
  await migrations.updateOne(
    { _id: name },
    { $setOnInsert: { cutoff: new Date(), completed: false } },
    { upsert: true },
  );
  const migration = await migrations.findOne({ _id: name });
  if (migration.completed) return;

  // Keep the original cutoff across restarts and exclude newly created products.
  await Product.collection.updateMany(
    {
      factoryTagPrefixGApplied: { $ne: true },
      $or: [{ createdAt: { $lte: migration.cutoff } }, { createdAt: { $exists: false } }],
      productCode: { $type: 'string', $ne: '' },
    },
    [{
      $set: {
        factoryTagNumber: {
          $concat: ['G', { $cond: [
            { $gt: [{ $strLenCP: { $ifNull: ['$factoryTagNumber', ''] } }, 0] },
            '$factoryTagNumber', '$productCode',
          ] }],
        },
        factoryTagPrefixGApplied: true,
      },
    }],
  );
  await migrations.updateOne({ _id: name }, { $set: { completed: true, completedAt: new Date() } });
}
