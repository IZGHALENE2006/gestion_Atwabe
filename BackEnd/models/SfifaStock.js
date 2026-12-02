import { WORKER_SFIFA_FAMILIES, SFIFA_CUSTOMER_FAMILY, workerSfifaCreditsStock } from '../../shared/workerSfifa.js';
import mongoose from "mongoose";
import WorkerWork from "./WorkerWork.js";
import { workerMaterialDebitSchema } from './workerMaterialSchema.js';
import { SFIFA_METER_TYPES, SFIFA_STOCK_GROUP_LIMIT, SFIFA_STOCK_LIMIT, SFIFA_STOCK_WIDTHS, SFIFA_STOCK_FAMILIES, sfifaVariantIdentity, sfifaIdentityKey, parseSfifaStyleMeters, sfifaCodeNumber, sfifaQuantityUnits } from "../../shared/sfifaStock.js";

const styleMetersSchema = new mongoose.Schema(Object.fromEntries(SFIFA_METER_TYPES.map(key => [key, { type: Number, required: true, min: 0, max: SFIFA_STOCK_LIMIT, validate: value => sfifaQuantityUnits(value) !== null }])), { _id: false });
const receiptSchema = new mongoose.Schema({
  requestId: { type: String, required: true, match: /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/ },
  quantity: { type: Number, required: true, validate: value => sfifaQuantityUnits(value) !== null && value > 0 },
  styleMeters: { type: styleMetersSchema, default: undefined },
  code: { type: Number, default: undefined },
  variantId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  width: { type: String, enum: SFIFA_STOCK_WIDTHS, default: undefined },
  family: { type: String, enum: SFIFA_STOCK_FAMILIES.map(row => row.value), default: undefined },
  source: { type: String, enum: ['tailoringReturn'], default: undefined }, tailoringOrderId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  workId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  workerId: { type: mongoose.Schema.Types.ObjectId, ref: "TailoringWorker", default: undefined },
  workerName: { type: String, trim: true, maxlength: 160, default: undefined },
  createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  date: { type: Date, required: true },
}, { _id: false });
receiptSchema.pre("validate", function () {
  if (this.styleMeters === undefined) return;
  try {
    const styles = parseSfifaStyleMeters(this.styleMeters.toObject());
    if (!styles || styles.quantity !== this.quantity) this.invalidate("styleMeters", "Style meters must match the addition quantity");
  } catch { this.invalidate("styleMeters", "Invalid style meters"); }
});
const variantSchema = new mongoose.Schema({
  width: { type: String, enum: SFIFA_STOCK_WIDTHS, default: undefined },
  family: { type: String, enum: SFIFA_STOCK_FAMILIES.map(row => row.value), default: undefined },
  identityKey: { type: String, default: undefined },
  styleMeters: { type: styleMetersSchema, default: undefined },
  code: { type: Number, required: true, validate: Number.isSafeInteger },
  quantity: { type: Number, required: true, min: 0, max: SFIFA_STOCK_LIMIT, validate: value => sfifaQuantityUnits(value) !== null },
});
// Production and stock share one optimistic write, including on standalone MongoDB.
const productionSchema = WorkerWork.schema.clone();
productionSchema.clearIndexes();
productionSchema.set("excludeIndexes", true);
const schema = new mongoose.Schema({
  idAdmin: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Admin" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  width: { type: String, enum: SFIFA_STOCK_WIDTHS, required: true },
  family: { type: String, enum: WORKER_SFIFA_FAMILIES.map(family => family.value), required: true },
  quantity: { type: Number, required: true, min: 0, max: SFIFA_STOCK_GROUP_LIMIT, validate: value => sfifaQuantityUnits(value, { max: SFIFA_STOCK_GROUP_LIMIT }) !== null },
  unassignedStyleMeters: { type: styleMetersSchema, default: undefined },
  unassignedQuantity: { type: Number, default: undefined, min: 0, max: SFIFA_STOCK_LIMIT, validate: value => value === undefined || sfifaQuantityUnits(value) !== null },
  variants: { type: [variantSchema], default: undefined },
  receipts: { type: [receiptSchema], default: [] },
  production: { type: [productionSchema], default: undefined },
  tailoringOrderIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
  tailoringStockOperations: { type: [new mongoose.Schema({ operationId: { type: String, required: true }, orderId: { type: mongoose.Schema.Types.ObjectId, required: true }, date: { type: Date, required: true }, returnedAt: Date, workerBefore: { type: [mongoose.Schema.Types.Mixed], default: undefined } }, { _id: false })], default: undefined },
  workerMaterialDebits: { type: [workerMaterialDebitSchema], default: undefined },
}, { timestamps: true, optimisticConcurrency: true });
schema.pre("validate", function () {
  if (this.family === SFIFA_CUSTOMER_FAMILY && (this.quantity !== 0 || (this.unassignedQuantity ?? 0) !== 0 || this.variants?.length || this.receipts.length || this.workerMaterialDebits?.length)) this.invalidate("family", "Customer-owned sfifa cannot enter shop stock");
  const checkStyles = (styles, quantity, field) => {
    if (styles !== undefined && SFIFA_METER_TYPES.reduce((sum, key) => sum + (sfifaQuantityUnits(styles[key]) ?? 0), 0) > (sfifaQuantityUnits(quantity) ?? 0)) this.invalidate(field, 'Color-type balances exceed the available quantity');
  };
  checkStyles(this.unassignedStyleMeters, this.unassignedQuantity ?? this.quantity, 'unassignedStyleMeters');
  for (const row of this.variants || []) checkStyles(row.styleMeters, row.quantity, 'variants');
  const requests = new Set();
  const receipts = new Map(this.receipts.map(receipt => [receipt.requestId, receipt]));
  for (const work of this.production || []) {
    const variant = work.sfifa?.variantId && this.variants?.find(row => String(row._id) === String(work.sfifa.variantId));
    const identity = variant ? sfifaVariantIdentity(this, variant) : work.sfifa?.variantId ? work.sfifa : this;
    if (work.category !== "sfifa" || work.sfifa?.width !== identity.width || work.sfifa?.family !== identity.family || String(work.idAdmin) !== String(this.idAdmin) || requests.has(work.requestId)) this.invalidate("production", "Invalid sfifa production work");
    requests.add(work.requestId);
    for (const event of work.completions) {
      const receipt = receipts.get(event.requestId);
      // Older completions always credited stock, including client work.
      if (event.stockCredited === false) {
        if (workerSfifaCreditsStock(work) || receipt) this.invalidate("production", "Client completion must not credit stock");
        continue;
      }
      if (event.stockQuantity === 0) { if (receipt) this.invalidate('production', 'Zero net production must not create a stock receipt'); continue; }
      if (!receipt || String(receipt.workId) !== String(work._id) || String(receipt.workerId) !== String(work.workerId) || receipt.quantity !== (event.stockQuantity ?? event.quantity)) this.invalidate("production", "Missing or inconsistent production receipt");
    }
  }
  if (new Set(this.receipts.map(receipt => receipt.requestId)).size !== this.receipts.length) this.invalidate("receipts", "Repeated stock receipt");
  for (const receipt of this.receipts) if (receipt.code !== undefined && sfifaCodeNumber(receipt.code, receipt.family || this.family) === null) this.invalidate("receipts", "Invalid sfifa number");
  if (this.variants !== undefined) {
    if (this.unassignedQuantity === undefined) this.invalidate("unassignedQuantity", "Missing unassigned balance");
    const codes = new Set();
    let total = sfifaQuantityUnits(this.unassignedQuantity) ?? 0;
    for (const variant of this.variants) {
      const identity = sfifaVariantIdentity(this, variant), key = sfifaIdentityKey(identity);
      if (sfifaCodeNumber(variant.code, identity.family) === null || codes.has(key)) this.invalidate("variants", "Invalid or repeated sfifa number");
      variant.identityKey = key;
      codes.add(key); total += sfifaQuantityUnits(variant.quantity) ?? 0;
    }
    if (total !== sfifaQuantityUnits(this.quantity, { max: SFIFA_STOCK_GROUP_LIMIT })) this.invalidate("quantity", "Inconsistent sfifa balance");
  }
});
schema.index({ idAdmin: 1, width: 1, family: 1 }, { unique: true });
schema.index({ idAdmin: 1, 'variants.identityKey': 1 }, { unique: true, partialFilterExpression: { 'variants.identityKey': { $type: 'string' } } });
schema.index({ idAdmin: 1, "receipts.requestId": 1 }, { unique: true, partialFilterExpression: { "receipts.requestId": { $type: "string" } } });
schema.index({ idAdmin: 1, "production.requestId": 1 }, { unique: true, partialFilterExpression: { "production.requestId": { $type: "string" } } });
schema.index({ idAdmin: 1, "production.workerId": 1 });
export default mongoose.model("SfifaStock", schema);
