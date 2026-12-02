import mongoose from 'mongoose';
import { sfifaQuantityUnits } from '../../shared/sfifaStock.js';
const meter = () => ({ type: Number, required: true, min: 0, validate: value => sfifaQuantityUnits(value) !== null });
export const workerSfifaUseSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true }, lineId: { type: String, required: true, match: /^[a-f\d]{24}$/ },
  clientName: { type: String, default: '' }, meters: meter(), settledMeters: meter(), date: { type: Date, required: true },
}, { _id: false });
export const workerSfifaUsageHistorySchema = new mongoose.Schema({
  operationId: { type: String, required: true }, kind: { type: String, enum: ['reserve', 'return', 'rollback'], required: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true }, lineId: { type: String, required: true }, clientName: { type: String, default: '' },
  before: meter(), after: meter(), stockDelta: { type: Number, required: true }, date: { type: Date, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, required: true }, actorName: { type: String, default: '' },
}, { _id: false });
