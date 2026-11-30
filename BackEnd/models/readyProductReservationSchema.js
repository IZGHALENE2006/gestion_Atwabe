import mongoose from 'mongoose';
export const readyProductReservationSchema = new mongoose.Schema({
  sourceKey: { type: String, required: true }, fingerprint: { type: String, required: true },
  categoryId: { type: String, required: true }, cost: { type: Number, required: true },
  salePrice: { type: Number, required: true }, wholesalePrice: { type: Number, default: null },
  addedAt: { type: Date, required: true }, addedBy: { type: mongoose.Schema.Types.ObjectId, required: true }, addedByName: String,
}, { _id: false });
