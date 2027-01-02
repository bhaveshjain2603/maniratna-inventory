import { LedgerAccount, LedgerEntry, LedgerPeriod } from '../models/Ledger.js';
import Factory from '../models/Factory.js';

export function financialYear(date) {
  // Voucher dates are interpreted in India Standard Time.
  const shifted = new Date(new Date(date).getTime() + 330 * 60000);
  const year = shifted.getUTCFullYear() - (shifted.getUTCMonth() < 3 ? 1 : 0);
  return String(year);
}
export const units = (value, scale) => {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isSafeInteger(Math.round(n * scale))) throw new Error('Invalid ledger amount');
  return Math.round(n * scale);
};
export async function assertOpen(date, session) {
  if (await LedgerPeriod.exists({ year: financialYear(date), closed: true }).session(session))
    throw Object.assign(new Error('This financial year is closed'), { status: 409 });
}
export async function postEntry(data, session) {
  await assertOpen(data.date, session);
  const account = await LedgerAccount.findOneAndUpdate(
    { partyType: data.partyType, party: data.party },
    { $set: { name: data.name }, $setOnInsert: { partyType: data.partyType, party: data.party } },
    { upsert: true, new: true, session },
  );
  const { partyType, party, name, ...entry } = data;
  const result = await LedgerEntry.findOneAndUpdate(
    { sourceKey: entry.sourceKey },
    { $setOnInsert: { ...entry, account: account._id, year: financialYear(entry.date) } },
    { upsert: true, new: true, session, setDefaultsOnInsert: true },
  );
  return result;
}
export async function postVoucher(kind, voucher, user, session) {
  if (!['Purchase', 'Return'].includes(kind)) throw new Error('Unsupported factory voucher type');
  const purchase = kind === 'Purchase';
  const totals = voucher.totals || {};
  const goldSign = kind === 'Return' ? 1 : -1;
  const moneySign = kind === 'Return' ? 1 : -1;
  const party = voucher.factory;
  let name = customer ? voucher.customerSnapshot?.name : voucher.factorySnapshot?.name;
  if (!name && party) {
    const record = await Factory.findById(party).session(session).lean();
    name = record?.name;
  }
  if (!party || !name) throw new Error('Voucher has no valid ledger party');
  return postEntry({
    partyType: 'Factory',
    party: voucher.factory,
    name,
    date: voucher.voucherDate, type: kind + ' voucher',
    sourceKey: `${kind}:${voucher._id}`, sourceId: voucher._id, sourceType: kind,
    gold: goldSign * units(totals.totalFineWeight || 0, 1000),
    stone: moneySign * units(totals.totalStoneAmount || 0, 100),
    cash: 0,
    weights: { gross: totals.totalGrossWeight, stone: totals.totalStoneWeight, net: totals.totalNetWeight, fine: totals.totalFineWeight },
    createdBy: user,
  }, session);
}
