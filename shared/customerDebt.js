import { canEmployeeOperation, employeeModules } from './employeeOperations.js';
import { clientPhoneKey } from './tailoringCredit.js';

export function canCheckCustomerDebt(role, user, kind) {
  if (!['client', 'credit', 'order'].includes(kind)) return false;
  if (role === 'admin') return true;
  if (role !== 'Employe') return false;
  const can = (module, operation) => canEmployeeOperation(role, user, module, operation);
  const modules = employeeModules(user);
  if (kind === 'order') return can('tailoring', 'deliver') || can('tailoring', 'payment');
  if (kind === 'client') return can('credit', 'add') || modules.some(key => ['clients', 'invoices', 'cashier'].includes(key)) || ['add', 'update', 'deliver'].some(key => can('tailoring', key)) || ['sell', 'addInvoice'].some(key => can('fabrics', key));
  return modules.includes('credit') || can('credit', 'addDebt') && (can('cashier', 'creditSale') || can('fabrics', 'sell') && can('fabrics', 'creditSale') || can('fabrics', 'addInvoice'));
}

const cents = value => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) : 0;
export function creditAccountRemaining(account) {
  const lines = Array.isArray(account.produit) ? account.produit : [];
  const total = cents(account.Total) || lines.reduce((sum, line) => sum + cents(line.lineTotal ?? Number(line.prix || 0) * Number(line.Quantite ?? 1)), 0);
  const paid = cents(account.Paye) || lines.reduce((sum, line) => sum + cents(line.Paiement), 0);
  return Math.max(0, total - paid) / 100;
}

function sameContact(a, b) {
  const phone = clientPhoneKey(a.phone), cin = String(a.cin || '').trim().toUpperCase();
  return Boolean(cin && cin === String(b.cin || '').trim().toUpperCase() || phone.length >= 6 && phone === clientPhoneKey(b.phone));
}

// Include explicit links and legacy unlinked accounts. A matching name alone
// never establishes identity; linked accounts of a different client stay out.
export function customerDebtAccounts({ identity, clientId, accountId, clients = [], accounts = [] }) {
  const candidates = clientId ? clients.filter(row => String(row._id) === String(clientId)) : clients.filter(row => sameContact(identity, row));
  const ids = new Set(clientId ? [String(clientId)] : candidates.map(row => String(row._id)));
  const contacts = [identity, ...candidates];
  const matches = accounts.filter(row => {
    if (String(row._id) === String(accountId || '')) return true;
    if (row.clientId) return ids.has(String(row.clientId));
    return contacts.some(contact => sameContact(contact, row));
  });
  return matches;
}

export function customerDebtSummary(input) {
  const { clients = [], clientId } = input;
  const candidates = clientId ? clients.filter(row => String(row._id) === String(clientId)) : clients.filter(row => sameContact(input.identity, row));
  const matches = customerDebtAccounts(input);
  const remainingAmount = matches.reduce((sum, row) => sum + cents(creditAccountRemaining(row)), 0) / 100;
  return { remainingAmount, hasDebt: remainingAmount > 0, ambiguous: matches.length > 1 || candidates.length > 1 };
}
