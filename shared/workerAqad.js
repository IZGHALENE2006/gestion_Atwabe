import { tailoringMoneyCents } from './tailoring.js';

const limit = 1000000;
const invalid = fields => Object.assign(new Error('invalidWork'), { fields });
export function aqadQuantity(raw, zero = false) {
  if (!['string', 'number'].includes(typeof raw) || !/^\d+$/.test(String(raw).trim())) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= (zero ? 0 : 1) && value <= limit ? value : null;
}
export function aqadWageCents(rate, quantity) {
  const count = aqadQuantity(rate?.rateQuantity), cents = tailoringMoneyCents(rate?.rateAmount), pieces = aqadQuantity(quantity, true);
  if (count === null || cents === null || pieces === null) return null;
  const value = (BigInt(cents) * BigInt(pieces) * 2n + BigInt(count)) / (BigInt(count) * 2n);
  return value <= 99999999999n ? Number(value) : null;
}
export function validateAqadColors(raw, prefix = 'aqad.colors') {
  const fields = {}, seen = new Set(), colors = []; let total = 0;
  if (!Array.isArray(raw) || !raw.length || raw.length > 1000) throw invalid({ [prefix]: 'chooseAqadColors' });
  raw.forEach((row, index) => {
    const colorId = typeof row?.colorId === 'string' ? row.colorId.toLowerCase() : '', quantity = aqadQuantity(row?.quantity);
    if (!/^[a-f\d]{24}$/.test(colorId) || seen.has(colorId)) fields[prefix] = 'chooseAqadColors';
    if (quantity === null) fields[`${prefix}.${index}.quantity`] = 'invalidAqadQuantity';
    seen.add(colorId); total += quantity || 0; colors.push({ colorId, quantity });
  });
  if (total > limit) fields[prefix] = 'invalidAqadQuantity';
  if (Object.keys(fields).length) throw invalid(fields);
  return colors;
}
export function validateAqadWork(raw) {
  const fields = {}, fabricId = typeof raw?.fabricId === 'string' ? raw.fabricId.toLowerCase() : '';
  if (!/^[a-f\d]{24}$/.test(fabricId)) fields['aqad.fabricId'] = 'chooseAqadFabric';
  const rateQuantity = aqadQuantity(raw?.rateQuantity), cents = tailoringMoneyCents(raw?.rateAmount);
  if (rateQuantity === null) fields['aqad.rateQuantity'] = 'invalidAqadRateQuantity';
  if (cents === null) fields['aqad.rateAmount'] = 'invalidAqadRateAmount';
  let colors;
  try { colors = validateAqadColors(raw?.colors); } catch (error) { Object.assign(fields, error.fields); }
  if (Object.keys(fields).length) throw invalid(fields);
  return { fabricId, colors, rateQuantity, rateAmount: cents / 100 };
}
export function aqadCompletedColors(work) {
  const counts = new Map();
  for (const event of work.completions || []) for (const row of event.aqadColors || []) counts.set(String(row.colorId), (counts.get(String(row.colorId)) || 0) + row.quantity);
  return counts;
}
export function validateAqadCompletion(work, raw, quantity) {
  const rows = validateAqadColors(raw, 'aqadColors'), completed = aqadCompletedColors(work);
  if (rows.reduce((sum, row) => sum + row.quantity, 0) !== quantity) throw invalid({ aqadColors: 'chooseAqadCompleted' });
  for (const row of rows) {
    const assigned = work.aqad.colors.find(color => String(color.colorId) === row.colorId);
    if (!assigned || row.quantity > assigned.quantity - (completed.get(row.colorId) || 0)) throw invalid({ aqadColors: 'aqadExceedsRemaining' });
  }
  return rows;
}
export const aqadSelectionKey = rows => JSON.stringify((Array.isArray(rows) ? rows : []).map(row => [String(row?.colorId || '').toLowerCase(), String(row?.quantity ?? '').trim()]).sort(([a], [b]) => a.localeCompare(b)));
