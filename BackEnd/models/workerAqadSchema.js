import mongoose from 'mongoose';
import { aqadQuantity } from '../../shared/workerAqad.js';
import { tailoringMoneyCents } from '../../shared/tailoring.js';
export const aqadColorQuantitySchema = new mongoose.Schema({
  colorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  quantity: { type: Number, required: true, validate: value => aqadQuantity(value) !== null },
}, { _id: false });
export const workerAqadSchema = new mongoose.Schema({
  fabricId: { type: mongoose.Schema.Types.ObjectId, required: true }, fabricType: { type: String, required: true, maxlength: 120 }, fabricReference: { type: String, default: '' },
  colors: { type: [new mongoose.Schema({ ...aqadColorQuantitySchema.obj, name: { type: String, required: true, maxlength: 120 }, number: { type: String, default: '' } }, { _id: false })], required: true },
  rateQuantity: { type: Number, required: true, validate: value => aqadQuantity(value) !== null },
  rateAmount: { type: Number, required: true, validate: value => tailoringMoneyCents(value) !== null },
}, { _id: false });
