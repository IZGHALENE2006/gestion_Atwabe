import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import Credit from '../BackEnd/models/userCidit.js';
import Employee from '../BackEnd/models/EmployeModele.js';
import { customerDebtFixture, owner, otherOwner, employeeId } from './helpers/customerDebtFixture.js';
import { creditInvoiceBalances } from '../shared/creditInvoiceBalances.js';
import { customerDebtPaymentPlan, customerDebtPaymentSelection, normalizeCustomerDebtAmount } from '../shared/customerDebtPayments.js';
import app from '../BackEnd/app.js';
const admin = { id: owner, role: 'admin' }, staff = { id: employeeId, role: 'Employe' };
let server, base, previous;
before(async () => { previous = process.env.JWT_SECRET; process.env.JWT_SECRET = 'isolated-customer-debt-payments'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port + '/customer-debt'; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
async function request(path, body, actor = admin) {
  const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, data: await response.json() };
}
async function options(f, kind = 'client', actor = admin) {
  const id = kind === 'client' ? f.client._id : kind === 'credit' ? f.customer._id : f.order._id;
  const result = await request('/payment-options?kind=' + kind + '&id=' + id, undefined, actor); assert.equal(result.status, 200, JSON.stringify(result)); return result.data;
}
const pay = (quote, amount, requestId = randomUUID(), actor = admin) => request('/payments', { quote, amount, requestId }, actor);
test('allocation uses exact cents and rejects invalid or excessive amounts', () => {
  const accounts = [{ accountId: 'a', debts: [{ invoiceId: 'x', remainingAmount: 0.1 }, { invoiceId: 'y', remainingAmount: 0.2 }] }];
  assert.equal(customerDebtPaymentPlan(accounts, '0.30')[0].amount, 0.3);
  for (const amount of [0, -1, true, '1e2', '0.301', 0.31, NaN]) assert.throws(() => customerDebtPaymentPlan(accounts, amount));
});
test('optional settlement validates before creating a pending sale, accepts Arabic amounts and permits no other debt', () => {
  assert.equal(normalizeCustomerDebtAmount('١٧٥٠٫٥٠'), '1750.50');
  assert.deepEqual(customerDebtPaymentSelection({ checked: true, quote: 'snapshot', amount: '١٧٥٠٫٥٠', remainingAmount: 2000 }), { quote: 'snapshot', amount: 1750.5 });
  assert.equal(customerDebtPaymentSelection(null), null);
  assert.equal(customerDebtPaymentSelection({ checked: true, quote: 'snapshot', amount: '0', remainingAmount: 0 }), null);
  for (const [patch, code] of [[{ loading: true }, 'customerDebtOptionsLoading'], [{ error: true }, 'customerDebtOptionsFailed'], [{ amount: '2000.01' }, 'customerDebtInvalidAmount'], [{ amount: '' }, 'customerDebtInvalidAmount']]) {
    assert.throws(() => customerDebtPaymentSelection({ checked: true, quote: 'snapshot', amount: '100', remainingAmount: 2000, ...patch }), error => error.status === 400 && error.message === code);
  }
});
for (const kind of ['client', 'credit', 'order']) test(kind + ' can settle previous debt and produces an immutable actor-stamped receipt', async t => {
  const f = customerDebtFixture(t), quote = await options(f, kind);
  assert.equal(quote.remainingAmount, 200);
  const result = await pay(quote.quote, 50); assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(f.account().Paye, 150); assert.equal(result.data.documents[0].document.remaining, 150);
  assert.equal(result.data.documents[0].document.actor.name, 'صاحب المحل');
  const document = result.data.documents[0].document;
  f.account().name = 'اسم جديد'; f.account().Total += 100;
  const retry = await pay(quote.quote, 50, f.account().paymentHistory[0].requestId);
  assert.equal(retry.status, 200); assert.deepEqual(retry.data.documents[0].document, document);
});
test('a quote collected after a new sale settles only the old debt and never the new invoice', async t => {
  const f = customerDebtFixture(t), quote = await options(f);
  f.account().produit.push({ id: 'NEW', invoiceId: 'new-invoice', nom: 'فاتورة جديدة', prix: 100, Quantite: 1, Paiement: 0, Date: new Date('2000-01-01') });
  f.account().Total = 400;
  const result = await pay(quote.quote, 200); assert.equal(result.status, 200, JSON.stringify(result));
  const balances = creditInvoiceBalances(f.account()); assert.equal(balances.get('legacy:OLD').remaining, 0); assert.equal(balances.get('new-invoice').remaining, 100);
  assert.equal(result.data.documents[0].document.amount, 200); assert.equal(f.account().paymentHistory[0].allocations[0].invoiceId, 'legacy:OLD');
});
test('delivery excludes its existing credit invoice so 100 for the order plus 2000 for old debt stays separate', async t => {
  const f = customerDebtFixture(t);
  f.account().produit[0].prix = 2100; f.account().Total = 2200;
  f.account().produit.push({ id: 'CURRENT', invoiceId: 'current-order', tailoringOrderId: f.order._id, nom: 'الطلب الحالي', prix: 100, Quantite: 1, Paiement: 0 });
  const quote = await options(f, 'order'); assert.equal(quote.remainingAmount, 2000); assert.equal(quote.excludesCurrentOrder, true);
  const result = await pay(quote.quote, 2000); assert.equal(result.status, 200, JSON.stringify(result));
  const balances = creditInvoiceBalances(f.account()); assert.equal(balances.get('current-order').remaining, 100); assert.equal(balances.get('legacy:OLD').remaining, 0);
});
test('concurrent and lost-response retries never collect the same payment twice', async t => {
  const f = customerDebtFixture(t), quote = await options(f), id = randomUUID();
  f.controls.creditAfterSave = true;
  assert.equal((await pay(quote.quote, 80, id)).status, 500); assert.equal(f.account().Paye, 180);
  const results = await Promise.all([pay(quote.quote, 80, id), pay(quote.quote, 80, id)]);
  assert.ok(results.every(row => row.status === 200)); assert.equal(f.account().paymentHistory.length, 1); assert.equal(f.account().Paye, 180);
  assert.equal((await pay(quote.quote, 81, id)).status, 409);
});
test('a multi-account settlement resumes after partial failure without duplicating the first receipt', async t => {
  const f = customerDebtFixture(t), second = f.seed(Credit, { idUser: owner, name: 'حساب قديم ثان', phone: f.client.phone, Total: 100, Paye: 0, produit: [{ id: 'SECOND', nom: 'دين ثان', prix: 100, Quantite: 1 }] });
  const quote = await options(f); assert.equal(quote.remainingAmount, 300);
  const originalSave = Credit.prototype.save; let failSecond = true;
  t.mock.method(Credit.prototype, 'save', async function () { if (String(this._id) === String(second._id) && failSecond) throw Error('Isolated second account outage'); return originalSave.call(this); });
  const id = randomUUID(); assert.equal((await pay(quote.quote, 250, id)).status, 500); assert.equal(f.account().Paye, 300);
  failSecond = false; const result = await pay(quote.quote, 250, id); assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(f.account().paymentHistory.length, 1); assert.equal(f.accounts().find(row => String(row._id) === String(second._id)).Paye, 50);
  assert.equal(result.data.documents.length, 2);
});
test('changed balances, forged quotes, excessive and malformed payments cannot mutate money', async t => {
  const f = customerDebtFixture(t), quote = await options(f);
  for (const amount of [0, -5, true, 201, '10.001']) assert.equal((await pay(quote.quote, amount)).status, 400);
  assert.equal((await pay(quote.quote + 'x', 50)).status, 400);
  assert.equal((await pay(quote.quote, 50, 'bad')).status, 400);
  assert.equal((await pay(quote.quote, 50, randomUUID(), { id: otherOwner, role: 'admin' })).status, 403);
  f.account().Paye = 150; assert.equal((await pay(quote.quote, 200)).status, 409); assert.equal(f.account().Paye, 150); assert.equal(f.account().paymentHistory.length, 0);
});
test('employee payment permission is enforced live and the trusted employee name is on the receipt', async t => {
  const f = customerDebtFixture(t), employee = f.rows(Employee).find(row => String(row._id) === employeeId);
  Object.assign(employee, { moduleAccess: ['tailoring'], operationPermissions: { tailoring: ['deliver'] } });
  assert.equal((await request('/payment-options?kind=order&id=' + f.order._id, undefined, staff)).status, 403);
  Object.assign(employee, { moduleAccess: ['tailoring', 'credit'], operationPermissions: { tailoring: ['deliver'], credit: ['payment'] } });
  const quote = await options(f, 'order', staff), result = await pay(quote.quote, 50, randomUUID(), staff);
  assert.equal(result.status, 200, JSON.stringify(result)); assert.equal(result.data.documents[0].document.actor.name, 'خديجة');
  employee.operationPermissions.credit = [];
  assert.equal((await pay(quote.quote, 50, randomUUID(), staff)).status, 403);
});

test('a legacy total with no original purchase rows stays separate from a newly created invoice', async t => {
 const f=customerDebtFixture(t);f.account().produit=[];
 const quote=await options(f);assert.equal(quote.remainingAmount,200);
 f.account().produit.push({id:'NEW',invoiceId:'new-invoice',nom:'طلب جديد',prix:100,Quantite:1,Paiement:0,Date:new Date()});f.account().Total=400;
 const result=await pay(quote.quote,200);assert.equal(result.status,200,JSON.stringify(result));
 const balances=creditInvoiceBalances(f.account());assert.equal(balances.get('new-invoice').remaining,100);assert.equal(balances.get('account:'+f.account()._id).remaining,0);
});
test('a payment-only tailoring employee can settle prior debt from the order payment dialog', async t => {
 const f=customerDebtFixture(t),employee=f.rows(Employee).find(row=>String(row._id)===employeeId);
 Object.assign(employee,{moduleAccess:['tailoring','credit'],operationPermissions:{tailoring:['payment'],credit:['payment']}});
 const quote=await options(f,'order',staff);assert.equal((await pay(quote.quote,50,randomUUID(),staff)).status,200);
});

test('ambiguous legacy phone identities can show a reminder but cannot collect money from the wrong client', async t => {
 const f=customerDebtFixture(t);f.account().clientId=undefined;f.seedClient({name:'زبون آخر بالهاتف نفسه'});
 const result=await request('/payment-options?kind=credit&id='+f.customer._id);assert.equal(result.status,409);assert.equal(result.data.message,'customerDebtAmbiguous');assert.equal(f.account().Paye,100);
});
