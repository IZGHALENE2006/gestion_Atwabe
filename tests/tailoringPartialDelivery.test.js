import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import Order from '../BackEnd/models/TailoringOrder.js';
import Credit from '../BackEnd/models/userCidit.js';
import JabadorSettings from '../BackEnd/models/JabadorCostSettings.js';
import MalakiyaSettings from '../BackEnd/models/MalakiyaCostSettings.js';
import { clientRegistrationFixture } from './helpers/clientRegistrationFixture.js';
import { tailoringSfifaFixture } from './helpers/tailoringSfifaFixture.js';
import { garment, owner, otherOwner, employee, orderInput } from './helpers/djellabaCostsFixture.js';
import { tailoringDeliveredLineIds, tailoringPieceAmounts } from '../shared/tailoringDelivery.js';
import { tailoringProfitEntries, summarizeTailoringProfits, filterTailoringProfits } from '../shared/tailoringProfits.js';
import { payTailoringCredit } from '../BackEnd/utils/tailoringCredit.js';
const admin = { id: owner, role: 'admin' }, staff = { id: employee, role: 'Employe', idAdmin: otherOwner };
const secret = process.env.JWT_SECRET;
let server, base;
before(async () => { process.env.JWT_SECRET = 'isolated-partial-delivery'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port + '/tailoring-orders'; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
async function request(path, body, actor = admin, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
async function create(f, patch = {}) {
  const result = await request('', f.input({ registerClient: false, garmentType: 'djellaba', expenseAmount: 200, paidAmount: 100, items: [garment({ price: 300 }), garment({ price: 500 })], ...patch }));
  assert.equal(result.status, 201, JSON.stringify(result.data)); return result.data;
}
const body = (order, ids, patch = {}) => ({ version: order.__v, requestId: randomUUID(), paymentAmount: 0, deliverOnCredit: false, lineIds: ids, ...patch });
const deliver = (order, value, actor) => request('/' + order._id + '/deliver', value, actor);

for (const garmentType of ['djellaba', 'jabador', 'malakiya', 'trousers', 'shirts']) test(garmentType + ': selected pieces deliver independently; final delivery completes the order', async t => {
  const f = clientRegistrationFixture(t), withSfifa = ['djellaba', 'jabador', 'malakiya'].includes(garmentType);
  for (const Model of [JabadorSettings, MalakiyaSettings]) t.mock.method(Model, 'findOne', async () => f.settings.get(owner));
  const made = await create(f, { garmentType, ...(withSfifa ? { automaticCosting: true, costSettingsVersion: 0 } : {}), items: [garment({ price: 300, trouserType: 'regular', shirtType: 'عادي' }), garment({ price: 500, trouserType: 'regular', shirtType: 'عادي' })] });
  Object.assign(f.staff, { name: 'سلمى', moduleAccess: ['tailoring'], operationPermissions: { tailoring: ['view', 'deliver', 'payment'] } });
  const firstBody = body(made, [made.items[1].lineId], { paymentAmount: 50 }), first = await deliver(made, firstBody, staff);
  assert.equal(first.status, 200, JSON.stringify(first.data)); assert.equal(first.data.deliveredAt, null); assert.equal(first.data.paidAmount, 150); assert.equal(first.data.remainingAmount, 650);
  assert.deepEqual([...tailoringDeliveredLineIds(first.data)], [made.items[1].lineId]); assert.equal(first.data.deliveryBatches[0].actor.name, 'سلمى');
  assert.deepEqual(first.data.deliveryFinancials, { revenueAmount: 500, expenseAmount: withSfifa ? 40 : 125, garmentCount: 1 });
  assert.equal(summarizeTailoringProfits(tailoringProfitEntries([first.data], 'all')).profitAmount, withSfifa ? 460 : 375);
  const repeated = await deliver(made, firstBody, staff); assert.equal(repeated.status, 200); assert.deepEqual(repeated.data.paymentReceipt, first.data.paymentReceipt); assert.equal(repeated.data.deliveryBatches.length, 1);
  const last = await deliver(first.data, body(first.data, [made.items[0].lineId], { paymentAmount: 650 }));
  assert.equal(last.status, 200, JSON.stringify(last.data)); assert.ok(last.data.deliveredAt); assert.equal(last.data.deliveryBatches.length, 2); assert.equal(last.data.paidAmount, 800);
  const totals = summarizeTailoringProfits(tailoringProfitEntries([last.data], 'all'));
  assert.deepEqual(totals, { revenueAmount: 800, expenseAmount: withSfifa ? 80 : 200, profitAmount: withSfifa ? 720 : 600, orderCount: 1, garmentCount: 2, unknownCount: 0 });
  assert.equal(f.orders.get(made._id).paymentReceipts.length, 2);
});

test('empty, foreign, duplicate and previously delivered pieces cannot change delivery, money or profit', async t => {
  const f = clientRegistrationFixture(t), made = await create(f);
  assert.equal((await deliver(made, { version: made.__v, requestId: 'bad' })).data.message, 'invalidRequest');
  for (const ids of [[], ['ffffffffffffffffffffffff'], [made.items[0].lineId, made.items[0].lineId], 'all', [123]]) {
    const result = await deliver(made, body(made, ids, { paymentAmount: 50 })); assert.equal(result.status, 400, JSON.stringify(result.data)); assert.equal(f.orders.get(made._id).paidAmount, 100); assert.equal(f.orders.get(made._id).deliveryBatches, undefined);
  }
  const firstBody = body(made, [made.items[0].lineId]), first = (await deliver(made, firstBody)).data;
  assert.equal((await deliver(first, body(first, [made.items[0].lineId]))).data.message, 'piecesAlreadyDelivered');
  assert.equal((await deliver(made, { ...firstBody, lineIds: [made.items[1].lineId] })).data.message, 'requestConflict');
  assert.equal((await deliver(first, body(first, [made.items[1].lineId], { version: made.__v }))).data.message, 'conflict');
  assert.equal((await deliver(first, body(first, [made.items[1].lineId]), { id: otherOwner, role: 'admin' })).status, 404);
  const update = await request('/' + made._id, { ...f.input(), version: first.__v }, admin, 'PUT'); assert.equal(update.data.message, 'partiallyDeliveredLocked');
  assert.equal(f.orders.get(made._id).deliveryBatches.length, 1);
});

test('concurrent overlapping deliveries and a lost acknowledgement never deliver or collect twice', async t => {
  const f = clientRegistrationFixture(t), made = await create(f), input = body(made, [made.items[0].lineId], { paymentAmount: 50 });
  const save = Order.prototype.save; let lose = true;
  t.mock.method(Order.prototype, 'save', async function () { const result = await save.call(this); if (lose) { lose = false; throw Error('Isolated lost acknowledgement'); } return result; });
  assert.equal((await deliver(made, input)).status, 500);
  const results = await Promise.all([deliver(made, input), deliver(made, input)]); assert.ok(results.every(row => row.status === 200)); assert.equal(f.orders.get(made._id).paidAmount, 150); assert.equal(f.orders.get(made._id).deliveryBatches.length, 1);
  const first = results[0].data, overlaps = await Promise.all([deliver(first, body(first, [made.items[1].lineId], { paymentAmount: 25 })), deliver(first, body(first, [made.items[1].lineId], { paymentAmount: 25 }))]);
  assert.equal(overlaps.filter(row => row.status === 200).length, 1); assert.equal(f.orders.get(made._id).paidAmount, 175);
});

test('partial credit delivery preserves undelivered pieces and later delivery collects through the same credit invoice', async t => {
  const f = clientRegistrationFixture(t), client = f.seedClient(), made = await create(f, { clientId: String(client._id) });
  const first = await deliver(made, body(made, [made.items[0].lineId], { deliverOnCredit: true }));
  assert.equal(first.status, 200, JSON.stringify(first.data)); assert.equal(first.data.deliveredAt, null); assert.equal(first.data.creditDelivery.remainingAmount, 700); assert.equal([...f.credits.values()][0].creditInvoices.length, 1);
  const lastBody = body(first.data, [made.items[1].lineId], { paymentAmount: 250 });
  const save = Credit.prototype.save; let lose = true;
  t.mock.method(Credit.prototype, 'save', async function () { const result = await save.call(this); if (lose) { lose = false; throw Error('Isolated credit acknowledgement loss'); } return result; });
  assert.equal((await deliver(first.data, lastBody)).status, 500);
  const last = await deliver(first.data, lastBody); assert.equal(last.status, 200, JSON.stringify(last.data)); assert.ok(last.data.deliveredAt); assert.equal(last.data.paidAmount, 350); assert.equal(last.data.creditDelivery.remainingAmount, 450); assert.equal(last.data.paymentReceipt.amount, 250);
  const repeat = await deliver(first.data, lastBody); assert.equal(repeat.status, 200); assert.deepEqual(repeat.data.paymentReceipt, last.data.paymentReceipt); assert.equal([...f.credits.values()][0].Paye, 350); assert.equal([...f.credits.values()][0].creditInvoices.length, 1);
});

test('a concurrent credit settlement cannot overcollect or leave delivery recovery permanently pending', async t => {
  const f = clientRegistrationFixture(t), client = f.seedClient(), made = await create(f, { clientId: String(client._id) });
  const first = (await deliver(made, body(made, [made.items[0].lineId], { deliverOnCredit: true }))).data;
  const save = Order.prototype.save; let settle = true;
  t.mock.method(Order.prototype, 'save', async function () {
    const result = await save.call(this);
    if (settle && this.deliveryBatches.at(-1).creditPaymentPending) {
      settle = false;
      await payTailoringCredit(this, 70000, randomUUID(), { id: owner, name: 'المسؤول', role: 'admin' });
    }
    return result;
  });
  const input = body(first, [made.items[1].lineId], { paymentAmount: 400 }), last = await deliver(first, input);
  assert.equal(last.status, 200, JSON.stringify(last.data)); assert.ok(last.data.deliveredAt); assert.equal(last.data.paidAmount, 800); assert.equal(last.data.remainingAmount, 0);
  assert.equal(last.data.deliveryBatches.at(-1).creditPaymentRejected, true); assert.equal(last.data.deliveryBatches.at(-1).creditPaymentPending, false); assert.equal(last.data.paymentReceipt, undefined);
  assert.equal([...f.credits.values()][0].Paye, 800);
  assert.equal((await deliver(first, input)).status, 200); assert.equal((await request('')).status, 200);
});

for (const standalone of [false, true]) test((standalone ? 'standalone' : 'transaction') + ': cancellation restores only undelivered fabric and sfifa, even from the same roll', async t => {
  const f = tailoringSfifaFixture(t); f.controls.standalone = standalone;
  const item = meters => garment({ fabricSource: 'shop', fabricId: String(f.fabric._id), colorId: String(f.fabric.colors[0]._id), fabricPieceId: String(f.fabric.colors[0].pieces[0]._id), fabricMeters: meters, fabricUnitPrice: 30, sfifa: { width: 'thin', style: 'fabric', stock: f.selection() } });
  const made = await request('', orderInput({ salePricingVersion: 3, deductFabricStock: true, paidAmount: 0, items: [item(2), item(3)] })); assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.equal(f.meters(), 30); assert.equal(f.sfifaMeters(), 14);
  const first = await deliver(made.data, body(made.data, [made.data.items[0].lineId])); assert.equal(first.status, 200, JSON.stringify(first.data));
  const cancelled = await request('/' + made.data._id + '/cancel', { version: first.data.__v }); assert.equal(cancelled.status, 200, JSON.stringify(cancelled.data));
  assert.equal(f.meters(), 33); assert.equal(f.sfifaMeters(), 17); assert.equal(cancelled.data.fabricStock.rows.reduce((sum, row) => sum + row.meters, 0), 2); assert.equal(cancelled.data.sfifaStock.rows.length, 1);
  assert.equal(summarizeTailoringProfits(tailoringProfitEntries([cancelled.data], 'all', { includeCancelled: true })).profitAmount, 0);
  assert.equal((await request('/' + made.data._id + '/cancel', { version: 0 })).status, 200); assert.equal(f.meters(), 33); assert.equal(f.sfifaMeters(), 17);
});

test('piece allocations conserve every cent of order discounts and exact recorded piece costs', () => {
  const items = [garment({ price: 1, costs: { totalAmount: 0.2 } }), garment({ price: 1, costs: { totalAmount: 0.3 } }), garment({ price: 1, costs: { totalAmount: 0.5 } })];
  const amounts = tailoringPieceAmounts({ items, totalPrice: 2, expenseAmount: 1 });
  assert.deepEqual(amounts.map(row => row.revenueAmount), [0.66, 0.67, 0.67]); assert.deepEqual(amounts.map(row => row.expenseAmount), [0.2, 0.3, 0.5]);
});
test('delivery profit periods use each batch date and keep legacy whole-order deliveries', () => {
  const order = { _id: '111111111111111111111111', clientName: 'أمينة', phone: '0600000000', garmentType: 'djellaba', items: [garment(), garment()], deliveryBatches: [{ requestId: randomUUID(), deliveredAt: '2026-11-20T12:00:00Z', financials: { revenueAmount: 300, expenseAmount: 100, garmentCount: 1 } }, { requestId: randomUUID(), deliveredAt: '2026-12-01T12:00:00Z', financials: { revenueAmount: 500, expenseAmount: 200, garmentCount: 1 } }] };
  const rows = tailoringProfitEntries([order], 'all'); assert.equal(rows.length, 2); assert.equal(summarizeTailoringProfits(filterTailoringProfits(rows, { mode: 'month', period: '2026-11', timeZone: 'UTC' })).profitAmount, 200);
  const legacy = { ...order, deliveryBatches: undefined, deliveredAt: '2026-12-01', totalPrice: 800, expenseAmount: 300 }; assert.equal(tailoringProfitEntries([legacy], 'all')[0].profitAmount, 500); assert.equal(tailoringDeliveredLineIds(legacy).size, 2);
});
