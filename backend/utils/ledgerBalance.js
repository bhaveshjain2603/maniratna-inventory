const roundWeight = (value) => Number(Number(value || 0).toFixed(3));
const roundMoney = (value) => Number(Number(value || 0).toFixed(2));

export const calculateLedgerBalance = (entries = []) => entries.reduce((balance, entry) => ({
  fineWeight: roundWeight(balance.fineWeight + Number(entry.openingFineWeight || 0) + Number(entry.receivedFineWeight || 0) - Number(entry.issuedFineWeight || 0)),
  stoneAmount: roundMoney(balance.stoneAmount + Number(entry.openingStoneAmount || 0) + Number(entry.receivedStoneAmount || 0) - Number(entry.issuedStoneAmount || 0)),
}), { fineWeight: 0, stoneAmount: 0 });
