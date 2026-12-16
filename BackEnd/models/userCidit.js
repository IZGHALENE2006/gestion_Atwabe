import { creditActorSchema } from "./creditActor.js";
import mongoose from "mongoose";
import { creditRound } from "../../shared/creditDocuments.js";
const requestFields = { requestId: { type: String, default: undefined }, requestFingerprint: { type: String, default: undefined } };
const customerSchema = new mongoose.Schema({ name: String, phone: String, cin: String }, { _id: false });
const profileSchema = new mongoose.Schema({ name: String, phone: String, cin: String, email: String }, { _id: false });
const moneyField = { type: Number, required: true, min: 0 };
const signedMoneyField = { type: Number, required: true };
const balanceSchema = new mongoose.Schema({ version: { type: Number, enum: [2], default: undefined }, total: moneyField, paidBefore: moneyField, paidAfter: moneyField, remainingBefore: signedMoneyField, remainingAfter: signedMoneyField, customer: { type: customerSchema, required: true } }, { _id: false });

const CreditProductSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      default: () =>
        new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase(),
    },
    actor: { type: creditActorSchema, default: undefined },
    invoiceId: { type: String, default: undefined },
    batchId: String, batchNumber: Number,
    unit: { type: String, enum: ['piece', 'meter'] },
    fabricInvoiceId: mongoose.Schema.Types.ObjectId,
    tailoringOrderId: mongoose.Schema.Types.ObjectId,
    productId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
    lineTotal: { type: Number, min: 0, default: undefined },
    discountAmount: { type: Number, min: 0, default: undefined },
    nom: {
      type: String,
      required: true,
      trim: true,
    },
    prix: {
      type: Number,
      required: true,
      min: 0,
    },
    Paiement: {
      type: Number,
      default: 0,
      min: 0,
    },
    Quantite: {
      type: Number,
      default: 1,
      min: 0.001,
      validate: function (value) { return this.unit === 'meter' || value >= 1; },
    },
    Date: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const allocationSchema = new mongoose.Schema({ invoiceId: { type: String, required: true }, amount: { type: Number, required: true, min: 0.01 } }, { _id: false });
const PaymentSchema = new mongoose.Schema(
  {
    id: { type: String, default: undefined },
    actor: { type: creditActorSchema, default: undefined },
    ...requestFields,
    allocations: { type: [allocationSchema], default: undefined },
    source: { type: String, enum: ["initial", "payment"], default: undefined },
    invoiceId: { type: String, default: undefined },
    balanceSnapshot: { type: balanceSchema, default: undefined },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
    Date: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

PaymentSchema.pre("validate", function () {
  const b = this.balanceSnapshot;
  if (this.allocations?.length && (new Set(this.allocations.map(row => row.invoiceId)).size !== this.allocations.length || Math.round(this.allocations.reduce((sum, row) => sum + Math.round(row.amount * 100), 0)) !== Math.round(this.amount * 100))) this.invalidate('allocations', 'Invalid payment allocation');
  const remaining = paid => creditRound(b.version === 2 ? b.total - paid : Math.max(b.total - paid, 0));
  if (b && (creditRound(b.paidBefore + this.amount) !== creditRound(b.paidAfter) || remaining(b.paidBefore) !== creditRound(b.remainingBefore) || remaining(b.paidAfter) !== creditRound(b.remainingAfter))) this.invalidate("balanceSnapshot", "Inconsistent payment receipt");
});
const invoiceSchema = new mongoose.Schema({ id: { type: String, required: true }, ...requestFields, actor: { type: creditActorSchema, default: undefined }, origin: { type: String, enum: ["manual", "cashier", "fabric", "tailoring"], default: undefined }, Date: { type: Date, required: true }, customer: { type: customerSchema, required: true }, line: { type: CreditProductSchema, default: undefined }, lines: { type: [CreditProductSchema], default: undefined }, total: moneyField, paid: moneyField, remaining: moneyField, cancelledAt: Date, cancelledBy: { type: creditActorSchema }, cancelledPaid: Number, refundedAmount: { type: Number, min: 0 } }, { _id: false });
invoiceSchema.pre("validate", function () { if (!this.line && !this.lines?.length) this.invalidate("lines", "Invoice purchases are required"); });

const UserCriditShema = new mongoose.Schema(
  {
    createdBy: { type: creditActorSchema, default: undefined },
    profileUpdates: { type: [new mongoose.Schema({ id: { type: String, required: true }, date: { type: Date, required: true }, actor: { type: creditActorSchema, required: true }, before: { type: profileSchema, required: true }, after: { type: profileSchema, required: true } }, { _id: false })], default: [] },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    idUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    cin: {
      type: String,
      default: "",
      trim: true,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
    },
    email: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },
    Qauntite: {
      type: Number,
      default: 0,
      min: 0,
    },
    Total: {
      type: Number,
      default: 0,
      min: 0,
    },
    Paye: {
      type: Number,
      default: 0,
      min: 0,
    },
    Date: {
      type: Date,
      default: Date.now,
    },
    produit: {
      type: [CreditProductSchema],
      default: [],
    },
    creditInvoices: { type: [invoiceSchema], default: [] },
    paymentHistory: {
      type: [PaymentSchema],
      default: [],
    },
  },
  { timestamps: true, optimisticConcurrency: true }
);

UserCriditShema.index({ idUser: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: "objectId" } } });
const UserCriditModele = mongoose.model("UserCridit", UserCriditShema);
export default UserCriditModele;
