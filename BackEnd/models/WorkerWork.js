import { workerAqadSchema, aqadColorQuantitySchema } from './workerAqadSchema.js';
import { aqadWageCents, validateAqadColors } from '../../shared/workerAqad.js';
import { workerSfifaUseSchema, workerSfifaUsageHistorySchema } from './workerSfifaUsageSchema.js';
import { readyProductReservationSchema } from './readyProductReservationSchema.js';
import { isShopDjellabaBatch } from '../../shared/workerShopDjellaba.js';
import { parseShopTrouserLength, activeTrouserStockOperations } from '../../shared/workerShopTrousers.js';
import { trouserStockOperationSchema } from './workerTrouserStockSchema.js';
import { trouserMeterUnits, trouserConsumesStock } from '../../shared/workerShopTrousers.js';
import { SHOP_FLOW_GARMENTS, shopFlowSlot, shopFlowPieceSlot } from '../../shared/workerShopFlow.js';
import { WORKER_SFIFA_FAMILIES, SFIFA_CUSTOMER_FAMILY, workerSfifaCreditsStock } from '../../shared/workerSfifa.js';
import { tailoringMoneyCents } from "../../shared/tailoring.js";
import { workerCompletionEarning, workerPayrollMonthValid } from "../../shared/workerPayroll.js";
import mongoose from "mongoose";
import { workerMaterialOperationSchema, workerMaterialCancellationSchema, workerMaterialRowSchema } from './workerMaterialSchema.js';
import { supportsWorkerMaterialHistory, workerMaterialRows, workerHasPieceWages, workerPieceWageCents, WORKER_GARMENT_SIZES, WORKER_DJELLABA_NUMBERS } from '../../shared/workerMaterials.js';
import { WORK_QUANTITY_LIMIT, WORK_TRACKING_CATEGORIES, WORK_TYPES, TROUSER_TYPES, workerWageCents, workerOrderGarmentTypes, workQuantityUnits } from "../../shared/workerWork.js";
import { SFIFA_STOCK_WIDTHS, sfifaCodeNumber } from "../../shared/sfifaStock.js";

import { TAILORING_SFIFA_GARMENT_TYPES, TAILORING_GARMENT_TYPES, tailoringGarmentType } from "../../shared/tailoring.js";

const requestPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/;
const validQuantity = function (value) { return workQuantityUnits(value, this.category ?? this.parent()?.category) !== null; };
const quantityField = min => ({ type: Number, required: true, min, max: WORK_QUANTITY_LIMIT, validate: validQuantity });
const sfifaSchema = new mongoose.Schema({
  variantId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  width: { type: String, enum: SFIFA_STOCK_WIDTHS, required: true },
  family: { type: String, enum: WORKER_SFIFA_FAMILIES.map(family => family.value), required: true },
  code: { type: Number, required: function () { return this.family !== SFIFA_CUSTOMER_FAMILY; }, validate: function (value) { return this.family === SFIFA_CUSTOMER_FAMILY ? value === undefined : sfifaCodeNumber(value, this.family) !== null; } },
}, { _id: false });
const completionSchema = new mongoose.Schema({
  completionWage: { type: Number, default: undefined, validate: value => value === undefined || tailoringMoneyCents(value) !== null },
  aqadColors: { type: [aqadColorQuantitySchema], default: undefined },
  shopTrouserColorIds: { type: [String], default: undefined },
  lineIds: { type: [String], default: undefined },
  stockQuantity: { ...quantityField(0), required: false, default: undefined }, tailoringQuantity: { ...quantityField(0), required: false, default: undefined },
  stockCredited: { type: Boolean, default: undefined },
  earningAmount: { type: Number, default: undefined, validate: value => value === undefined || tailoringMoneyCents(value) !== null },
  earningMonth: { type: String, default: undefined, validate: value => value === undefined || workerPayrollMonthValid(value) },
  sequence: { type: Number, min: 1, validate: Number.isSafeInteger, default: undefined },
  requestId: { type: String, required: true, match: requestPattern },
  quantity: quantityField(0.001),
  before: quantityField(0.001),
  after: quantityField(0),
  date: { type: Date, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
});
const additionSchema = new mongoose.Schema({
  aqadColors: { type: [aqadColorQuantitySchema], default: undefined },
  shopTrouserColorIds: { type: [String], default: undefined },
  requestId: { type: String, required: true, match: requestPattern },
  sequence: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  quantity: quantityField(0.001), before: quantityField(0), after: quantityField(0.001),
  date: { type: Date, required: true }, createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  lineIds: { type: [String], default: undefined },
});
const garmentSchema = new mongoose.Schema({
  lineId: { type: String, required: true },
  fabricSource: { type: String, required: true },
  fabricType: { type: String, required: true },
  fabricColor: { type: String, default: "" },
  fabricReference: { type: String, default: "" },
  sfifa: { width: String, style: String, color1: String, color2: String, stock: { type: new mongoose.Schema({ stockId: mongoose.Schema.Types.ObjectId, variantId: mongoose.Schema.Types.ObjectId, meters: Number, meterType: String, family: String, code: Number }, { _id: false }) } },
  trouserType: { type: String, enum: TROUSER_TYPES, default: undefined },
  shirtType: { type: String, maxlength: 120, default: undefined },
}, { _id: false });
const tailoringSchema = new mongoose.Schema({
  garmentType: { type: String, enum: TAILORING_GARMENT_TYPES, default: undefined },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "TailoringOrder" },
  lineIds: { type: [String], required: true },
  clientName: { type: String, required: true },
  phone: { type: String, required: true },
  barcode: { type: String, required: true },
  orderDate: { type: String, required: true },
  readyDate: { type: String, required: true },
  items: { type: [garmentSchema], required: true },
}, { _id: false });
const shopFlowSchema = new mongoose.Schema({
  lineIds: { type: [String], default: undefined },
  pieceNumbers: { type: [Number], default: undefined },
  sources: { type: [new mongoose.Schema({ lineId: { type: String, required: true }, workId: { type: mongoose.Schema.Types.ObjectId, required: true }, workerName: { type: String, default: '' } }, { _id: false })], default: undefined },
  originId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'WorkerWork' },
  sourceWorkId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'WorkerWork' },
  sourceCategory: { type: String, required: true, enum: ['machine', 'finishing'] },
  originWorkerName: { type: String, default: '' }, sourceWorkerName: { type: String, default: '' },
  materials: { type: [workerMaterialRowSchema], default: [] },
}, { _id: false });
const schema = new mongoose.Schema({
  aqad: { type: workerAqadSchema, default: undefined },
  tailoringUses: { type: [workerSfifaUseSchema], default: undefined }, sfifaUsageHistory: { type: [workerSfifaUsageHistorySchema], default: undefined },
  readyProductReservations: { type: [readyProductReservationSchema], default: undefined },
  relocatedAt: { type: Date, default: undefined },
  transfer: { type: mongoose.Schema.Types.Mixed, default: undefined },
  edits: { type: [new mongoose.Schema({
    requestId: { type: String, required: true, match: requestPattern }, fingerprint: { type: String, required: true },
    sequence: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    before: quantityField(0.001), after: quantityField(0.001),
    beforeSnapshot: { type: mongoose.Schema.Types.Mixed, required: true }, afterSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true }, actorName: { type: String, default: '' }, date: { type: Date, required: true },
  })], default: [] },
  trouserStockOperations: { type: [trouserStockOperationSchema], default: undefined },
  shopDjellaba: { type: new mongoose.Schema({
    modelNumber: { type: Number, enum: WORKER_DJELLABA_NUMBERS, default: undefined },
    fabricId: { type: mongoose.Schema.Types.ObjectId, required: true }, colorIds: { type: [String], required: true },
    sfifaId: { type: mongoose.Schema.Types.ObjectId, required: true }, variantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    size: { type: String, enum: WORKER_GARMENT_SIZES, default: undefined }, meters: { type: Number, required: true, min: 0 },
    unitWage: { type: Number, required: true, validate: value => tailoringMoneyCents(value) !== null },
    sfifaStyle: { type: String, default: undefined },
  }, { _id: false }), default: undefined },
  shopFlow: { type: shopFlowSchema, default: undefined },
  shopFlowSlot: { type: String, default: undefined },
  shopFlowPieceSlots: { type: [String], default: undefined },
  shopTrouser: { type: new mongoose.Schema({
    fabricId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Fabric' },
    fabricType: { type: String, required: true, maxlength: 120 },
    fabricReference: { type: String, default: '', maxlength: 120 },
    size: { type: String, required: true, enum: WORKER_GARMENT_SIZES },
    length: { type: Number, validate: value => parseShopTrouserLength(value) !== null, default: undefined },
    metersPerPiece: { type: Number, default: undefined, validate: value => value === undefined || trouserMeterUnits(value) !== null && value > 0 },
    colors: { type: [new mongoose.Schema({ colorId: { type: mongoose.Schema.Types.ObjectId, required: true }, name: { type: String, required: true, maxlength: 120 }, number: { type: String, default: '', maxlength: 120 } }, { _id: false })], default: undefined },
  }, { _id: false }), default: undefined },
  idAdmin: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Admin" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  workerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "TailoringWorker" },
  category: { type: String, enum: WORK_TRACKING_CATEGORIES, required: true },
  workType: { type: String, enum: WORK_TYPES, default: undefined },
  garmentType: { type: String, enum: TAILORING_SFIFA_GARMENT_TYPES, default: undefined },
  trouserType: { type: String, enum: TROUSER_TYPES, default: undefined },
  tailoring: { type: tailoringSchema, default: undefined },
  archivedTailoring: { type: tailoringSchema, default: undefined },
  deletedAt: { type: Date, default: undefined },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  productName: { type: String, required: true, trim: true, maxlength: 160 },
  sfifa: { type: sfifaSchema, default: undefined },
  materialOperations: { type: [workerMaterialOperationSchema], default: undefined },
  materialStatus: { type: String, enum: ['pending', 'ready', 'returning'], default: undefined },
  materialCancellation: { type: workerMaterialCancellationSchema, default: undefined },
  cancelledAt: { type: Date, default: undefined },
  unitWage: { type: Number, default: undefined, validate: value => value === undefined || tailoringMoneyCents(value) !== null },
  quantity: quantityField(0.001),
  initialQuantity: { ...quantityField(0.001), required: false, default: undefined },
  completedQuantity: { ...quantityField(0), default: 0 },
  completions: { type: [completionSchema], default: [] },
  additions: { type: [additionSchema], default: [] },
  requestId: { type: String, required: true, match: requestPattern },
  requestFingerprint: { type: String, required: true },
}, { timestamps: true, optimisticConcurrency: true });
schema.pre("validate", function () {
  if (this.tailoringUses?.length) {
    const seen = new Set(); let pending = 0, settled = 0;
    if (this.category !== 'sfifa' || !workerSfifaCreditsStock(this)) this.invalidate('tailoringUses', 'Only shop sfifa production can supply orders');
    for (const use of this.tailoringUses) {
      const key = use.orderId + ':' + use.lineId, amount = workQuantityUnits(use.meters, 'sfifa'), used = workQuantityUnits(use.settledMeters, 'sfifa');
      if (seen.has(key) || used > amount) this.invalidate('tailoringUses', 'Invalid worker sfifa allocation');
      seen.add(key); pending += amount - used; settled += used;
    }
    if (pending > workQuantityUnits(this.quantity, 'sfifa') - workQuantityUnits(this.completedQuantity, 'sfifa') || settled > workQuantityUnits(this.completedQuantity, 'sfifa')) this.invalidate('tailoringUses', 'Worker sfifa allocation exceeds production');
  }
  for (const event of this.completions) if (event.stockQuantity !== undefined || event.tailoringQuantity !== undefined) {
    if (this.category !== 'sfifa' || !workerSfifaCreditsStock(this) || event.stockQuantity === undefined || event.tailoringQuantity === undefined || workQuantityUnits(event.stockQuantity, 'sfifa') + workQuantityUnits(event.tailoringQuantity, 'sfifa') !== workQuantityUnits(event.quantity, 'sfifa')) this.invalidate('completions', 'Net stock and order usage must equal completed production');
  }
  if (this.shopDjellaba) {
    const rows = workerMaterialRows(this), ids = this.shopDjellaba.colorIds;
    if (rows.some(row => row.modelNumber !== this.shopDjellaba.modelNumber)) this.invalidate('shopDjellaba.modelNumber', 'Assigned pieces must keep the batch number');
    if (!isShopDjellabaBatch(this) || !ids.length || ids.length > 100 || ids.length !== this.quantity || new Set(ids).size !== ids.length || rows.length !== this.quantity && !this.deletedAt || rows.some(row => row.fabricStockDeducted !== false || String(row.fabricId) !== String(this.shopDjellaba.fabricId) || !ids.includes(String(row.colorId)) || row.lineId !== String(row.colorId) || row.pieceId !== undefined || row.pieceBarcode !== undefined)) this.invalidate('shopDjellaba', 'Invalid color-based shop garment batch');
  } else if (!this.shopFlow && workerMaterialRows(this).some(row => row.fabricStockDeducted === false)) this.invalidate('materialOperations', 'Fabric reference requires a color-based shop garment batch');
  if (this.shopFlow) {
    if (this.workType !== 'shop' || !['finishing', 'mesbanto'].includes(this.category) || !SHOP_FLOW_GARMENTS.includes(this.garmentType) || this.shopFlow.sourceCategory !== (this.category === 'finishing' ? 'machine' : 'finishing') || this.materialOperations?.length || this.additions.length || this.shopFlow.materials.length && this.shopFlow.materials.length !== this.quantity) this.invalidate('shopFlow', 'Invalid shop production stage');
    if (workerWageCents(this.unitWage, this.quantity, this.category) === null) this.invalidate('unitWage', 'Invalid shop stage wage');
    if (this.category === 'finishing' && String(this.shopFlow.sourceWorkId) !== String(this.shopFlow.originId)) this.invalidate('shopFlow', 'Finishing must follow its machine origin');
    if (this.shopFlow.lineIds !== undefined) {
      const ids = this.shopFlow.lineIds, numbers = this.shopFlow.pieceNumbers || [], sources = this.shopFlow.sources || [], rows = this.shopFlow.materials;
      if (ids.length !== this.quantity || new Set(ids).size !== ids.length || ids.some((id, index) => !/^[a-f\d]{24}$/.test(id) || rows[index]?.lineId !== id) || numbers.length !== ids.length || new Set(numbers).size !== ids.length || numbers.some(number => !Number.isSafeInteger(number) || number < 1 || number > WORK_QUANTITY_LIMIT) || sources.length !== ids.length || sources.some((source, index) => source.lineId !== ids[index] || this.category === 'finishing' && String(source.workId) !== String(this.shopFlow.originId)) || String(sources[0]?.workId) !== String(this.shopFlow.sourceWorkId)) this.invalidate('shopFlow', 'Invalid shop piece selection');
      const slots = ids.map(id => shopFlowPieceSlot(this.shopFlow.originId, this.category, id)).sort();
      if (this.shopFlowSlot !== undefined || (this.deletedAt ? this.shopFlowPieceSlots !== undefined : JSON.stringify(this.shopFlowPieceSlots) !== JSON.stringify(slots))) this.invalidate('shopFlowPieceSlots', 'Invalid shop piece claims');
    } else if (this.shopFlowPieceSlots !== undefined || (!this.deletedAt && this.shopFlowSlot !== shopFlowSlot(this.shopFlow.originId, this.category)) || (this.deletedAt && this.shopFlowSlot !== undefined)) this.invalidate('shopFlowSlot', 'Invalid shop production slot');
  } else if (this.shopFlowSlot !== undefined || this.shopFlowPieceSlots !== undefined) this.invalidate('shopFlowSlot', 'Missing shop production link');
  if (this.materialOperations?.length) {
    const order = this.tailoring || this.archivedTailoring, rows = workerMaterialRows(this);
    if (!supportsWorkerMaterialHistory(this.category, this.workType, order ? tailoringGarmentType(order) : this.garmentType) || new Set(rows.map(row => row.lineId)).size !== rows.length || rows.length > this.quantity || (order && rows.some(row => !order.lineIds.includes(row.lineId)))) this.invalidate('materialOperations', 'Invalid garment materials');
  }
  if (this.aqad) {
    const rows = this.aqad.colors, ids = rows.map(row => String(row.colorId));
    if (this.category !== 'aqad' || this.workType !== 'shop' || !rows.length || new Set(ids).size !== ids.length || rows.reduce((sum, row) => sum + row.quantity, 0) !== this.quantity || aqadWageCents(this.aqad, this.quantity) === null || this.unitWage !== aqadWageCents(this.aqad, 1) / 100) this.invalidate('aqad', 'Invalid aqad assignment or rate');
    const remaining = new Map(rows.map(row => [String(row.colorId), row.quantity]));
    for (const event of this.additions) for (const row of event.aqadColors || []) remaining.set(String(row.colorId), (remaining.get(String(row.colorId)) || 0) - row.quantity);
    if ([...remaining.values()].some(value => value < 0) || [...remaining.values()].reduce((sum, value) => sum + value, 0) !== (this.initialQuantity ?? this.quantity)) this.invalidate('aqad', 'Invalid initial color quantities');
    const events = [...this.completions.map(event => ({ event, addition: false })), ...this.additions.map(event => ({ event, addition: true }))].sort((a, b) => a.event.sequence - b.event.sequence);
    for (const { event, addition } of events) {
      try {
        const selected = validateAqadColors((event.aqadColors || []).map(row => ({ colorId: String(row.colorId), quantity: row.quantity })), 'aqadColors');
        if (selected.reduce((sum, row) => sum + row.quantity, 0) !== event.quantity) throw new Error('quantity');
        for (const row of selected) {
          if (!remaining.has(row.colorId)) throw new Error('color');
          remaining.set(row.colorId, remaining.get(row.colorId) + (addition ? row.quantity : -row.quantity));
          if (remaining.get(row.colorId) < 0) throw new Error('remaining');
        }
      } catch { this.invalidate('aqad', 'Invalid aqad color history'); }
    }
  } else if ([...this.completions, ...this.additions].some(event => event.aqadColors !== undefined)) this.invalidate('aqad', 'Unexpected aqad color history');
  const pieceWages = workerHasPieceWages(this), rows = workerMaterialRows(this), pricedEvents = [];
  if (pieceWages && (this.unitWage !== undefined || rows.length !== this.quantity || workerPieceWageCents(rows) === null)) this.invalidate('materialOperations', 'Invalid per-piece wages');
  let pricedCompleted = 0;
  const stagePieceIds = this.shopFlow?.materials.length === this.quantity ? this.shopFlow.materials.map(row => row.lineId) : null, completedStagePieces = new Set();
  for (const event of this.completions) {
    if (event.stockCredited !== undefined && (this.category !== "sfifa" || typeof event.stockCredited !== "boolean" || (event.stockCredited === false && workerSfifaCreditsStock(this)) || (event.stockCredited === true && this.sfifa?.family === SFIFA_CUSTOMER_FAMILY))) this.invalidate("completions", "Invalid completion stock effect");
    try {
      const expected = workerCompletionEarning({ category: this.category, workType: this.workType, unitWage: this.unitWage, aqad: this.aqad, materials: rows, completedQuantity: pricedCompleted, completions: pricedEvents }, event.quantity, event.date, event.lineIds, event.completionWage);
      if (event.earningAmount !== expected.earningAmount || event.earningMonth !== expected.earningMonth) this.invalidate('completions', 'Inconsistent completion earnings');
    } catch { this.invalidate('completions', 'Invalid completion earnings'); }
    const scale = this.category === "sfifa" ? 1000 : 1;
    if (stagePieceIds) {
      if (this.shopFlow.lineIds && event.lineIds === undefined || event.lineIds !== undefined && (event.lineIds.length !== event.quantity || new Set(event.lineIds).size !== event.lineIds.length || event.lineIds.some(id => !stagePieceIds.includes(id) || completedStagePieces.has(id)))) this.invalidate('completions', 'Invalid completed stage pieces');
      for (const id of event.lineIds || []) completedStagePieces.add(id);
    } else if (!pieceWages && event.lineIds !== undefined) this.invalidate('completions', 'Unexpected completed pieces');
    pricedEvents.push(event);
    pricedCompleted = Math.round((pricedCompleted + event.quantity) * scale) / scale;
  }
  const linked = Boolean(this.tailoring);
  const trouserClient = this.category === "trousers" && this.workType === "client";
  const shopTrouser = Boolean(this.shopTrouser);
  const coloredTrousers = this.shopTrouser?.length !== undefined || this.shopTrouser?.colors !== undefined;
  if (coloredTrousers) {
    const ids = (this.shopTrouser.colors || []).map(color => String(color.colorId));
    const lastEdit = this.edits?.at(-1)?.sequence || 0;
    const additions = this.additions.filter(event => event.sequence > lastEdit).flatMap(event => event.shopTrouserColorIds || []);
    const completed = this.completions.flatMap(event => event.shopTrouserColorIds || []);
    if (new Set(completed).size !== completed.length || completed.some(id => !ids.includes(id)) || this.completions.some(event => event.shopTrouserColorIds !== undefined && event.shopTrouserColorIds.length !== event.quantity || trouserConsumesStock(this) && event.shopTrouserColorIds === undefined)) this.invalidate('completions', 'Completed trouser colors must be unique assigned pieces');
    if (parseShopTrouserLength(this.shopTrouser.length) === null || !ids.length || ids.length !== this.quantity || new Set(ids).size !== ids.length || new Set(additions).size !== additions.length || additions.some(id => !ids.includes(id)) || this.additions.some(event => event.shopTrouserColorIds?.length !== event.quantity)) this.invalidate('shopTrouser', 'Selected colors must match the trouser quantity and length');
  } else if ([...this.completions, ...this.additions].some(event => event.shopTrouserColorIds !== undefined)) this.invalidate('completions', 'Unexpected trouser colors');
  if (trouserConsumesStock(this)) {
    const operations = this.trouserStockOperations || [], active = activeTrouserStockOperations(this), seenColors = new Set(), seenRequests = new Set();
    const selected = new Set((this.shopTrouser.colors || []).map(color => String(color.colorId)));
    if (!coloredTrousers || !operations.length || this.materialOperations?.length) this.invalidate('trouserStockOperations', 'Missing trouser stock journal');
    for (const operation of operations) {
      const amounts = new Map(), rolls = new Set();
      if (seenRequests.has(operation.requestId) || !operation.rows.length) this.invalidate('trouserStockOperations', 'Invalid trouser operation');
      seenRequests.add(operation.requestId);
      for (const row of operation.rows) {
        const colorId = String(row.colorId), key = colorId + ':' + row.pieceId;
        if (rolls.has(key)) this.invalidate('trouserStockOperations', 'Repeated trouser roll');
        rolls.add(key); amounts.set(colorId, (amounts.get(colorId) || 0) + trouserMeterUnits(row.meters));
      }
      if (!active.includes(operation)) continue;
      if (operation.fabricId && String(operation.fabricId) !== String(this.shopTrouser.fabricId)) this.invalidate('trouserStockOperations', 'Invalid active fabric allocation');
      if ([...amounts.values()].some(units => units !== trouserMeterUnits(this.shopTrouser.metersPerPiece))) this.invalidate('trouserStockOperations', 'Inconsistent trouser metre allocation');
      if (operation.state === 'failed') continue;
      for (const colorId of amounts.keys()) { if (seenColors.has(colorId) || !selected.has(colorId)) this.invalidate('trouserStockOperations', 'Unassigned or repeated trouser color'); seenColors.add(colorId); }
      const event = this.additions.find(event => event.requestId === operation.requestId);
      if (operation.kind === 'edit') {
        const edit = this.edits.find(event => event.requestId === operation.requestId);
        if (!edit || !operation.fabricId || !operation.previousRequests || !operation.previousRows || amounts.size !== edit.after || JSON.stringify([...amounts.keys()].sort()) !== JSON.stringify((edit.afterSnapshot.shopTrouser?.colors || []).map(color => String(color.colorId)).sort())) this.invalidate('trouserStockOperations', 'Invalid trouser edit journal');
        continue;
      }
      if (operation.kind === 'assign' ? operation.requestId !== this.requestId || amounts.size !== (this.initialQuantity ?? this.quantity) : !event || JSON.stringify([...amounts.keys()].sort()) !== JSON.stringify([...event.shopTrouserColorIds].sort())) this.invalidate('trouserStockOperations', 'Inconsistent trouser assignment journal');
    }
    if (!this.deletedAt && selected.size !== seenColors.size) this.invalidate('trouserStockOperations', 'Missing trouser color allocations');
  } else if (this.trouserStockOperations?.length) this.invalidate('trouserStockOperations', 'Unexpected trouser stock journal');
  if (shopTrouser && (this.category !== 'trousers' || this.workType !== 'shop')) this.invalidate('shopTrouser', 'Shop trouser details require shop trouser work');
  if (((trouserClient || shopTrouser) && !TROUSER_TYPES.includes(this.trouserType)) || (!trouserClient && !shopTrouser && this.trouserType !== undefined)) this.invalidate("trouserType", "Trouser type must match trouser work");
  if ((this.workType === "client" && !["sfifa", "trousers", "brim"].includes(this.category) && !linked && !this.deletedAt) || (linked && this.workType !== "client")) this.invalidate("tailoring", "Client work must reference a matching tailoring order");
  if (this.garmentType !== undefined && ((this.category !== "machine" && !this.shopFlow) || this.workType === "client")) this.invalidate("garmentType", "Shop garment type must belong to machine work");
  // Preserve saved laundry history from before trousers became exclusive to their section.
  const historicalLaundryTrousers = !this.isNew && this.category === "mesbanto" && tailoringGarmentType(this.tailoring) === "trousers";
  if (linked && !historicalLaundryTrousers && !workerOrderGarmentTypes(this.category).includes(tailoringGarmentType(this.tailoring))) this.invalidate("tailoring", "Order kind does not match worker section");
  if (linked && trouserClient && this.tailoring.items.some(item => item.trouserType !== this.trouserType)) this.invalidate("trouserType", "Assigned trousers must have one matching style");
  if (linked && this.tailoring && (!this.tailoring.lineIds.length || this.tailoring.lineIds.length > 50 || (this.category !== "sfifa" && this.tailoring.lineIds.length !== this.quantity) || new Set(this.tailoring.lineIds).size !== this.tailoring.lineIds.length || this.tailoring.items.length !== this.tailoring.lineIds.length || this.tailoring.items.some(item => !this.tailoring.lineIds.includes(item.lineId)))) this.invalidate("tailoring", "Garments must match the assigned quantity");
  if ((this.category === "sfifa") !== Boolean(this.sfifa)) this.invalidate("sfifa", "Sfifa details must match the work section");
  let remaining = workQuantityUnits(this.initialQuantity ?? this.quantity, this.category), added = 0, completed = 0;
  if (this.additions.length && this.initialQuantity === undefined) this.invalidate("initialQuantity", "Missing initial quantity");
  const seen = new Set();
  const events = [...this.completions.map((event, index) => ({ event, sequence: event.sequence ?? index + 1, addition: false })), ...this.additions.map(event => ({ event, sequence: event.sequence, addition: true })), ...this.edits.map(event => ({ event, sequence: event.sequence, edit: true }))].sort((a, b) => a.sequence - b.sequence);
  for (const [index, { event, sequence, addition, edit }] of events.entries()) {
    const quantity = edit ? workQuantityUnits(event.after, this.category) - workQuantityUnits(event.before, this.category) : workQuantityUnits(event.quantity, this.category), after = workQuantityUnits(event.after, this.category), expected = remaining + (addition || edit ? quantity : -quantity);
    if (sequence !== index + 1 || workQuantityUnits(event.before, this.category) !== remaining || after !== expected || seen.has(event.requestId)) this.invalidate("completions", "Invalid work history");
    if (edit && completed > 0) this.invalidate('edits', 'Cannot edit completed work');
    if (addition || edit) added += quantity; else completed += quantity;
    remaining = after; seen.add(event.requestId);
  }
  if (workQuantityUnits(this.quantity, this.category) !== workQuantityUnits(this.initialQuantity ?? this.quantity, this.category) + added || workQuantityUnits(this.completedQuantity, this.category) !== completed || workQuantityUnits(this.completedQuantity, this.category) !== workQuantityUnits(this.quantity, this.category) - remaining) this.invalidate("completedQuantity", "Invalid work quantities");
});
schema.index({ idAdmin: 1, workerId: 1, category: 1, createdAt: -1, _id: -1 });
schema.index({ idAdmin: 1, shopFlowPieceSlots: 1 }, { unique: true, partialFilterExpression: { shopFlowPieceSlots: { $type: 'array' } } });
schema.index({ idAdmin: 1, shopFlowSlot: 1 }, { unique: true, partialFilterExpression: { shopFlowSlot: { $type: 'string' } } });
schema.index({ idAdmin: 1, 'shopFlow.originId': 1 });
schema.index({ idAdmin: 1, requestId: 1 }, { unique: true });
schema.index({ idAdmin: 1, category: 1, "tailoring.orderId": 1, "tailoring.lineIds": 1 }, { unique: true, partialFilterExpression: { workType: "client", "tailoring.orderId": { $type: "objectId" } } });
export default mongoose.model("WorkerWork", schema);
