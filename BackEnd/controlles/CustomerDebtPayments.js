import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import Admin from '../models/AdminModel.js';
import Employee from '../models/EmployeModele.js';
import Client from '../models/Client.js';
import Credit from '../models/userCidit.js';
import Order from '../models/TailoringOrder.js';
import { canCheckCustomerDebt, customerDebtAccounts, creditAccountRemaining } from '../../shared/customerDebt.js';
import { clientPhoneKey } from '../../shared/tailoringCredit.js';
import { canEmployeeOperation } from '../../shared/employeeOperations.js';
import { creditInvoiceBalances } from '../../shared/creditInvoiceBalances.js';
import { tailoringMoneyCents } from '../../shared/tailoring.js';
import { customerDebtPaymentPlan } from '../../shared/customerDebtPayments.js';
import { mutateCredit, creditReceipt } from './UserCridite.js';
import { creditDocument } from '../../shared/creditDocuments.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const cents = value => Math.round(Number(value || 0) * 100);
const audience = 'atwabe-customer-debt-payment';
async function access(req) {
  const role = req.user?.role;
  if (!['admin', 'Employe'].includes(role)) throw fail('forbidden', 403);
  const user = await (role === 'admin' ? Admin : Employee).findById(req.user.id);
  if (!user || user.role !== role || role === 'Employe' && user.isActive !== true || !canEmployeeOperation(role, user, 'credit', 'payment')) throw fail('forbidden', 403);
  const owner = role === 'admin' ? user._id : user.idAdmin;
  if (!mongoose.isObjectIdOrHexString(owner)) throw fail('forbidden', 403);
  return { owner: String(owner), actor: { id: String(user._id), name: user.name || '', role }, user };
}
async function targetData(kind, id, owner) {
  if (!['client', 'credit', 'order'].includes(kind) || typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw fail('invalidCustomerDebtTarget');
  const Model = kind === 'client' ? Client : kind === 'credit' ? Credit : Order;
  const identity = await Model.findOne({ _id: id, [kind === 'credit' ? 'idUser' : 'idAdmin']: owner });
  if (!identity) throw fail('customerDebtTargetUnavailable', 404);
  const [clients, accounts] = await Promise.all([Client.find({ idAdmin: owner }), Credit.find({ idUser: owner })]);
  const matches = customerDebtAccounts({ identity, clientId: kind === 'client' ? identity._id : identity.clientId, accountId: kind === 'credit' ? identity._id : undefined, clients, accounts });
  // Name/contact matching is useful for a warning, but not enough to collect
  // money when several client identities share those details.
  if (kind !== 'client' && !identity.clientId && clients.filter(row => clientPhoneKey(identity.phone).length >= 6 && clientPhoneKey(row.phone) === clientPhoneKey(identity.phone) || String(identity.cin || '').trim() && String(row.cin || '').trim().toUpperCase() === String(identity.cin).trim().toUpperCase()).length > 1) throw fail('customerDebtAmbiguous', 409);
  return { identity, accounts: matches };
}
function accountQuote(account, excludedOrderId) {
  const balances = creditInvoiceBalances(account);
  const excluded = new Set((account.produit || []).filter(line => excludedOrderId && String(line.tailoringOrderId) === excludedOrderId).map(line => line.invoiceId || 'legacy:' + line.id));
  const debts = [...balances].filter(([id, balance]) => !excluded.has(id) && balance.remaining > 0).map(([invoiceId, balance]) => ({ invoiceId, remainingAmount: balance.remaining }));
  const allocated = [...balances.values()].reduce((sum, balance) => sum + cents(balance.remaining), 0);
  const legacy = Math.max(0, cents(creditAccountRemaining(account)) - allocated);
  if (legacy) debts.push({ invoiceId: 'account:' + String(account._id), remainingAmount: legacy / 100 });
  return { accountId: String(account._id), name: account.name, debts };
}
export async function customerDebtPaymentOptions(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { owner, actor, user } = await access(req), { kind, id } = req.query;
    if (!canCheckCustomerDebt(actor.role, user, kind)) throw fail('forbidden', 403);
    const target = await targetData(kind, id, owner);
    const accounts = target.accounts.map(row => accountQuote(row, kind === 'order' ? id : undefined)).filter(row => row.debts.length);
    const remainingAmount = accounts.reduce((sum, row) => sum + row.debts.reduce((n, debt) => n + cents(debt.remainingAmount), 0), 0) / 100;
    const quote = jwt.sign({ owner, actorId: actor.id, kind, id, accounts }, process.env.JWT_SECRET, { audience });
    res.json({ quote, remainingAmount, accounts: accounts.map(row => ({ accountId: row.accountId, name: row.name, remainingAmount: row.debts.reduce((sum, debt) => sum + cents(debt.remainingAmount), 0) / 100 })), excludesCurrentOrder: kind === 'order' });
  } catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'customerDebtFailed' }); }
}
export async function payCustomerDebt(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { owner, actor } = await access(req), { quote, amount, requestId } = req.body || {};
    if (typeof quote !== 'string' || quote.length > 300000 || typeof requestId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId)) throw fail('customerDebtInvalidRequest');
    let signed;
    try { signed = jwt.verify(quote, process.env.JWT_SECRET, { audience, algorithms: ['HS256'] }); } catch { throw fail('customerDebtInvalidRequest'); }
    if (signed.owner !== owner || signed.actorId !== actor.id) throw fail('forbidden', 403);
    let plan;
    try { plan = customerDebtPaymentPlan(signed.accounts, amount); } catch (error) { throw fail(error.message); }
    const fingerprint = createHash('sha256').update(JSON.stringify({ quote, amount: tailoringMoneyCents(amount), actorId: actor.id })).digest('hex');
    const documents = [];
    // Each account commits its allocation, total and receipt atomically.
    // A retry resumes accounts already committed without collecting twice.
    for (const entry of plan) {
      const result = await mutateCredit(entry.accountId, owner, user => {
        const previous = user.paymentHistory.find(row => row.requestId === requestId.toLowerCase());
        if (previous) {
          if (previous.requestFingerprint !== fingerprint || String(previous.actor?.id) !== actor.id) throw fail('customerDebtRequestConflict', 409);
          return { unchanged: true, payment: previous };
        }
        if (user.creditInvoices.some(row => row.requestId === requestId.toLowerCase())) throw fail('customerDebtRequestConflict', 409);
        const balances = creditInvoiceBalances(user);
        if (cents(creditAccountRemaining(user)) < cents(entry.amount) || entry.allocations.some(row => cents(row.amount) > cents(balances.get(row.invoiceId)?.remaining))) throw fail('customerDebtBalanceChanged', 409);
        const payment = creditReceipt(user, entry.amount, { paidBefore: user.Paye, date: new Date(), source: 'payment', actor, note: 'تسديد دين سابق', requestId: requestId.toLowerCase(), fingerprint });
        payment.allocations = entry.allocations;
        user.Paye = (cents(user.Paye) + cents(entry.amount)) / 100;
        user.paymentHistory.push(payment);
        return { payment: user.paymentHistory.at(-1) };
      });
      documents.push({ accountId: entry.accountId, document: creditDocument(result.user, { kind: 'payment', payment: result.payment }) });
    }
    return res.json({ amount: tailoringMoneyCents(amount) / 100, documents });
  } catch (error) { return res.status(error.status || 500).json({ message: error.status ? error.message : 'customerDebtPaymentFailed' }); }
}
