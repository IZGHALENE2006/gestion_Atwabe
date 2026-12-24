export const SFIFA_STOCK_WIDTHS = ["thin", "thick"];
// Existing family values are persistent IDs; labels and bounds can expand without
// changing stock identities, barcodes, or references in saved work and orders.
export const SFIFA_STOCK_FAMILIES = [
  { value: "01-30", label: "01 -- 50", min: 1, max: 50 },
  { value: "1426-1432", label: "1426 -- 1476", min: 1426, max: 1476 },
  { value: "8080-8097", label: "8080 -- 8100", min: 8080, max: 8100 },
  { value: "9900-9999", label: "9900 -- 9999", min: 9900, max: 9999 },
  { value: "2005-2065", label: "2005 -- 2065", min: 2005, max: 2065 },
];
export const sfifaFamilyLabel = family => SFIFA_STOCK_FAMILIES.find(item => item.value === family)?.label || family;
export const SFIFA_STOCK_LIMIT = 1000000;
export const SFIFA_STOCK_SCALE = 1000;
export const SFIFA_STOCK_GROUP_LIMIT = SFIFA_STOCK_LIMIT * (1 + Math.max(...SFIFA_STOCK_FAMILIES.map(family => family.max - family.min + 1)));
export const SFIFA_METER_TYPES = ["single", "double", "gradient"];

// A stock number keeps its IDs and barcode when its classification is corrected.
export const sfifaVariantIdentity = (stock, variant) => ({ width: variant?.width || stock.width, family: variant?.family || stock.family, ...(variant?.code !== undefined ? { code: variant.code } : {}) });
export const sfifaIdentityKey = value => `${value.width}:${value.family}:${value.code}`;
export const sfifaVariantMatches = (stock, variant, identity) => sfifaIdentityKey(sfifaVariantIdentity(stock, variant)) === sfifaIdentityKey(identity);
export function sfifaReceiptMatches(stock, receipt, variant) {
  if (receipt.variantId) return String(receipt.variantId) === String(variant?._id || stock._id);
  const identity = sfifaVariantIdentity(stock, variant);
  return (receipt.code ?? null) === (identity.code ?? null) && (receipt.width || stock.width) === identity.width && (receipt.family || stock.family) === identity.family;
}

export function sfifaStockStyles(stock, code, { includeExhausted = false, variantId } = {}) {
  const variant = stock?.variants?.find(row => variantId ? String(row._id) === String(variantId) : row.code === code);
  const target = code === undefined || code === null ? stock?.unassignedStyleMeters : variant?.styleMeters;
  if (target !== undefined && !includeExhausted) return SFIFA_METER_TYPES.filter(style => (sfifaQuantityUnits(target[style]) ?? 0) > 0);
  const receipts = (stock?.receipts || []).filter(receipt => sfifaReceiptMatches(stock, receipt, variant || (code === undefined || code === null ? undefined : { code })));
  return SFIFA_METER_TYPES.filter(style => (sfifaQuantityUnits(target?.[style]) ?? 0) > 0 || receipts.some(receipt => (sfifaQuantityUnits(receipt.styleMeters?.[style]) ?? 0) > 0));
}

export function sfifaQuantityUnits(raw, { max = SFIFA_STOCK_LIMIT } = {}) {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const text = String(raw).trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,3})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const units = Number(whole) * SFIFA_STOCK_SCALE + Number(fraction.padEnd(3, "0"));
  return Number.isSafeInteger(units) && units <= max * SFIFA_STOCK_SCALE ? units : null;
}
export function sfifaCodeNumber(raw, family) {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const text = String(raw).trim(), range = SFIFA_STOCK_FAMILIES.find(entry => entry.value === family);
  if (!range || !/^\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= range.min && value <= range.max ? value : null;
}
export function formatSfifaCode(code, family) {
  if (code === null || code === undefined) return "";
  return family === "01-30" ? String(code).padStart(2, "0") : String(code);
}
// An optional breakdown describes this addition, rather than current stock balances.
export function parseSfifaStyleMeters(raw) {
  if (raw === undefined) return undefined;
  const invalid = fields => Object.assign(new Error("invalidStock"), { fields });
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some(key => !SFIFA_METER_TYPES.includes(key))) throw invalid({ styleMeters: "invalidStyleMeters" });
  const blank = value => value === undefined || value === null || (typeof value === "string" && !value.trim());
  if (SFIFA_METER_TYPES.every(key => blank(raw[key]))) return undefined;
  const fields = {}, meters = {};
  let total = 0;
  for (const key of SFIFA_METER_TYPES) {
    const units = blank(raw[key]) ? 0 : sfifaQuantityUnits(raw[key]);
    if (units === null) fields[`styleMeters.${key}`] = "invalidBalance";
    else { meters[key] = units / SFIFA_STOCK_SCALE; total += units; }
  }
  if (total > SFIFA_STOCK_LIMIT * SFIFA_STOCK_SCALE) fields.quantity = "quantityLimit";
  if (Object.keys(fields).length) throw invalid(fields);
  return { meters, quantity: total / SFIFA_STOCK_SCALE };
}
export function validateSfifaStock(input, { allowZero = false } = {}) {
  const fields = {};
  if (!SFIFA_STOCK_WIDTHS.includes(input?.width)) fields.width = "invalidWidth";
  if (!SFIFA_STOCK_FAMILIES.some(family => family.value === input?.family)) fields.family = "invalidFamily";
  const code = sfifaCodeNumber(input?.code, input?.family);
  if (code === null) fields.code = "invalidCode";
  let styles;
  try { styles = parseSfifaStyleMeters(input?.styleMeters); }
  catch (error) { Object.assign(fields, error.fields); }
  const units = sfifaQuantityUnits(styles ? styles.quantity : input?.quantity);
  if (units === null || (!allowZero && units === 0)) fields.quantity ??= allowZero ? "invalidBalance" : "invalidQuantity";
  if (Object.keys(fields).length) throw Object.assign(new Error("invalidStock"), { fields });
  return { width: input.width, family: input.family, code, quantity: units / SFIFA_STOCK_SCALE, ...(styles ? { styleMeters: styles.meters } : {}) };
}

export function validateSfifaClassification(input, available) {
  const value = validateSfifaStock(input, { allowZero: available === 0 });
  if (sfifaQuantityUnits(value.quantity) > sfifaQuantityUnits(available)) throw Object.assign(new Error("invalidStock"), { fields: { quantity: "exceedsUnassigned" } });
  return value;
}

export function validateSfifaStockCorrection(input) {
  const value = validateSfifaStock({ ...input, styleMeters: undefined }, { allowZero: true });
  if (input.styleMeters === undefined) return value;
  const styles = parseSfifaStyleMeters(input.styleMeters);
  const styleMeters = styles?.meters || Object.fromEntries(SFIFA_METER_TYPES.map(key => [key, 0]));
  if ((styles?.quantity || 0) > value.quantity) throw Object.assign(new Error('invalidStock'), { fields: { quantity: 'stylesExceedTotal' } });
  return { ...value, styleMeters };
}
export function sfifaStockBarcode(stockOrId) {
  const id = String(stockOrId?._id ?? stockOrId ?? "");
  return /^[a-f\d]{24}$/i.test(id) ? "SF-" + id.toUpperCase() : "";
}
export function normalizeSfifaBarcode(raw) {
  const value = String(raw ?? "").trim().toUpperCase();
  return /^SF-[A-F\d]{24}$/.test(value) ? value : "";
}
export function filterSfifaStock(items, { width = "", family = "", code = "", barcode = "" } = {}) {
  const query = String(code).trim();
  const numeric = /^\d+$/.test(query) ? Number(query) : NaN;
  return items.filter(item => (!width || item.width === width) && (!family || item.family === family) && (!query || (!item.isUnassigned && item.code === numeric)) && (!String(barcode).trim() || (normalizeSfifaBarcode(barcode) && sfifaStockBarcode(item) === normalizeSfifaBarcode(barcode))));
}
export function sfifaStockTotals(items) {
  const units = items.reduce((sum, item) => {
    const value = sfifaQuantityUnits(item.quantity) ?? 0;
    sum.total += value;
    if (SFIFA_STOCK_WIDTHS.includes(item.width)) sum[item.width] += value;
    return sum;
  }, { total: 0, thick: 0, thin: 0 });
  return Object.fromEntries(Object.entries(units).map(([key, value]) => [key, value / SFIFA_STOCK_SCALE]));
}
