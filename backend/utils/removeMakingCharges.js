import mongoose from 'mongoose';

// Remove the retired fields from stored records, including fields absent from schemas.
export async function removeMakingCharges() {
  const fields = [
    ['ledgerentries', 'making'],
    ['factorypurchasevouchers', 'makingCharges'],
  ];
  const results = [];
  for (const [collection, field] of fields) {
    const result = await mongoose.connection.collection(collection).updateMany(
      { [field]: { $exists: true } },
      { $unset: { [field]: '' } },
    );
    results.push({ collection, removed: result.modifiedCount });
  }
  return results;
}
