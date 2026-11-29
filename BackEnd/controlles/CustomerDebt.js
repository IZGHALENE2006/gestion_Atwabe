import mongoose from 'mongoose';
import Admin from '../models/AdminModel.js';
import Employee from '../models/EmployeModele.js';
import Client from '../models/Client.js';
import Credit from '../models/userCidit.js';
import Order from '../models/TailoringOrder.js';
import { canCheckCustomerDebt, customerDebtSummary } from '../../shared/customerDebt.js';

const fail = (message, status) => Object.assign(new Error(message), { status });
export async function getCustomerDebt(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { kind, id } = req.query;
    if (!['client', 'credit', 'order'].includes(kind) || typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw fail('invalidCustomerDebtTarget', 400);
    const role = req.user?.role;
    if (!['admin', 'Employe'].includes(role)) throw fail('forbidden', 403);
    const actor = await (role === 'admin' ? Admin : Employee).findById(req.user.id).select('_id role idAdmin isActive moduleAccess operationPermissions action');
    if (!actor || actor.role !== role || role === 'Employe' && actor.isActive !== true || !canCheckCustomerDebt(role, actor, kind)) throw fail('forbidden', 403);
    const owner = role === 'admin' ? actor._id : actor.idAdmin;
    if (!mongoose.isObjectIdOrHexString(owner)) throw fail('forbidden', 403);
    let identity, clientId, accountId;
    if (kind === 'client') {
      identity = await Client.findOne({ _id: id, idAdmin: owner }).select('_id phone cin').lean();
      clientId = identity?._id;
    } else if (kind === 'credit') {
      identity = await Credit.findOne({ _id: id, idUser: owner }).select('_id clientId phone cin').lean();
      clientId = identity?.clientId; accountId = identity?._id;
    } else {
      // Use the saved order owner, never a client/phone supplied by the browser.
      identity = await Order.findOne({ _id: id, idAdmin: owner }).select('_id clientId phone').lean();
      clientId = identity?.clientId;
    }
    if (!identity) throw fail('customerDebtTargetUnavailable', 404);
    const [clients, accounts] = await Promise.all([
      Client.find({ idAdmin: owner }).select('_id phone cin').lean(),
      Credit.find({ idUser: owner }).select('_id clientId phone cin Total Paye produit.prix produit.Quantite produit.lineTotal produit.Paiement').lean(),
    ]);
    return res.json(customerDebtSummary({ identity, clientId, accountId, clients, accounts }));
  } catch (error) { return res.status(error.status || 500).json({ message: error.status ? error.message : 'customerDebtFailed' }); }
}
