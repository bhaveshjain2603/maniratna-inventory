import mongoose from 'mongoose';

export async function removePurchaseSettlementFields() {
  await mongoose.connection.collection('factorypurchasevouchers').updateMany(
    { $or: [{ settlementType: { $exists: true } }, { purchaseValue: { $exists: true } }] },
    { $unset: { settlementType: '', purchaseValue: '' } },
  );
  await mongoose.connection.collection('ledgerentries').updateMany(
    { sourceType: 'Purchase', settlementType: { $exists: true } },
    { $unset: { settlementType: '' } },
  );
}
