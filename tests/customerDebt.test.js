import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import Credit from '../BackEnd/models/userCidit.js';
import Employee from '../BackEnd/models/EmployeModele.js';
import { customerDebtSummary, creditAccountRemaining, canCheckCustomerDebt } from '../shared/customerDebt.js';
import { employeeCanRequest } from '../shared/employeeRequestPermissions.js';
import { customerDebtFixture, owner, otherOwner, employeeId } from './helpers/customerDebtFixture.js';

const admin = { id: owner, role: 'admin' }, staff = { id: employeeId, role: 'Employe' };
let server, base; const originalSecret = process.env.JWT_SECRET;
before(async () => { process.env.JWT_SECRET = 'isolated-customer-debt'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (originalSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = originalSecret; });
async function request(path, actor = admin, method = 'GET') {
  const res = await fetch(base + path, { method, headers: actor ? { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET) } : {} });
  return { status: res.status, data: (res.headers.get('content-type') || '').includes('json') ? await res.json() : null, cache: res.headers.get('cache-control') };
}
const check = (kind, id, actor) => request('/customer-debt?' + new URLSearchParams({ kind, id }), actor);
function staffPermissions(f, modules, operations) { const row = f.rows(Employee).find(row => String(row._id) === employeeId); row.moduleAccess = modules; row.operationPermissions = operations; return row; }

test('balance calculation supports legacy debts, decimals, repayments and overpaid accounts without offsetting another debt', () => {
  assert.equal(creditAccountRemaining({ Total: 500, Paye: 200 }), 300);
  assert.equal(creditAccountRemaining({ Total: 0, Paye: 0, produit: [{ prix: 10.5, Quantite: 2, Paiement: 5 }, { prix: 999, Quantite: 1, lineTotal: 2.2, Paiement: 1.1 }] }), 17.1);
  assert.equal(creditAccountRemaining({ Total: 100, Paye: 150 }), 0);
  const data = customerDebtSummary({ identity: { phone: '0612345678' }, accounts: [{ phone: '+212612345678', Total: 100, Paye: 150 }, { phone: '0612345678', Total: 20.15, Paye: 10.05 }] });
  assert.equal(data.remainingAmount, 10.1); assert.equal(data.hasDebt, true);
});

test('a selected client sees current debts from explicit links and legacy accounts, without leaking ledger details', async t => {
  const f = customerDebtFixture(t);
  f.seed(Credit, { idUser: owner, phone: '00212612345678', name: 'أمينة', Total: 70, Paye: 20 });
  f.seed(Credit, { idUser: owner, phone: '0655555555', name: 'أمينة', Total: 900 });
  f.seed(Credit, { idUser: owner, clientId: f.clearClient._id, phone: f.client.phone, name: 'شخص آخر', Total: 800 });
  f.seed(Credit, { idUser: otherOwner, phone: f.client.phone, Total: 10000, name: 'محل آخر' });
  const result = await check('client', f.client._id); assert.equal(result.status, 200); assert.deepEqual(result.data, { remainingAmount: 250, hasDebt: true, ambiguous: true }); assert.equal(result.cache, 'no-store');
  assert.deepEqual(Object.keys(result.data).sort(), ['ambiguous', 'hasDebt', 'remainingAmount']);
  assert.equal((await check('credit', f.account()._id)).data.remainingAmount, 250);
});

test('reopening or changing a selection reads fresh balances after payments and clears a settled warning', async t => {
  const f = customerDebtFixture(t); assert.equal((await check('client', f.client._id)).data.remainingAmount, 200);
  f.account().Paye = 180; assert.equal((await check('client', f.client._id)).data.remainingAmount, 120);
  f.account().Paye = 300; assert.deepEqual((await check('client', f.client._id)).data, { remainingAmount: 0, hasDebt: false, ambiguous: false });
  assert.equal((await check('client', f.clearClient._id)).data.hasDebt, false);
});

test('delivery looks up the saved order owner for all garment types, including old orders without client IDs', async t => {
  const f = customerDebtFixture(t);
  for (const garmentType of ['djellaba', 'trousers', 'shirts', 'jabador', 'malakiya']) {
    const order = f.seedOrder({ garmentType, clientId: f.client._id }); assert.equal((await check('order', order._id)).data.remainingAmount, 200);
  }
  assert.equal((await check('order', f.legacyOrder._id)).data.remainingAmount, 200);
  const forged = await request('/customer-debt?' + new URLSearchParams({ kind: 'order', id: String(f.order._id), clientId: String(f.clearClient._id), phone: f.clearClient.phone, idAdmin: otherOwner }));
  assert.equal(forged.data.remainingAmount, 200);
  f.clients.splice(f.clients.indexOf(f.client), 1); assert.equal((await check('order', f.order._id)).data.remainingAmount, 200);
});

test('unlinked credit accounts are recognized directly and phone/CIN matching does not rely on customer names', async t => {
  const f = customerDebtFixture(t), bare = f.seed(Credit, { idUser: owner, name: 'دون هاتف', Total: 123, Paye: 23 });
  assert.equal((await check('credit', bare._id)).data.remainingAmount, 100);
  const client = f.seedClient({ name: 'اسم مكرر', phone: '0677777777', cin: 'AA123' });
  f.seed(Credit, { idUser: owner, name: 'اسم مختلف', cin: 'aa123', Total: 50 });
  assert.equal((await check('client', client._id)).data.remainingAmount, 50);
  assert.equal((await check('client', f.clearClient._id)).data.remainingAmount, 0);
});

test('authentication, current employee membership and shop isolation apply to every lookup kind', async t => {
  const f = customerDebtFixture(t);
  assert.equal((await check('client', f.client._id, null)).status, 401);
  for (const [kind, id] of [['client', f.foreignClient._id], ['credit', f.foreignCustomer._id], ['order', f.foreignOrder._id]]) assert.equal((await check(kind, id)).status, 404);
  assert.equal((await check('client', f.client._id, { id: '999999999999999999999999', role: 'admin' })).status, 403);
  assert.equal((await check('client', f.client._id, { ...admin, role: 'unknown' })).status, 403);
  const employee = staffPermissions(f, [], {}); assert.equal((await check('client', f.client._id, staff)).status, 403);
  employee.moduleAccess = ['tailoring']; employee.operationPermissions = { tailoring: ['deliver'] }; employee.isActive = false;
  assert.equal((await check('order', f.order._id, staff)).status, 403);
});

test('a tailoring employee can receive warnings while adding or delivering without access to the credit ledger', async t => {
  const f = customerDebtFixture(t), employee = staffPermissions(f, ['tailoring'], { tailoring: ['add'] });
  assert.equal((await check('client', f.client._id, staff)).status, 200); assert.equal((await check('order', f.order._id, staff)).status, 403); assert.equal((await check('credit', f.account()._id, staff)).status, 403);
  assert.equal((await request('/usercridite/get', staff)).status, 403);
  employee.operationPermissions = { tailoring: ['deliver'] }; assert.equal((await check('order', f.order._id, staff)).data.remainingAmount, 200);
  employee.operationPermissions = { tailoring: [] }; assert.equal((await check('order', f.order._id, staff)).status, 403);
});

test('fabric sales and invoice selectors receive balance-only access under their current module rights', async t => {
  const f = customerDebtFixture(t);
  staffPermissions(f, ['fabrics'], { fabrics: ['sell'] }); assert.equal((await check('client', f.client._id, staff)).data.remainingAmount, 200); assert.equal((await check('credit', f.account()._id, staff)).status, 403);
  staffPermissions(f, ['invoices'], { invoices: ['addInvoice'] }); assert.equal((await check('client', f.client._id, staff)).status, 200);
  staffPermissions(f, ['cashier', 'credit'], { cashier: ['creditSale'], credit: ['addDebt'] }); assert.equal((await check('credit', f.account()._id, staff)).data.remainingAmount, 200);
});

test('malformed identities and query objects fail safely; endpoint is read-only and database failures disclose no internals', async t => {
  const f = customerDebtFixture(t);
  for (const query of ['', '?kind=client&id=invalid', '?kind=invalid&id=' + f.client._id, '?kind=client&id[x]=1', '?kind=client&kind=order&id=' + f.client._id]) assert.equal((await request('/customer-debt' + query)).status, 400);
  assert.equal((await request('/customer-debt', admin, 'POST')).status, 404);
  f.controls.debtRead = true; const result = await check('client', f.client._id); assert.equal(result.status, 500); assert.deepEqual(result.data, { message: 'customerDebtFailed' });
  for (const mock of f.mocks.values()) assert.equal(mock.writes.mock.callCount(), 0);
});

test('the shared request gate grants only GET/HEAD access for users who can use an eligible selector or delivery', () => {
  const user = { moduleAccess: ['tailoring'], operationPermissions: { tailoring: ['deliver'] } };
  assert.equal(canCheckCustomerDebt('Employe', user, 'order'), true); assert.equal(canCheckCustomerDebt('Employe', user, 'credit'), false);
  assert.equal(employeeCanRequest(user, 'GET', '/customer-debt?kind=order&id=test'), true); assert.equal(employeeCanRequest(user, 'HEAD', '/customer-debt'), true);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(employeeCanRequest(user, method, '/customer-debt'), false);
  assert.equal(employeeCanRequest({ moduleAccess: [], operationPermissions: {} }, 'GET', '/customer-debt'), false);
});
