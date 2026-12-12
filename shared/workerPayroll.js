import { parseCompletionWage } from './workerCompletionPricing.js';
import { tailoringMoneyCents } from "./tailoring.js";
import { workQuantityUnits, workerWageCents } from "./workerWork.js";
import { workerHasPieceWages, workerMaterialRows, workerPieceWageCents, validateWorkerPieceCompletion } from './workerMaterials.js';

export const WORKER_PAYROLL_TIMEZONE = "Europe/Paris";
export const workerPayrollMonthValid = value => typeof value === "string" && /^(?:19|[2-9]\d)\d{2}-(?:0[1-9]|1[0-2])$/.test(value);
export function workerPayrollDay(value = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: WORKER_PAYROLL_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export const workerPayrollMonth = value => workerPayrollDay(value)?.slice(0, 7) || null;

export function workerCompletionEarning(work, quantity, date = new Date(), selection, rawOverride) {
  const completionWage = parseCompletionWage(rawOverride);
  if (workerHasPieceWages(work)) {
    const lineIds = new Set(validateWorkerPieceCompletion(work, quantity, selection));
    if (completionWage === undefined) {
      const cents = workerPieceWageCents(workerMaterialRows(work).filter(row => lineIds.has(row.lineId)));
      if (cents === null) throw new Error('invalidWage');
      return { earningAmount: cents / 100, earningMonth: workerPayrollMonth(date) };
    }
  }
  if (completionWage === undefined && work.unitWage === undefined) return {};
  const scale = work.category === 'sfifa' ? 1000 : 1, events = work.completions || [];
  // Round cumulatively within each agreed price. A changed price must not alter
  // past earnings or the rounding of subsequent work at the original price.
  const priorUnits = completionWage === undefined
    ? workQuantityUnits(work.completedQuantity, work.category) - events.filter(event => event.completionWage !== undefined).reduce((sum, event) => sum + workQuantityUnits(event.quantity, work.category), 0)
    : events.filter(event => event.completionWage === completionWage).reduce((sum, event) => sum + workQuantityUnits(event.quantity, work.category), 0);
  const before = priorUnits / scale, after = (priorUnits + workQuantityUnits(quantity, work.category)) / scale;
  const rate = work.aqad && completionWage !== undefined ? { rateQuantity: work.aqad.rateQuantity, rateAmount: completionWage } : work.aqad;
  const wage = completionWage ?? work.unitWage;
  const beforeCents = workerWageCents(wage, before, work.category, rate), afterCents = workerWageCents(wage, after, work.category, rate);
  if (beforeCents === null || afterCents === null || priorUnits < 0) {
    if (completionWage !== undefined) throw Object.assign(new Error('invalidWork'), { fields: { completionWage: 'invalidCompletionWage' } });
    throw new Error('invalidWage');
  }
  return { earningAmount: (afterCents - beforeCents) / 100, earningMonth: workerPayrollMonth(date), ...(completionWage !== undefined ? { completionWage } : {}) };
}

export function workerExpectedWageCents(work) {
  const changed = (work.completions || []).filter(event => event.completionWage !== undefined);
  const earned = changed.reduce((sum, event) => sum + tailoringMoneyCents(event.earningAmount), 0);
  if (workerHasPieceWages(work)) {
    const ids = new Set(changed.flatMap(event => event.lineIds || []));
    const base = workerPieceWageCents(workerMaterialRows(work).filter(row => !ids.has(row.lineId)));
    return base === null ? null : base + earned;
  }
  const scale = work.category === 'sfifa' ? 1000 : 1;
  const originalUnits = workQuantityUnits(work.quantity, work.category) - changed.reduce((sum, event) => sum + workQuantityUnits(event.quantity, work.category), 0);
  if (!originalUnits) return earned;
  if (work.unitWage === undefined) return null;
  const base = workerWageCents(work.unitWage, originalUnits / scale, work.category, work.aqad);
  return base === null ? null : base + earned;
}

export function validateWorkerPayment(input, today = workerPayrollDay()) {
  const fields = {};
  if (!["settlement", "advance"].includes(input?.type)) fields.type = "invalidType";
  const cents = tailoringMoneyCents(input?.amount);
  if (cents === null || cents <= 0) fields.amount = "invalidAmount";
  if (!workerPayrollMonthValid(input?.month)) fields.month = "invalidMonth";
  const paidOn = input?.paidOn;
  const date = typeof paidOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(paidOn) ? new Date(`${paidOn}T12:00:00Z`) : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== paidOn || paidOn > today || paidOn < "1900-01-01") fields.paidOn = "invalidDate";
  const note = typeof input?.note === "string" ? input.note.trim() : "";
  if ((input?.note !== undefined && typeof input.note !== "string") || note.length > 300 || [...note].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) fields.note = "invalidNote";
  if (Object.keys(fields).length) throw Object.assign(new Error("invalidPayment"), { fields });
  return { amount: cents / 100, month: input.month, paidOn, note, type: input.type };
}

export function buildWorkerPayroll(works, payments) {
  const entries = [];
  for (const work of works) {
    for (const event of work.completions || []) {
      const known = event.earningAmount !== undefined;
      entries.push({ id: `${work._id}:${event.requestId}`, kind: known ? "earning" : "unpriced", workId: String(work._id), category: work.category, workType: work.workType || "shop", productName: work.productName, ...(work.aqad ? { aqadRate: { rateQuantity: work.aqad.rateQuantity, rateAmount: event.completionWage ?? work.aqad.rateAmount } } : {}), ...(work.sfifa ? { sfifa: work.sfifa } : {}), ...(event.lineIds?.length && event.completionWage === undefined ? { pieceWages: true, lineIds: event.lineIds } : {}), barcode: (work.tailoring || work.archivedTailoring)?.barcode || "", quantity: event.quantity, unitWage: event.completionWage ?? work.unitWage, ...(event.completionWage !== undefined ? { completionWage: event.completionWage } : {}), amount: known ? event.earningAmount : null, month: event.earningMonth || workerPayrollMonth(event.date), date: event.date, deletedWork: Boolean(work.deletedAt) });
    }
  }
  for (const payment of payments) entries.push({ id: String(payment._id), kind: "payment", paymentType: payment.type, amount: payment.amount, month: payment.month, paidOn: payment.paidOn, date: payment.createdAt, note: payment.note || "", createdByName: payment.createdByName || "" });
  return { entries: entries.sort((a, b) => new Date(b.date) - new Date(a.date) || b.id.localeCompare(a.id)), ...workerPayrollSummary(entries) };
}
export function workerPayrollSummary(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.month)) groups.set(entry.month, { month: entry.month, earnedCents: 0, paidCents: 0, unpriced: 0 });
    const row = groups.get(entry.month);
    if (entry.kind === "unpriced") row.unpriced++;
    else row[entry.kind === "earning" ? "earnedCents" : "paidCents"] += tailoringMoneyCents(entry.amount);
  }
  const months = [...groups.values()].map(row => {
    if (!Number.isSafeInteger(row.earnedCents) || !Number.isSafeInteger(row.paidCents)) throw new Error("payrollOverflow");
    return { month: row.month, earned: row.earnedCents / 100, paid: row.paidCents / 100, balance: (row.earnedCents - row.paidCents) / 100, due: Math.max(0, row.earnedCents - row.paidCents) / 100, advance: Math.max(0, row.paidCents - row.earnedCents) / 100, unpriced: row.unpriced };
  }).sort((a, b) => b.month.localeCompare(a.month));
  return { months, totals: workerPayrollTotals(months) };
}
export function workerPayrollTotals(months) {
  return Object.fromEntries(["earned", "paid", "balance", "due", "advance", "unpriced"].map(key => {
    const value = months.reduce((sum, row) => sum + Math.round((row[key] || 0) * (key === "unpriced" ? 1 : 100)), 0);
    if (!Number.isSafeInteger(value)) throw new Error("payrollOverflow");
    return [key, value / (key === "unpriced" ? 1 : 100)];
  }));
}
