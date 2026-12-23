import { fineWeightFromUnits, fineWeightUnits } from './fineWeight';

export const sortVoucherItemsPlainFirst = (items = []) =>
  [...items].sort(
    (left, right) =>
      Number(Number(left.stoneWeight || 0) > 0) -
      Number(Number(right.stoneWeight || 0) > 0),
  );

export const grossWeightByItemType = (items = []) => {
  const units = items.reduce(
    (sum, item) => {
      const grossUnits = Math.round(Number(item.grossWeight || 0) * 1000);
      if (Number(item.stoneWeight || 0) > 0) sum.stone += grossUnits;
      else sum.plain += grossUnits;
      return sum;
    },
    { plain: 0, stone: 0 },
  );

  return {
    plain: units.plain / 1000,
    stone: units.stone / 1000,
  };
};
export const fineWeightByItemType = (items = [], { roundedItems = false } = {}) => {
  const units = items.reduce((sum, item) => {
    const fineUnits = roundedItems || item.percentage == null
      ? Math.round(Number(item.fineWeight || 0) * 1000) * 10000
      : fineWeightUnits(item.netWeight ?? item.grossWeight ?? 0, item.percentage);
    if (Number(item.stoneWeight || 0) > 0) sum.stone += fineUnits;
    else sum.plain += fineUnits;
    return sum;
  }, { plain: 0, stone: 0 });
  return {
    plain: fineWeightFromUnits(units.plain),
    stone: fineWeightFromUnits(units.stone),
  };
};
