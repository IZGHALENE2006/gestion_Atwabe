import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import { workerSfifaUsageFixture } from './helpers/workerSfifaUsageFixture.js';
import { owner, otherOwner, employee, garment, orderInput } from './helpers/djellabaCostsFixture.js';
import { workerSfifaUsage } from '../shared/workerSfifaUsage.js';
import { workerSfifaBefore } from '../BackEnd/utils/workerSfifaUsage.js';
import { changeTailoringSfifa, tailoringSfifaGroups } from '../BackEnd/utils/tailoringSfifaStock.js';
import { validateTailoringOrder } from '../shared/tailoring.js';
import { validateTailoringWorkerSfifaSelection } from '../shared/tailoringSfifa.js';

const previousSecret = process.env.JWT_SECRET;
let server, base;
before(async () => { process.env.JWT_SECRET = 'isolated-worker-sfifa-usage'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
async function request(path, body, method = body === undefined ? 'GET' : 'POST', actor = { id: owner, role: 'admin' }) {
  const response = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
const path = (f, work) => '/tailoring-workers/' + (work?.workerId || f.worker._id) + '/work' + (work ? '/' + work._id : '');
async function assign(f, patch = {}) { const response = await request(path(f), { category: 'sfifa', workType: 'shop', quantity: 12, unitWage: 5, sfifa: { width: 'thin', family: '01-30', code: 12 }, requestId: randomUUID(), ...patch }); assert.equal(response.status, 201, JSON.stringify(response)); return response.data; }
const item = (f, work, meters = 3, patch = {}) => garment({ fabricSource: 'shop', fabricId: String(f.fabric._id), colorId: String(f.fabric.colors[0]._id), fabricPieceId: String(f.fabric.colors[0].pieces[0]._id), fabricUnitPrice: 30, fabricMeters: 3, sfifa: { width: 'thin', style: 'fabric', worker: f.workerSelection(work, meters) }, ...patch });
const input = (f, work, meters = 3, patch = {}) => orderInput({ deductFabricStock: true, salePricingVersion: 3, paidAmount: 0, items: [item(f, work, meters)], ...patch });
async function create(f, work, meters = 3, patch = {}) { const r = await request('/tailoring-orders', input(f, work, meters, patch)); assert.equal(r.status, 201, JSON.stringify(r)); return r.data; }
const complete = (f, work, quantity, body = {}) => request(path(f, work) + '/completions', { quantity, version: f.production(work).__v, requestId: randomUUID(), ...body });
const cancel = order => request('/tailoring-orders/' + order._id + '/cancel', { version: order.__v });
const edit = order => ({ ...order, automaticCosting: true, deductFabricStock: Boolean(order.fabricStock), costSettingsVersion: order.costing.settingsVersion, salePricingVersion: order.costing.pricingVersion, version: order.__v, items: order.items.map(row => ({ ...row, fabricUnitPrice: row.costs.fabricUnitPrice })) });

test('worker sfifa selection accepts exact meters and rejects forged identities, invalid precision and mixed sources', () => {
  const selection = { stockId: 'a'.repeat(24), workerId: 'b'.repeat(24), workId: 'c'.repeat(24), meters: '2,125', workerName: 'forged' };
  assert.deepEqual(validateTailoringWorkerSfifaSelection(selection), { stockId: selection.stockId, workerId: selection.workerId, workId: selection.workId, meters: 2.125 });
  for (const patch of [{ workId: '' }, { workerId: {} }, { stockId: null }, { meters: 0 }, { meters: '1.0001' }, { meters: -1 }]) assert.throws(() => validateTailoringWorkerSfifaSelection({ ...selection, ...patch }), /invalidOrder/);
  assert.throws(() => validateTailoringOrder(orderInput({ items: [garment({ sfifa: { width: 'thin', style: 'fabric', worker: selection, stock: { stockId: selection.stockId, variantId: selection.workId, meters: 3 } } })] })), error => error.fields['items.0.sfifa.worker.workId'] === 'chooseSfifaSource');
});
for (const standalone of [false, true]) {
  const mode = standalone ? 'standalone' : 'transaction';
  test(`${mode}: 12 m minus 3 m for an order credits 9 m, while wages remain 12 × unit wage`, async t => {
    const f = workerSfifaUsageFixture(t); f.controls.standalone = standalone; const work = await assign(f), order = await create(f, work);
    assert.equal(order.items[0].sfifa.worker.workerName, 'قاسم'); assert.equal(order.items[0].price, 130); assert.equal(f.sfifaMeters(), 20);
    assert.deepEqual([workerSfifaUsage(f.production(work)).usedMeters, workerSfifaUsage(f.production(work)).availableMeters], [3, 9]);
    const r = await complete(f, work, 12); assert.equal(r.status, 201, JSON.stringify(r));
    assert.equal(r.data.completedQuantity, 12); assert.equal(r.data.completions[0].earningAmount, 60); assert.equal(r.data.completions[0].stockQuantity, 9); assert.equal(r.data.completions[0].tailoringQuantity, 3); assert.equal(f.sfifaMeters(), 29);
    assert.equal(f.production(work).tailoringUses[0].settledMeters, 3); assert.equal([...f.stocks.values()][0].receipts.at(-1).quantity, 9);
    assert.equal(f.production(work).sfifaUsageHistory[0].clientName, 'أمينة');
  });
  test(`${mode}: partial completion and exact retry settle meters only once and pay every completed meter`, async t => {
    const f = workerSfifaUsageFixture(t); f.controls.standalone = standalone; const work = await assign(f); await create(f, work);
    const body = { requestId: randomUUID(), version: f.production(work).__v };
    let r = await complete(f, work, 4, body); assert.equal(r.status, 201); assert.equal(f.sfifaMeters(), 21); assert.equal(r.data.completions[0].earningAmount, 20);
    r = await complete(f, work, 4, body); assert.equal(r.status, 200); assert.equal(f.sfifaMeters(), 21);
    r = await complete(f, work, 8); assert.equal(r.status, 201); assert.equal(f.sfifaMeters(), 29); assert.equal(r.data.completions.reduce((sum, row) => sum + row.earningAmount, 0), 60);
  });
  test(`${mode}: cancelling an uncompleted order restores the worker quota, while a settled cancellation returns actual stock`, async t => {
    const f = workerSfifaUsageFixture(t); f.controls.standalone = standalone; const work = await assign(f);
    let order = await create(f, work), r = await cancel(order); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).availableMeters, 12); assert.equal(f.sfifaMeters(), 20);
    order = await create(f, work); assert.equal((await complete(f, work, 12)).status, 201); assert.equal(f.sfifaMeters(), 29);
    r = await cancel(order); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(f.sfifaMeters(), 32); assert.equal(f.production(work).completions[0].earningAmount, 60); assert.equal([...f.stocks.values()][0].receipts.at(-1).source, 'tailoringReturn');
    r = await cancel(r.data); assert.equal(r.status, 200); assert.equal(f.sfifaMeters(), 32);
  });
  test(`${mode}: delivered cancellation retains used materials and partial delivery returns only undelivered pieces`, async t => {
    const f = workerSfifaUsageFixture(t); f.controls.standalone = standalone; const work = await assign(f);
    const order = await create(f, work, 3, { items: [item(f, work, 3), item(f, work, 2)] });
    let r = await request('/tailoring-orders/' + order._id + '/deliver', { version: order.__v, requestId: randomUUID(), lineIds: [order.items[0].lineId] }); assert.equal(r.status, 200, JSON.stringify(r));
    r = await cancel(r.data); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3);
    assert.equal((await complete(f, work, 12)).status, 201); assert.equal(f.sfifaMeters(), 29);
  });
  test(`${mode}: order edits adjust worker usage and reject aggregate overdraw without changing fabric or allocations`, async t => {
    const f = workerSfifaUsageFixture(t); f.controls.standalone = standalone; const work = await assign(f), order = await create(f, work);
    const body = edit(order); body.items[0].sfifa.worker.meters = 5;
    let r = await request('/tailoring-orders/' + order._id, body, 'PUT'); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).availableMeters, 7);
    const before = f.meters(); r = await request('/tailoring-orders', input(f, work, 3, { items: [item(f, work, 4), item(f, work, 4)] })); assert.equal(r.status, 409, JSON.stringify(r)); assert.equal(r.data.message, 'insufficientWorkerSfifa'); assert.equal(f.meters(), before); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 5);
    const next = edit(f.orders.get(order._id).toObject()); delete next.items[0].sfifa.worker;
    r = await request('/tailoring-orders/' + order._id, next, 'PUT'); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).availableMeters, 12);
  });
}
test('options are scoped, omit wages and allow tailoring employees without worker permissions', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f); await create(f, work);
  await assign(f, { workType: 'client' }); await assign(f, { sfifa: { width: 'thin', family: 'customer' } });
  const r = await request('/tailoring-orders/sfifa-options', undefined, 'GET', { id: employee, role: 'Employe' }); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.data.workerItems.length, 1); assert.equal(r.data.workerItems[0].availableMeters, 9); assert.equal(r.data.workerItems[0].unitWage, undefined); assert.equal(r.data.workerItems[0].completions, undefined);
  const foreign = f.seedWorker({ idAdmin: otherOwner }); f.worker.idAdmin = otherOwner;
  assert.equal((await request('/tailoring-orders', input(f, work))).status, 409);
  assert.ok(foreign);
});
test('active usage blocks destructive work changes, while additions and gross completion remain available', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f); await create(f, work);
  let r = await request(path(f, work), { version: f.production(work).__v, requestId: randomUUID() }, 'DELETE'); assert.equal(r.status, 409); assert.equal(r.data.message, 'sfifaWorkUsedInOrder');
  r = await request(path(f, work) + '/increases', { quantity: 2, version: f.production(work).__v, requestId: randomUUID() }); assert.equal(r.status, 201, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).availableMeters, 11);
});
test('standalone acknowledgement loss replays the same quota debit without duplicate history', async t => {
  const f = workerSfifaUsageFixture(t); f.controls.standalone = true; const work = await assign(f), body = input(f, work); f.controls.failSfifaAfter = true;
  let r = await request('/tailoring-orders', body); assert.equal(r.status, 503); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3);
  r = await request('/tailoring-orders', body); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3); assert.equal(f.production(work).sfifaUsageHistory.length, 1);
});
test('zero-net completion creates no receipt; cancellation returns the settled meters even when no variant existed', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f, { sfifa: { width: 'thick', family: '1426-1432', code: 1426 } });
  const order = await create(f, work, 12, { items: [item(f, work, 12, { sfifa: { width: 'thick', style: 'fabric', worker: f.workerSelection(work, 12) } })] });
  let r = await complete(f, work, 12); assert.equal(r.status, 201, JSON.stringify(r));
  let stock = [...f.stocks.values()].find(row => row.width === 'thick'); assert.equal(stock.receipts.length, 0); assert.equal(stock.quantity, 0); assert.equal(stock.variants.length, 0); assert.equal(r.data.completions[0].earningAmount, 60);
  r = await cancel(order); assert.equal(r.status, 200, JSON.stringify(r)); stock = f.stocks.get(String(stock._id)); assert.equal(stock.quantity, 12); assert.equal(stock.variants[0].quantity, 12); assert.equal(stock.receipts.length, 1); await stock.validate();
});
test('cancelling after a small completion returns settled meters and releases the uncompleted quota separately', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f), order = await create(f, work, 3);
  assert.equal((await complete(f, work, 2)).status, 201); assert.equal(f.sfifaMeters(), 20);
  assert.equal((await cancel(order)).status, 200); assert.equal(f.sfifaMeters(), 22); assert.equal(workerSfifaUsage(f.production(work)).availableMeters, 10);
  assert.equal((await complete(f, work, 10)).status, 201); assert.equal(f.sfifaMeters(), 32);
});
test('concurrent orders cannot reserve more than the worker quota and stale completions must reload', async t => {
  const f = workerSfifaUsageFixture(t); f.controls.standalone = true; const work = await assign(f);
  const results = await Promise.all([request('/tailoring-orders', input(f, work, 8)), request('/tailoring-orders', input(f, work, 8))]);
  assert.deepEqual(results.map(row => row.status).sort(), [201, 409]); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 8);
  const r = await complete(f, work, 12, { version: work.__v }); assert.equal(r.status, 409); assert.equal(f.production(work).completedQuantity, 0);
  assert.equal((await complete(f, work, 12)).status, 201); assert.equal(f.sfifaMeters(), 24);
});
test('worker quota and ordinary stock changes in one parent commit atomically', async t => {
  const f = workerSfifaUsageFixture(t); f.controls.standalone = true; const work = await assign(f);
  const order = await create(f, work, 3, { items: [item(f, work), item(f, work, 3, { sfifa: { width: 'thin', style: 'fabric', stock: f.selection() } })] });
  assert.equal(f.sfifaMeters(), 17); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3);
  assert.equal((await complete(f, work, 12)).status, 201); assert.equal(f.sfifaMeters(), 26);
  assert.equal((await cancel(order)).status, 200); assert.equal(f.sfifaMeters(), 32); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 0);
});
test('rollback releases an applied reservation even when completion happened before rollback', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f), order = await create(f, work, 3);
  const stock = f.stocks.get(String(f.sfifa._id)), row = order.sfifaStock.rows[0], group = tailoringSfifaGroups([], [row])[0];
  const snapshot = [{ workId: work._id, orderId: order._id, lineId: row.lineId, meters: 0, settledMeters: 0 }];
  assert.equal((await complete(f, work, 12)).status, 201);
  const fresh = f.stocks.get(String(stock._id));
  changeTailoringSfifa(fresh, group, true, { operationId: randomUUID(), actorId: owner, workerBefore: snapshot });
  await fresh.validate(); assert.equal(fresh.quantity, 32); assert.equal(workerSfifaUsage(fresh.production[0]).usedMeters, 0);
});
test('rollback restores a released allocation after intervening completion, reversing its returned stock', async t => {
  const f = workerSfifaUsageFixture(t), work = await assign(f), order = await create(f, work, 3);
  const stock = f.stocks.get(String(f.sfifa._id)), group = tailoringSfifaGroups(order.sfifaStock.rows, [])[0], before = workerSfifaBefore(stock, group.rows);
  const context = { operationId: randomUUID(), actorId: owner, workerBefore: before };
  changeTailoringSfifa(stock, group, false, context); await stock.save();
  assert.equal((await complete(f, work, 12)).status, 201);
  const fresh = f.stocks.get(String(stock._id)); changeTailoringSfifa(fresh, group, true, context);
  await fresh.validate(); assert.equal(fresh.quantity, 29); assert.equal(workerSfifaUsage(fresh.production[0]).usedMeters, 3); assert.equal(fresh.production[0].tailoringUses[0].settledMeters, 3);
});
test('a new order finishes a pending cancellation before reusing its released worker quota', async t => {
  const f = workerSfifaUsageFixture(t); f.controls.standalone = true; const work = await assign(f), order = await create(f, work);
  f.controls.failOrderCommitOnce = true;
  let r = await cancel(order); assert.equal(r.status, 503); assert.ok(f.orders.get(order._id).stockOperation); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 0);
  r = await request('/tailoring-orders', input(f, work, 12)); assert.equal(r.status, 201, JSON.stringify(r));
  assert.equal(f.orders.get(order._id).stockOperation, undefined); assert.ok(f.orders.get(order._id).cancelledAt); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 12);
});
test('a pending cancellation rollback restores the old quota before a competing order or completion', async t => {
  const f = workerSfifaUsageFixture(t); f.controls.standalone = true; const work = await assign(f), order = await create(f, work);
  f.controls.failOrderCommitOnce = true; assert.equal((await cancel(order)).status, 503);
  const pending = f.orders.get(order._id); pending.stockOperation.phase = 'rollingBack'; pending.stockOperation.failureCode = 'insufficientWorkerSfifa';
  let r = await request('/tailoring-orders', input(f, work, 12)); assert.equal(r.status, 409, JSON.stringify(r)); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3);
  assert.equal(f.orders.get(order._id).stockOperation, undefined); assert.equal(f.orders.get(order._id).cancelledAt, undefined);
  r = await request('/tailoring-orders', input(f, work, 12)); assert.equal(r.status, 409); assert.equal(workerSfifaUsage(f.production(work)).usedMeters, 3);
  r = await complete(f, work, 12); assert.equal(r.status, 201, JSON.stringify(r)); assert.equal(f.sfifaMeters(), 29);
});
