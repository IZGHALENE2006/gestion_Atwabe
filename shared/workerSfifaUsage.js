import { sfifaQuantityUnits } from './sfifaStock.js';
const units = value => sfifaQuantityUnits(value ?? 0) ?? 0;
export function workerSfifaUsage(work) {
  const uses = work?.tailoringUses || [];
  const used = uses.reduce((sum, row) => sum + units(row.meters), 0);
  const pending = uses.reduce((sum, row) => sum + units(row.meters) - units(row.settledMeters), 0);
  const remaining = units(work?.quantity) - units(work?.completedQuantity);
  return { stockExpectedMeters: Math.max(0, units(work?.quantity) - used) / 1000, usedMeters: used / 1000, pendingUsedMeters: pending / 1000, availableMeters: Math.max(0, remaining - pending) / 1000,
    stockReceivedMeters: ((work?.completions || []).filter(row => row.stockCredited !== false).reduce((sum, row) => sum + units(row.stockQuantity ?? row.quantity), 0) + (work?.sfifaUsageHistory || []).reduce((sum, row) => sum + Math.round((row.stockDelta || 0) * 1000), 0)) / 1000 };
}
export function workerSfifaStockPreview(work, completed) {
  return Math.max(0, units(completed) - Math.round(workerSfifaUsage(work).pendingUsedMeters * 1000)) / 1000;
}
