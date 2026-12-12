import { tailoringMoneyCents } from './tailoring.js';

export function fourFilleItemCostCents(item, unitCost = 0) {
  const cents = tailoringMoneyCents(unitCost);
  // During an edit the explicit checkbox can differ from the saved snapshot.
  const selected = typeof item?.fourFille === 'boolean' ? item.fourFille : item?.pricing?.fourFille === true;
  return cents === null ? null : selected ? cents : 0;
}

export function fourFilleCostsTotal(items, unitCost = 0) {
  if (!Array.isArray(items)) return null;
  const values = items.map(item => fourFilleItemCostCents(item, unitCost));
  if (values.some(value => value === null)) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Number.isSafeInteger(total) && total <= 99999999999 ? total / 100 : null;
}

export function expensesWithFourFille(base, items, unitCost = 0) {
  const original = tailoringMoneyCents(base), extra = tailoringMoneyCents(fourFilleCostsTotal(items, unitCost));
  if (original === null || extra === null || original + extra > 99999999999) return null;
  return (original + extra) / 100;
}
