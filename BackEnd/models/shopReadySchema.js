import mongoose from 'mongoose';
export const shopReadySchema = new mongoose.Schema({
  sourceKey: { type: String, required: true }, originId: { type: mongoose.Schema.Types.ObjectId, required: true },
  lineId: { type: String, required: true }, garmentType: { type: String, enum: ['djellaba','trousers'], required: true },
  pieceNumber: Number, productName: String, fabricType: String, fabricColor: String, fabricReference: String, colorNumber: String,
  meters: Number, size: String, modelNumber: Number, length: Number, trouserType: String,
  sfifaWidth: String, sfifaFamily: String, sfifaCode: Number, sfifaStyle: String,
  stageWorkIds: [String], completedAt: Date, addedAt: { type: Date, required: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, required: true }, addedByName: String,
  fingerprint: { type: String, required: true }, archivedAt: { type: Date, default: undefined },
}, { _id: false });
