import { fineWeightUnits, fineWeightFromUnits } from './fineWeight.js';

export function salesLedgerGroups(voucher) {
  const groups = new Map();
  for (const item of voucher.items || []) {
    const stone = voucher.stoneLess ? Number(item.stoneWeight || 0) : 0;
    const category = voucher.stoneLess ? (stone > 0 ? 'Stone' : 'Plain') : 'All items';
    const percentage = Number(item.percentage || 0);
    const key = category + ':' + percentage;
    const group = groups.get(key) || { category, percentage, gross: 0, stone: 0, net: 0, fineUnits: 0 };
    group.gross += Math.round(Number(item.grossWeight || 0) * 1000);
    group.stone += Math.round(stone * 1000);
    const net = Number(item.netWeight ?? (Number(item.grossWeight || 0) - stone));
    group.net += Math.round(net * 1000);
    group.fineUnits += fineWeightUnits(net, percentage);
    groups.set(key, group);
  }
  const result = [...groups.values()].sort((a, b) => Number(a.category === 'Stone') - Number(b.category === 'Stone'));
  const rows = result.map(({ fineUnits, ...g }) => ({ ...g, gross: g.gross / 1000, stone: g.stone / 1000,
    net: g.net / 1000, fine: fineWeightFromUnits(fineUnits) }));
  // Keep the sum equal to the voucher's rounded total.
  if (rows.length && voucher.totals?.totalFineWeight != null) {
    const prior = rows.slice(0, -1).reduce((sum, g) => sum + Math.round(g.fine * 1000), 0);
    rows[rows.length - 1].fine = (Math.round(voucher.totals.totalFineWeight * 1000) - prior) / 1000;
  }
  return rows;
}
