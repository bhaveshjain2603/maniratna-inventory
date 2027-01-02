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

export const weightBreakdownByItemType = (items = [], stoneLess = true) => {
  const result = { plain: { gross: 0, stone: 0, tag: 0, net: 0 }, stone: { gross: 0, stone: 0, tag: 0, net: 0 } };
  for (const item of items) {
    const group = Number(item.stoneWeight || 0) > 0 ? result.stone : result.plain;
    const gross = Math.round(Number(item.grossWeight || 0) * 1000);
    const stone = stoneLess ? Math.round(Number(item.stoneWeight || 0) * 1000) : 0;
    const tag = stoneLess ? Math.round(Number(item.tagWeight || 0) * 1000) : 0;
    const net = item.netWeight == null || item.netWeight === "" ? gross - stone - tag : Math.round(Number(item.netWeight) * 1000);
    group.gross += gross;
    group.stone += stone;
    group.tag += tag;
    group.net += net;
  }
  for (const group of Object.values(result)) for (const key of Object.keys(group)) group[key] /= 1000;
  return result;
};

export const weightBreakdownCards = (items, stoneLess = true) => {
  const breakdown = weightBreakdownByItemType(items, stoneLess);
  return [["plain", "Plain Items"], ["stone", "Stone Items"]].flatMap(([key, label]) =>
    [["Gross", "gross"], ...(stoneLess ? [["Stone", "stone"], ["Tag", "tag"]] : []), ["Net", "net"]]
      .map(([name, field]) => [`Total ${name} Weight (${label})`, breakdown[key][field]]),
  );
};
export const fineWeightByItemType = (items = []) => {
  const units = items.reduce((sum, item) => {
    const fineUnits = item.percentage == null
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
