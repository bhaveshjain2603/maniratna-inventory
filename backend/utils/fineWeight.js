// Fine-weight inputs are based on net weight to 0.001 g and purity to 0.01%.
export const fineWeightUnits = (netWeight, percentage) =>
  Math.round(Number(netWeight) * 1000) * Math.round(Number(percentage) * 100);

export const fineWeightFromUnits = (units) =>
  Math.floor(Number(units) / 10000 + 0.5) / 1000;

export const totalFineWeightFromItems = (items = []) =>
  fineWeightFromUnits(
    items.reduce(
      (total, item) =>
        total + fineWeightUnits(item.netWeight, item.percentage),
      0,
    ),
  );
