import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import Employee from '../BackEnd/models/EmployeModele.js';
import Credit from '../BackEnd/models/userCidit.js';
import { customerLinksFixture } from './helpers/customerLinksFixture.js';
import { owner, otherOwner, employeeId, productIds } from './helpers/creditCheckoutFixture.js';
import { validateFabricInvoice } from '../shared/fabricInvoices.js';
const admin = { id: owner, role: 'admin' }, staff = { id: employeeId, role: 'Employe', name: 'اسم مزوّر', idAdmin: otherOwner };
let server, base; const secret = process.env.JWT_SECRET;
before(async () => { process.env.JWT_SECRET = 'isolated-customer-links'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
async function request(path, body, actor = admin, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET) } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
const createCredit = (clientId, actor) => request('/usercridite/add', { clientId: String(clientId), Total: 9999, Paye: 9999, createdBy: { name: 'مزوّر' } }, actor);
const clientInput = (account, patch) => ({ creditUserId: String(account._id), type: 'person', name: account.name, phone: account.phone || '0677777777', address: '', cin: account.cin || '', ...patch });
const checkout = (client, patch) => ({ requestId: randomUUID(), clientId: String(client._id), cart: [{ id: productIds[0], qty: 1 }], amountPaid: 100, ...patch });
const invoice = (f, client = f.client, patch) => ({ requestId: randomUUID(), paymentMode: 'credit', clientId: String(client._id), amountPaid: 20, lines: [{ fabricId: String(f.first._id), colorId: String(f.first.colors[0]._id), pieceId: String(f.first.colors[0].pieces[0]._id), meters: 2, pricingMode: 'retail', expectedUnitPrice: 30 }], ...patch });
function permissions(f, modules, operations) { const employee = f.rows(Employee).find(row => String(row._id) === employeeId); employee.moduleAccess = modules; employee.operationPermissions = operations; return employee; }

test('a credit customer can become a linked client without losing the existing ledger, and repeated imports reuse it', async t => {
  const f = customerLinksFixture(t), before = JSON.stringify(f.account().produit), body = clientInput(f.account());
  const result = await request('/clients', body); assert.equal(result.status, 201, JSON.stringify(result.data));
  assert.equal(result.data.creditUserId, String(f.customer._id)); assert.equal(result.data.creditRemainingAmount, 200);
  assert.equal(String(f.account().clientId), result.data._id); assert.equal(f.account().Total, 300); assert.equal(f.account().Paye, 100); assert.equal(JSON.stringify(f.account().produit), before);
  const again = await request('/clients', body); assert.equal(again.data._id, result.data._id); assert.equal(f.clients.length, 2); assert.equal(f.accounts().length, 2);
  const update = await request('/clients/' + result.data._id, { ...result.data, name: 'الاسم المحدّث' }, admin, 'PUT'); assert.equal(update.status, 200); assert.equal(update.data.address, '');
});
test('importing an account already linked to a client reuses that client and does not overwrite its profile', async t => {
  const f = customerLinksFixture(t); f.account().clientId = f.client._id;
  const result = await request('/clients', clientInput(f.account(), { name: 'لا يستبدل الاسم' }));
  assert.equal(result.status, 201); assert.equal(result.data._id, String(f.client._id)); assert.equal(result.data.name, f.client.name); assert.equal(f.clients.length, 1);
});
test('a unique legacy phone/CIN match links existing records in either direction', async t => {
  const f = customerLinksFixture(t); f.client.phone = '+212612345678';
  const result = await createCredit(f.client._id); assert.equal(result.status, 201, JSON.stringify(result.data)); assert.equal(result.data.user._id, String(f.customer._id));
  assert.equal(f.account().Total, 300); assert.equal(f.account().Paye, 100); assert.equal(String(f.account().clientId), String(f.client._id)); assert.equal(f.accounts().length, 2);
  const imported = await request('/clients', clientInput(f.account())); assert.equal(imported.data._id, String(f.client._id)); assert.equal(f.clients.length, 1);
});
test('creating a credit account from a registered client is idempotent and uses trusted employee attribution', async t => {
  const f = customerLinksFixture(t); permissions(f, ['credit'], { credit: ['add'] });
  const responses = await Promise.all([createCredit(f.client._id, staff), createCredit(f.client._id, staff)]);
  assert.ok(responses.every(row => row.status === 201), JSON.stringify(responses)); assert.equal(f.accounts().length, 3);
  const account = f.accounts().find(row => String(row.clientId) === String(f.client._id));
  assert.equal(account.Total, 0); assert.equal(account.Paye, 0); assert.equal(account.name, f.client.name); assert.equal(account.createdBy.name, f.rows(Employee)[0].name); assert.equal(String(account.createdBy.id), employeeId);
});
test('manual additions remain supported, and source IDs cannot import records from another shop', async t => {
  const f = customerLinksFixture(t), foreign = f.seedClient({ idAdmin: otherOwner });
  assert.equal((await createCredit(foreign._id)).status, 404);
  assert.equal((await request('/clients', clientInput(f.foreignCustomer))).status, 404);
  assert.equal((await request('/clients', { type: 'person', name: 'إدخال يدوي', phone: '0677777777', address: 'الدار البيضاء' })).status, 201);
  assert.equal((await request('/usercridite/add', { name: 'حساب يدوي', phone: '0688888888' })).status, 201);
  assert.equal((await createCredit('invalid')).status, 400);
});
test('ambiguous legacy identities are rejected without merging any balances', async t => {
  const f = customerLinksFixture(t); f.client.phone = f.customer.phone;
  f.seed(Credit, { idUser: owner, name: 'هاتف مكرر', phone: f.customer.phone, Total: 800 });
  const before = f.accounts().map(row => row.Total), result = await createCredit(f.client._id);
  assert.equal(result.status, 409); assert.equal(result.data.message, 'customerLinkAmbiguous'); assert.deepEqual(f.accounts().map(row => row.Total), before);
});
test('cashier credit sales create one linked account, debt, payment and stock deduction across retries', async t => {
  const f = customerLinksFixture(t); permissions(f, ['cashier', 'credit'], { cashier: ['creditSale'], credit: ['add', 'addDebt', 'payment'] });
  const body = checkout(f.client), first = await request('/addVentes/credit', body, staff); assert.equal(first.status, 201, JSON.stringify(first.data));
  assert.equal(first.data.creditUser.summary.remaining, 300); assert.equal(first.data.facture.nameEmp, f.rows(Employee)[0].name);
  assert.equal((await request('/addVentes/credit', body, staff)).status, 201);
  const account = f.accounts().find(row => String(row.clientId) === String(f.client._id)); assert.equal(account.Total, 400); assert.equal(account.Paye, 100); assert.equal(account.creditInvoices.length, 1); assert.equal(account.paymentHistory.length, 1); assert.equal(f.products()[0].quantite, 9);
});
test('cashier chooses the existing linked credit ledger even after the client phone changes', async t => {
  const f = customerLinksFixture(t); f.account().clientId = f.client._id;
  const result = await request('/addVentes/credit', checkout(f.client)); assert.equal(result.status, 201);
  assert.equal(result.data.creditUser._id, String(f.customer._id)); assert.equal(f.account().Total, 700); assert.equal(f.account().Paye, 200); assert.equal(f.account().produit[0].id, 'OLD'); assert.equal(f.accounts().length, 2);
});
test('invalid stock, overpayment and competing customer sources do not create accounts or write money', async t => {
  const f = customerLinksFixture(t);
  for (const patch of [{ amountPaid: 401 }, { cart: [{ id: productIds[0], qty: 11 }] }, { customerId: String(f.customer._id) }, { newCustomer: { name: 'متعارض' } }]) assert.ok([400, 409].includes((await request('/addVentes/credit', checkout(f.client, patch))).status));
  assert.equal(f.accounts().length, 2); assert.equal(f.products()[0].quantite, 10); assert.equal(f.operations().length, 0);
});
for (const path of ['/fabrics/credit-sales', '/fabrics/invoices']) test(path + ' accepts a registered client, reuses their account and records profit/debt exactly once', async t => {
  const f = customerLinksFixture(t), body = invoice(f), result = await request(path, body, staff);
  assert.equal(result.status, 201, JSON.stringify(result.data)); assert.equal(result.data.invoice.total, 60); assert.equal(result.data.invoice.remaining, 40);
  assert.equal((await request(path, body, staff)).status, 201);
  const account = f.accounts().find(row => String(row.clientId) === String(f.client._id)); assert.equal(account.Total, 60); assert.equal(account.Paye, 20); assert.equal(account.creditInvoices.length, 1); assert.equal(account.createdBy.name, f.rows(Employee)[0].name);
  assert.equal(f.fabrics()[0].colors[0].pieces[0].meters, 28); assert.equal(f.fabrics()[0].movements.length, 1);
  const profits = await request('/fabrics/profits'); assert.equal(profits.data.summary.profitAmount, 30);
  const summary = await request('/clients'); assert.equal(summary.data.clients[0].creditRemainingAmount, 40);
});
test('fabric sale validation rejects mixed sources and stale prices without creating an account', async t => {
  const f = customerLinksFixture(t);
  assert.throws(() => validateFabricInvoice(invoice(f, f.client, { customerId: String(f.customer._id) })), /invalidInvoiceCustomer/);
  const body = invoice(f); body.lines[0].expectedUnitPrice = 1;
  assert.equal((await request('/fabrics/invoices', body)).status, 409); assert.equal(f.accounts().length, 2); assert.equal(f.invoices().length, 0);
});
test('employee sales reuse linked accounts without add permission but cannot silently create new accounts', async t => {
  const f = customerLinksFixture(t); permissions(f, ['cashier', 'fabrics', 'credit'], { cashier: ['creditSale'], fabrics: ['sell', 'creditSale', 'addInvoice'], credit: ['addDebt'] });
  assert.equal((await request('/addVentes/credit', checkout(f.client, { amountPaid: 0 }), staff)).status, 403);
  assert.equal((await request('/fabrics/credit-sales', invoice(f, f.client, { amountPaid: 0 }), staff)).status, 403);
  assert.equal(f.accounts().length, 2); f.account().clientId = f.client._id;
  assert.equal((await request('/addVentes/credit', checkout(f.client, { amountPaid: 0 }), staff)).status, 201);
  assert.equal((await request('/fabrics/credit-sales', invoice(f, f.client, { amountPaid: 0 }), staff)).status, 201);
  assert.equal((await createCredit(f.client._id, staff)).status, 403);
});
test('scoped identity selectors work with the owning operation and expose no debt history', async t => {
  const f = customerLinksFixture(t); permissions(f, ['clients'], { clients: ['add'] });
  const path = '/customer-links?source=credit&context=clients', result = await request(path, undefined, staff);
  assert.equal(result.status, 200); assert.equal(result.data.rows.length, 1); assert.doesNotMatch(JSON.stringify(result.data), /Total|Paye|produit|paymentHistory|creditInvoices|محل آخر/);
  assert.equal((await request('/usercridite/get', undefined, staff)).status, 403);
  assert.equal((await request('/customer-links?source=client&context=credit', undefined, staff)).status, 403);
  permissions(f, ['credit'], { credit: ['add'] }); assert.equal((await request('/customer-links?source=client&context=credit', undefined, staff)).status, 200);
  assert.equal((await request(path, undefined, staff)).status, 403);
  assert.equal((await request(path, undefined, null)).status, 401);
});
test('credit-only employee can add a linked client and client-only employee can import a credit holder', async t => {
  const f = customerLinksFixture(t); permissions(f, ['clients'], { clients: ['add'] });
  const imported = await request('/clients', clientInput(f.customer), staff); assert.equal(imported.status, 201); assert.equal(String(f.clients.at(-1).createdBy), employeeId);
  permissions(f, ['credit'], { credit: ['add'] });
  assert.equal((await createCredit(f.client._id, staff)).status, 201);
  assert.equal((await request('/customer-debt?kind=client&id=' + f.client._id, undefined, staff)).status, 200);
});
test('ambiguous imports do not leave a new client behind or alter either credit ledger', async t => {
  const f = customerLinksFixture(t);
  f.seed(Credit, { idUser: owner, name: 'هوية مكررة', phone: f.customer.phone, Total: 800 });
  const result = await request('/clients', clientInput(f.customer));
  assert.equal(result.status, 409); assert.equal(result.data.message, 'customerLinkAmbiguous'); assert.equal(f.clients.length, 1); assert.equal(f.account().Total, 300);
});
test('import cannot replace a client’s explicit credit link with a different legacy account', async t => {
  const f = customerLinksFixture(t); f.client.phone = f.customer.phone;
  f.seed(Credit, { idUser: owner, clientId: f.client._id, name: 'حساب مرتبط', Total: 800 });
  const result = await request('/clients', clientInput(f.customer));
  assert.equal(result.status, 409); assert.equal(result.data.message, 'customerLinkConflict'); assert.equal(f.clients.length, 1); assert.equal(f.account().clientId, undefined);
});
