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
