import { createHash } from 'node:crypto';
import { sfifaQuantityUnits, SFIFA_STOCK_LIMIT, SFIFA_STOCK_GROUP_LIMIT, SFIFA_METER_TYPES, sfifaVariantIdentity, sfifaVariantMatches } from '../../shared/sfifaStock.js';
import { workerSfifaCreditsStock } from '../../shared/workerSfifa.js';
import { workerSfifaUsage } from '../../shared/workerSfifaUsage.js';
const same = (a, b) => String(a) === String(b), units = value => Math.round((value || 0) * 1000);
const fail = (message, status = 409) => Object.assign(new Error(message), { status });
const receiptId = key => {
  const hex = createHash('sha256').update(key).digest('hex').slice(0, 32).split(''); hex[12] = '4'; hex[16] = '8';
  const text = hex.join(''); return [text.slice(0,8),text.slice(8,12),text.slice(12,16),text.slice(16,20),text.slice(20)].join('-');
};
export function workerSfifaBefore(stock, rows) {
  return rows.filter(row => row.workId).map(row => {
    const work = stock.production?.find(work => same(work._id, row.workId));
    const use = work?.tailoringUses?.find(use => same(use.orderId, row.orderId) && use.lineId === row.lineId);
    return { workId: row.workId, orderId: row.orderId, lineId: row.lineId, meters: use?.meters || 0, settledMeters: use?.settledMeters || 0 };
  });
}
function adjustStock(stock, work, delta, context, row) {
  if (!delta) return;
  let variant = stock.variants?.find(variant => work.sfifa.variantId ? same(variant._id, work.sfifa.variantId) : sfifaVariantMatches(stock, variant, work.sfifa));
  if (!variant && delta > 0) {
    stock.variants ||= [];
    stock.variants.push({ ...(work.sfifa.variantId ? { _id: work.sfifa.variantId } : {}), width: work.sfifa.width, family: work.sfifa.family, code: work.sfifa.code, quantity: 0, styleMeters: { single: 0, double: 0, gradient: 0 } });
    variant = stock.variants.at(-1); work.sfifa.variantId = variant._id;
  }
  if (!variant) throw fail('sfifaWorkerUnavailable');
  const after = units(variant.quantity) + delta, total = units(stock.quantity) + delta;
  if (after < 0 || total < 0) throw fail('insufficientSfifaStock');
  if (delta < 0 && after < SFIFA_METER_TYPES.reduce((sum, key) => sum + units(variant.styleMeters?.[key]), 0)) throw fail('insufficientSfifaStock');
  if (after > SFIFA_STOCK_LIMIT * 1000 || total > SFIFA_STOCK_GROUP_LIMIT * 1000) throw fail('sfifaStockReturnLimit');
  variant.quantity = after / 1000; stock.quantity = total / 1000;
  if (delta > 0) stock.receipts.push({ requestId: receiptId(context.operationId + ':' + work._id + ':' + row.lineId + ':' + context.reverse),
    quantity: delta / 1000, variantId: variant._id, ...sfifaVariantIdentity(stock, variant), source: 'tailoringReturn', tailoringOrderId: row.orderId,
    createdBy: context.actorId, date: context.date, workerId: work.workerId });
}
export function changeWorkerSfifaUse(stock, row, reverse, context) {
  const work = stock.production?.find(work => same(work._id, row.workId) && same(work.workerId, row.workerId));
  if (!work || work.deletedAt || work.relocatedAt || !workerSfifaCreditsStock(work)) throw fail('sfifaWorkerUnavailable');
  work.tailoringUses ||= []; work.sfifaUsageHistory ||= [];
  let use = work.tailoringUses.find(use => same(use.orderId, row.orderId) && use.lineId === row.lineId);
  const before = units(use?.meters), settled = units(use?.settledMeters), delta = row.delta * (reverse ? -1 : 1), after = before - delta;
  if (after < 0) throw fail('sfifaWorkerUnavailable');
  const available = units(workerSfifaUsage(work).availableMeters);
  let nextSettled = settled, stockDelta = 0;
  if (delta < 0) {
    const added = -delta;
    if (!reverse && added > available) throw fail('insufficientWorkerSfifa');
    const snapshot = context.workerBefore?.find(use => same(use.workId, row.workId) && same(use.orderId, row.orderId) && use.lineId === row.lineId);
    const restoredSettled = reverse ? Math.max(0, units(snapshot?.settledMeters) - settled, added - available) : 0;
    nextSettled += restoredSettled; stockDelta = -restoredSettled;
  } else if (delta > 0) {
    const releaseSettled = Math.max(0, delta - (before - settled));
    nextSettled -= releaseSettled; stockDelta = releaseSettled;
  }
  const actorId = context.actorId || stock.createdBy, date = context.date || new Date();
  adjustStock(stock, work, stockDelta, { ...context, actorId, date, reverse }, row);
  if (!use) { work.tailoringUses.push({ orderId: row.orderId, lineId: row.lineId, clientName: row.clientName || '', meters: 0, settledMeters: 0, date }); use = work.tailoringUses.at(-1); }
  use.meters = after / 1000; use.settledMeters = nextSettled / 1000;
  work.sfifaUsageHistory.push({ operationId: context.operationId || 'preflight', kind: reverse ? 'rollback' : delta < 0 ? 'reserve' : 'return', orderId: row.orderId, lineId: row.lineId, clientName: row.clientName || use.clientName,
    before: before / 1000, after: after / 1000, stockDelta: stockDelta / 1000, date, actorId, actorName: context.actorName || '' });
  work.__v = (work.__v || 0) + 1; work.updatedAt = date;
}
export function settleWorkerSfifaUses(work, quantity) {
  let remaining = sfifaQuantityUnits(quantity), used = 0;
  for (const use of work.tailoringUses || []) {
    const amount = Math.min(remaining, units(use.meters) - units(use.settledMeters));
    use.settledMeters = (units(use.settledMeters) + amount) / 1000; remaining -= amount; used += amount;
    if (!remaining) break;
  }
  return { stockQuantity: remaining / 1000, tailoringQuantity: used / 1000 };
}
export const requireUnusedSfifaWork = work => { if (work.tailoringUses?.some(use => use.meters > 0)) throw fail('sfifaWorkUsedInOrder'); };
