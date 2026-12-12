import { fourFilleItemCostCents } from './tailoringFourFilleCosts.js';
import { tailoringMoneyCents, tailoringOrderItems } from './tailoring.js';

export function tailoringDeliveredLineIds(order) {
  if (order?.deliveryBatches?.length) return new Set(order.deliveryBatches.flatMap(batch => [...batch.lineIds]));
  return new Set(order?.deliveredAt ? tailoringOrderItems(order).map(item => item.lineId) : []);
}

// Allocate integer cents once, in stable item order, so partial deliveries retain
// their share of whole-order discounts and costs without rounding drift.
function allocate(total, weights) {
  if (total === null) return weights.map(() => null);
  let values = weights.map(value => Math.max(0, value || 0));
  if (!values.some(Boolean)) values = values.map(() => 1);
  const sum = values.reduce((a, b) => a + BigInt(b), 0n);
  let cumulative = 0n, previous = 0n;
  return values.map(value => {
    cumulative += BigInt(value);
    const next = BigInt(total) * cumulative / sum, result = Number(next - previous);
    previous = next; return result;
  });
}
export function tailoringPieceAmounts(order) {
  const items = tailoringOrderItems(order), prices = items.map(item => tailoringMoneyCents(item.price));
  const revenues = allocate(tailoringMoneyCents(order.totalPrice), prices);
  const costs = items.map(item => tailoringMoneyCents(item.costs?.totalAmount));
  const expense = tailoringMoneyCents(order.expenseAmount);
  const extras = items.map(item => fourFilleItemCostCents(item, order.adjustments?.fourFilleUnitCost ?? 0));
  const extraTotal = extras.reduce((sum, value) => sum + value, 0);
  const baseExpense = expense === null || extras.some(value => value === null) || expense < extraTotal ? null : expense - extraTotal;
  const allocated = allocate(baseExpense, costs.every(value => value !== null) && costs.reduce((a, b) => a + b, 0) === baseExpense ? costs : prices);
  const expenses = allocated.map((value, index) => value === null ? null : value + extras[index]);
  return items.map((item, i) => ({ lineId: item.lineId, revenueAmount: revenues[i] === null ? null : revenues[i] / 100, expenseAmount: expenses[i] === null ? null : expenses[i] / 100 }));
}
export function tailoringSelectionFinancials(order, lineIds) {
  const selected = new Set(lineIds), rows = tailoringPieceAmounts(order).filter(row => selected.has(row.lineId));
  const total = key => rows.some(row => row[key] === null) ? null : rows.reduce((sum, row) => sum + tailoringMoneyCents(row[key]), 0) / 100;
  return { revenueAmount: total('revenueAmount'), expenseAmount: total('expenseAmount'), garmentCount: rows.length };
}

// A cancelled order retains consumed materials of delivered pieces. Restore
// only the undelivered items, including when several items used the same roll.
export function tailoringConsumedStockRows(order, rows, kind) {
  if (order.deliveredAt && !order.deliveryBatches?.length) return rows;
  const delivered = tailoringDeliveredLineIds(order);
  if (kind === 'sfifa') return rows.filter(row => delivered.has(row.lineId));
  const needed = new Map();
  for (const item of tailoringOrderItems(order)) {
    if (!delivered.has(item.lineId) || item.fabricSource !== 'shop') continue;
    const key = [item.fabricId, item.colorId, item.fabricPieceId].join(':');
    needed.set(key, (needed.get(key) || 0) + Math.round((item.fabricMeters || 0) * 1000));
  }
  return rows.flatMap(row => {
    const key = [row.fabricId, row.colorId, row.pieceId].join(':'), meters = Math.min(needed.get(key) || 0, Math.round(row.meters * 1000));
    needed.set(key, (needed.get(key) || 0) - meters);
    return meters ? [{ ...(row.toObject?.() || row), meters: meters / 1000 }] : [];
  });
}
