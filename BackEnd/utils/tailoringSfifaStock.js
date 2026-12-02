import TailoringWorker from '../models/TailoringWorker.js';
import { readyWorkerSfifaStock } from './workerSfifaPendingStock.js';
import { changeWorkerSfifaUse, workerSfifaBefore } from './workerSfifaUsage.js';
import { workerSfifaCreditsStock } from '../../shared/workerSfifa.js';
import { ensureSfifaStyleBalances, changeSfifaTypeBalance } from './sfifaStyleBalances.js';
import SfifaStock from '../models/SfifaStock.js';
import TailoringOrder from '../models/TailoringOrder.js';
import { SFIFA_STOCK_LIMIT, SFIFA_STOCK_GROUP_LIMIT, sfifaQuantityUnits, sfifaStockStyles, sfifaVariantIdentity } from '../../shared/sfifaStock.js';
import { tailoringSfifaStyle } from '../../shared/tailoringSfifa.js';

const fail = (message, status = 409) => Object.assign(new Error(message), { status });
const same = (a, b) => String(a) === String(b);
const plain = value => value.toObject ? value.toObject() : value;
const units = value => Math.round(value * 1000);
export const hasTailoringSfifa = order => Boolean(order.sfifaStock || order.items?.some(item => item.sfifa?.stock || item.sfifa?.worker));
export const shouldReturnTailoringStock = order => Boolean(order.cancelledAt && !order.deliveredAt && !order.deliveryBatches?.length);
export function tailoringStockSnapshot(order, beforeRows, rows) {
  return { version: 1, rows: order.cancelledAt && !order.deliveryBatches?.length ? beforeRows : rows, ...(shouldReturnTailoringStock(order) ? { returnedAt: order.cancelledAt } : {}) };
}
export async function resolveTailoringSfifaRows(order, session) {
  const rows = [], stocks = new Map(), readyStocks = new Set();
  for (const [index, item] of (order.items || []).entries()) {
    const input = item.sfifa?.stock || item.sfifa?.worker;
    if (!input) continue;
    const key = String(input.stockId);
    if (!stocks.has(key)) {
      let query = SfifaStock.findOne({ _id: input.stockId, idAdmin: order.idAdmin });
      if (session) query = query.session(session);
      stocks.set(key, await query);
    }
    let stock = stocks.get(key);
    if (item.sfifa.worker) {
      if (stock && !readyStocks.has(key)) { stock = await readyWorkerSfifaStock(stock, { session }); stocks.set(key, stock); readyStocks.add(key); }
      const work = stock?.production?.find(work => same(work._id, input.workId) && same(work.workerId, input.workerId));
      if (!work || work.deletedAt || work.relocatedAt || !workerSfifaCreditsStock(work) || String(work.idAdmin) !== String(order.idAdmin)) throw fail('sfifaWorkerUnavailable');
      if (item.sfifa.width !== work.sfifa.width) throw Object.assign(fail('invalidOrder', 400), { fields: { ['items.' + index + '.sfifa.width']: 'sfifaWidthMismatch' } });
      let workerQuery = TailoringWorker.findOne({ _id: work.workerId, idAdmin: order.idAdmin });
      if (session) workerQuery = workerQuery.session(session);
      const worker = await workerQuery;
      if (!worker || worker.deletedAt) throw fail('sfifaWorkerUnavailable');
      input.workerName = worker.name;
      input.family = work.sfifa.family; input.code = work.sfifa.code;
      rows.push({ source: 'worker', workerName: worker.name, lineId: item.lineId, orderId: order._id, clientName: order.clientName, stockId: stock._id, variantId: work.sfifa.variantId || stock._id,
        workId: work._id, workerId: work.workerId, meters: input.meters, width: work.sfifa.width, family: work.sfifa.family, code: work.sfifa.code });
      continue;
    }
    const variant = stock?.variants?.find(row => same(row._id, input.variantId));
    if (!stock || (!variant && !same(stock._id, input.variantId))) throw fail('sfifaStockUnavailable');
    const identity = sfifaVariantIdentity(stock, variant);
    const fields = {}, styles = sfifaStockStyles(stock, variant?.code, { includeExhausted: true, variantId: variant?._id });
    if (identity.width !== item.sfifa.width) fields['items.' + index + '.sfifa.width'] = 'sfifaWidthMismatch';
    if (styles.length ? !styles.includes(input.meterType) : input.meterType !== undefined) fields['items.' + index + '.sfifa.stock.meterType'] = 'chooseSfifaMeterType';
    if (input.meterType && tailoringSfifaStyle(input.meterType) !== item.sfifa.style) fields['items.' + index + '.sfifa.stock.meterType'] = 'chooseSfifaMeterType';
    if (sfifaQuantityUnits(input.meters) === null || input.meters <= 0) fields['items.' + index + '.sfifa.stock.meters'] = 'invalidSfifaMeters';
    if (Object.keys(fields).length) throw Object.assign(fail('invalidOrder', 400), { fields });
    input.family = identity.family; input.code = variant?.code;
    rows.push({ lineId: item.lineId, stockId: stock._id, variantId: variant?._id || stock._id, meters: input.meters, width: identity.width, family: identity.family, ...(variant ? { code: variant.code } : {}), ...(input.meterType ? { meterType: input.meterType } : {}) });
  }
  return { rows, stocks };
}
export function tailoringSfifaGroups(before, after) {
  const groups = new Map();
  for (const [rows, sign] of [[before || [], 1], [after || [], -1]]) for (const row of rows) {
    const id = String(row.stockId);
    if (!groups.has(id)) groups.set(id, new Map());
    const key = row.workId ? "worker:" + row.workId + ":" + row.orderId + ":" + row.lineId : String(row.variantId) + ":" + (row.meterType || "unclassified"), entry = groups.get(id).get(key) || { ...plain(row), delta: 0 };
    entry.delta += sign * units(row.meters); groups.get(id).set(key, entry);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([id, entries]) => ({ kind: 'sfifa', id, rows: [...entries.values()].filter(row => row.delta) })).filter(group => group.rows.length);
}
export function changeTailoringSfifa(stock, group, reverse = false, context = {}) {
  // Apply returns before deductions, including when reversing a mixed-source edit.
  const rows = [...group.rows].sort((a, b) => (b.delta - a.delta) * (reverse ? -1 : 1));
  for (const row of rows) {
    if (row.workId) { changeWorkerSfifaUse(stock, row, reverse, context); continue; }
    const unassigned = same(row.variantId, stock._id), target = unassigned ? stock : stock.variants?.find(entry => same(entry._id, row.variantId));
    if (!target) throw fail('sfifaStockUnavailable');
    const key = unassigned ? 'unassignedQuantity' : 'quantity', amount = row.delta * (reverse ? -1 : 1);
    const after = units(target[key] ?? (unassigned ? stock.quantity : 0)) + amount;
    if (after < 0) throw fail('insufficientSfifaStock');
    if (after > units(SFIFA_STOCK_LIMIT)) throw fail('sfifaStockReturnLimit');
    changeSfifaTypeBalance(stock, row.variantId, amount, row.meterType);
    target[key] = after / 1000;
    const total = units(stock.quantity) + amount;
    if (total < 0 || total > units(SFIFA_STOCK_GROUP_LIMIT)) throw fail('sfifaStockReturnLimit');
    stock.quantity = total / 1000;
  }
}
export async function applyStandaloneSfifaGroup(order, operation, group, reverse) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      let stock = await SfifaStock.findOne({ _id: group.id, idAdmin: order.idAdmin });
      if (!stock) { if (reverse) return; throw fail('sfifaStockUnavailable'); }
      if (group.rows.some(row => row.workId)) stock = await readyWorkerSfifaStock(stock, { operationId: operation.id });
      const marker = stock.tailoringStockOperations?.find(row => row.operationId === operation.id);
      if (reverse && (!marker || marker.returnedAt)) return;
      if (!reverse && marker) { if (marker.returnedAt) throw fail('conflict'); return; }
      await ensureSfifaStyleBalances(stock);
      const workerBefore = reverse ? marker.workerBefore : workerSfifaBefore(stock, group.rows);
      changeTailoringSfifa(stock, group, reverse, { operationId: operation.id, actorId: operation.actorId || order.createdBy, actorName: operation.actorName, date: operation.date || new Date(), workerBefore });
      if (reverse) marker.returnedAt = new Date();
      else { stock.tailoringStockOperations ||= []; stock.tailoringStockOperations.push({ operationId: operation.id, orderId: order._id, date: new Date(), ...(workerBefore.length ? { workerBefore } : {}) }); }
      if (!(stock.tailoringOrderIds || []).some(id => same(id, order._id))) { stock.tailoringOrderIds ||= []; stock.tailoringOrderIds.push(order._id); }
      await stock.save(); return;
    } catch (error) { if (error.name !== 'VersionError') throw error; }
  }
  throw fail('sfifaStockUnavailable', 503);
}
export async function protectTailoringSfifaDeletion(stock, removedIds) {
  if (stock.production?.some(work => work.tailoringUses?.some(use => use.meters > 0) && (!removedIds || removedIds.has(String(work.sfifa?.variantId || stock._id))))) throw fail('tailoringSfifaInUse');
  if (!stock.tailoringOrderIds?.length) return;
  const orders = await TailoringOrder.find({ idAdmin: stock.idAdmin, _id: { $in: stock.tailoringOrderIds } }).lean();
  if (orders.some(order => !order.cancelledAt && [...(order.sfifaStock?.returnedAt ? [] : order.sfifaStock?.rows || []), ...(order.stockOperation?.sfifaRows || []), ...(order.stockOperation?.beforeSfifaRows || [])].some(row => same(row.stockId, stock._id) && (!removedIds || removedIds.has(String(row.variantId)))))) throw fail('tailoringSfifaInUse');
}
