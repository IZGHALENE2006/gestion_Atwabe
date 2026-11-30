import { importCreditClient } from '../utils/customerLinks.js';
import { moduleOperationPermissions } from "../../shared/employeePermissions.js";
import { clientCreditSummaries } from '../utils/tailoringCredit.js';
import { clientTailoringSummaries } from '../utils/tailoringClients.js';
import mongoose from "mongoose";
import AdminModel from "../models/AdminModel.js";
import EmployeModel from "../models/EmployeModele.js";
import Client from "../models/Client.js";
import { validateClient } from "../../shared/clients.js";

const fail = (message, status) => Object.assign(new Error(message), { status });
async function accessFor(req, action) {
  if (!["admin", "Employe"].includes(req.user?.role)) throw fail("forbidden", 403);
  const admin = req.user.role === "admin";
  const actor = await (admin ? AdminModel : EmployeModel).findById(req.user.id).select("_id idAdmin isActive action moduleAccess operationPermissions");
  if (!actor || (!admin && !actor.isActive)) throw fail("forbidden", 403);
  const idAdmin = admin ? actor._id : actor.idAdmin;
  if (!mongoose.isValidObjectId(idAdmin)) throw fail("forbidden", 403);
  const permissions = moduleOperationPermissions(req.user.role, actor, 'clients');
  if (action && !(Array.isArray(action) ? action.some(key => permissions[key]) : permissions[action])) throw fail("forbidden", 403);
  return { idAdmin, createdBy: actor._id, permissions };
}

function sendError(res, error, fallback) {
  if (error.message === "invalidClient") return res.status(400).json({ message: "invalidClient", fields: error.fields });
  return res.status(error.status || 500).json({ message: error.status ? error.message : fallback });
}

export async function listClients(req, res) {
  try {
    const { idAdmin, permissions } = await accessFor(req);
    const clients = await Client.find({ idAdmin }).sort({ name: 1, _id: 1 }).lean();
    res.json({ clients: await clientTailoringSummaries(await clientCreditSummaries(clients, idAdmin), idAdmin), permissions });
  } catch (error) { sendError(res, error, "loadFailed"); }
}

export async function addClient(req, res) {
  try {
    const { idAdmin, createdBy } = await accessFor(req, "add");
    const creditUserId = req.body?.creditUserId;
    const input = validateClient(req.body, { allowMissingAddress: Boolean(creditUserId) });
    const client = creditUserId ? await importCreditClient(creditUserId, input, idAdmin, createdBy) : await Client.create({ ...input, idAdmin, createdBy });
    res.status(201).json(creditUserId ? (await clientCreditSummaries([client], idAdmin))[0] : client);
  } catch (error) { sendError(res, error, "saveFailed"); }
}

export async function updateClient(req, res) {
  try {
    const { idAdmin } = await accessFor(req, "update");
    if (!mongoose.isObjectIdOrHexString(req.params.id)) throw fail("notFound", 404);
    const existing = await Client.findOne({ _id: req.params.id, idAdmin });
    if (!existing) throw fail("notFound", 404);
    const input = validateClient(req.body, { allowMissingAddress: Boolean(existing.createdFromTailoringOrderId || existing.createdFromCreditAccountId) });
    let client;
    if (existing.createdFromTailoringOrderId || existing.createdFromCreditAccountId) { existing.set(input); client = await existing.save(); }
    else client = await Client.findOneAndUpdate({ _id: req.params.id, idAdmin }, { $set: input }, { new: true, runValidators: true });
    if (!client) throw fail("notFound", 404);
    res.json(client);
  } catch (error) { sendError(res, error, "saveFailed"); }
}
