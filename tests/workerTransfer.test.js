import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import WorkerWork from '../BackEnd/models/WorkerWork.js';
import { workerMaterialsFixture } from './helpers/workerMaterialsFixture.js';
import { matches } from './helpers/modelMemory.js';
import { owner, otherOwner, employee } from './helpers/djellabaCostsFixture.js';
import { workerCanTransfer, workerTransferCategory, workerTransferChoices, workerTransferInput } from '../shared/workerTransfer.js';
import { shopPieceBarcode } from '../shared/workerShopFlow.js';
const admin = { id: owner, role: 'admin' }, staff = { id: employee, role: 'Employe' }, secret = process.env.JWT_SECRET;
let server, base;
before(async () => { process.env.JWT_SECRET = 'isolated-worker-transfer'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
async function request(path, body, actor = admin) {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET), 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
const url = worker => '/tailoring-workers/' + worker._id + '/work';
function fixture(t) {
  const f = workerMaterialsFixture(t); f.worker.categories = ['machine', 'shirts'];
  f.finisher = f.seedWorker(owner, ['finishing']); f.laundry = f.seedWorker(owner, ['mesbanto']);
  t.mock.method(WorkerWork, 'findOne', async scope => { const row = f.records.find(row => matches(row, scope)); return row ? new WorkerWork(row.toObject()) : null; });
  return f;
}
async function create(worker, body) { const r = await request(url(worker), { ...body, requestId: randomUUID() }); assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data; }
async function complete(worker, work, lineIds) {
  const r = await request(url(worker) + '/' + work._id + '/completions', { quantity: lineIds?.length || work.remainingQuantity, version: work.__v, requestId: randomUUID(), ...(lineIds ? { lineIds } : {}) });
  assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data;
}
async function choices(worker, work, actor = admin) {
  const category = workerTransferCategory(work), suffix = work.workType === 'client' ? '/orders' : '/shop-options';
  const type = work.tailoring?.garmentType || work.garmentType;
  const r = await request(url(worker) + suffix + '?category=' + category + '&garmentType=' + type, undefined, actor);
  assert.equal(r.status, 200, JSON.stringify(r.data)); return workerTransferChoices(work, r.data);
}
async function transfer(worker, source, selected, actor = admin) {
  const options = await choices(worker, source, actor), input = workerTransferInput(source, options, selected || options.filter(row => row.available).map(row => row.key), '7.25');
  const r = await request(url(worker), { ...input, requestId: randomUUID() }, actor); assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data;
}
async function shopOrigin(f, type, count = 2) {
  return create(f.worker, { category: 'machine', workType: 'shop', garmentType: type, productName: 'عمل المحل', quantity: count, materials: Array.from({ length: count }, () => ({ ...f.selection(randomUUID().replaceAll('-', '').slice(0, 24)), unitWage: 10 })) });
}

for (const type of ['djellaba', 'jabador', 'malakiya']) test(type + ': customer work forwards through both stages from the source job with separate wages and history', async t => {
  const f = fixture(t), order = f.seedGarmentOrder(type), ids = order.items.map(row => row.lineId);
  let source = await create(f.worker, { category: 'machine', workType: 'client', orderId: String(order._id), lineIds: ids, unitWage: 5 });
  assert.equal(workerCanTransfer(source), false); assert.deepEqual(await choices(f.finisher, source), []);
  source = await complete(f.worker, source); assert.equal(workerCanTransfer(source), true);
  const finishing = await transfer(f.finisher, source, [ids[1]]); assert.equal(finishing.quantity, 1); assert.deepEqual(finishing.tailoring.lineIds, [ids[1]]); assert.equal(finishing.unitWage, 7.25);
  assert.equal(f.records.find(row => String(row._id) === source._id).completedQuantity, 2);
  assert.equal((await choices(f.finisher, source)).filter(row => row.available).length, 1);
  assert.equal(workerTransferCategory(finishing), 'mesbanto'); assert.equal(workerCanTransfer(finishing), false);
  const done = await complete(f.finisher, finishing), laundry = await transfer(f.laundry, done);
  assert.equal(laundry.category, 'mesbanto'); assert.deepEqual(laundry.tailoring.lineIds, [ids[1]]); assert.equal(laundry.quantity, 1); assert.equal(workerTransferCategory(laundry), null);
  assert.equal(f.records.find(row => String(row._id) === done._id).completions[0].earningAmount, 7.25);
  assert.deepEqual(await choices(f.laundry, done), []);
  assert.equal(f.fabric.colors[0].pieces[0].meters, 20); assert.equal(f.sfifa.quantity, 20);
});

for (const type of ['djellaba', 'jabador', 'malakiya']) test(type + ': completed shop pieces forward individually without taking materials a second time', async t => {
  const f = fixture(t); let source = await shopOrigin(f, type); assert.equal(workerCanTransfer(source), false);
  source = await complete(f.worker, source, [source.materials[1].lineId]); assert.equal(workerCanTransfer(source), true); assert.equal(source.remainingQuantity, 1);
  const before = JSON.stringify([f.fabrics, f.stocks]), options = await choices(f.finisher, source);
  assert.deepEqual(options.map(row => row.available), [false, true]);
  const finishing = await transfer(f.finisher, source); assert.deepEqual(finishing.shopFlow.lineIds, [source.materials[1].lineId]); assert.equal(finishing.quantity, 1); assert.equal(shopPieceBarcode(finishing, 2), shopPieceBarcode(source, 2));
  assert.equal(workerCanTransfer(finishing), false);
  const done = await complete(f.finisher, finishing, finishing.shopFlow.lineIds), laundry = await transfer(f.laundry, done);
  assert.deepEqual(laundry.shopFlow.lineIds, finishing.shopFlow.lineIds); assert.equal(laundry.shopFlow.sourceWorkId, finishing._id); assert.equal(laundry.unitWage, 7.25);
  assert.equal(JSON.stringify([f.fabrics, f.stocks]), before); assert.equal(f.records.find(row => String(row._id) === source._id).completedQuantity, 1);
});

test('two finishing jobs of the same shop origin forward only their own pieces', async t => {
  const f = fixture(t); let source = await shopOrigin(f, 'djellaba'); source = await complete(f.worker, source, source.materials.map(row => row.lineId));
  const first = await transfer(f.finisher, source, [source.materials[0].lineId]), second = await transfer(f.finisher, source, [source.materials[1].lineId]);
  const a = await complete(f.finisher, first, first.shopFlow.lineIds), b = await complete(f.finisher, second, second.shopFlow.lineIds);
  assert.deepEqual((await choices(f.laundry, a)).map(row => row.lineId), first.shopFlow.lineIds);
  const options = await choices(f.laundry, b); assert.deepEqual(options.map(row => row.lineId), second.shopFlow.lineIds);
  assert.throws(() => workerTransferInput(a, options, second.shopFlow.lineIds, 5), /invalidWork/);
  const moved = await transfer(f.laundry, a); assert.equal(moved.shopFlow.sourceWorkId, first._id);
  assert.equal((await choices(f.laundry, b)).filter(row => row.available).length, 1);
});
test('customer options exclude unrelated jobs and shirt work forwards directly to laundry', async t => {
  const f = fixture(t), order = f.seedGarmentOrder('shirts'), another = f.seedGarmentOrder('shirts');
  let source = await create(f.worker, { category: 'shirts', workType: 'client', orderId: String(order._id), lineIds: [order.items[0].lineId], unitWage: 5 });
  source = await complete(f.worker, source); assert.equal(workerTransferCategory(source), 'mesbanto');
  const options = workerTransferChoices(source, { orders: [{ _id: String(another._id), items: [{ lineId: another.items[0].lineId, available: true }] }, { _id: String(order._id), items: order.items.map((row, i) => ({ ...row.toObject(), number: i + 1, available: true })) }] });
  assert.deepEqual(options.map(row => row.lineId), [order.items[0].lineId]);
  assert.equal((await transfer(f.laundry, source)).category, 'mesbanto');
});

test('transfer assignments honor employee permissions, stage guards, exact retries and duplicate protection', async t => {
  const f = fixture(t); let source = await shopOrigin(f, 'jabador'); source = await complete(f.worker, source, source.materials.map(row => row.lineId));
  f.staff.moduleAccess = ['workers']; f.staff.operationPermissions = { workers: ['assign'] };
  const options = await choices(f.finisher, source, staff), input = { ...workerTransferInput(source, options, options.map(row => row.key), 3), requestId: randomUUID() };
  const first = await request(url(f.finisher), input, staff); assert.equal(first.status, 201); assert.equal((await request(url(f.finisher), input, staff)).status, 200);
  assert.equal((await request(url(f.finisher), { ...input, requestId: randomUUID() }, staff)).status, 409);
  const bypass = await request(url(f.laundry), { ...input, category: 'mesbanto', requestId: randomUUID() }, staff); assert.equal(bypass.status, 409);
  f.staff.operationPermissions.workers = ['complete']; assert.equal((await request(url(f.finisher), { ...input, requestId: randomUUID() }, staff)).status, 403);
  const foreign = f.seedWorker(otherOwner, ['finishing']); assert.equal((await request(url(foreign), input)).status, 404);
});

test('unsupported sections, pending materials, duplicate selection and invalid wages do not produce transfer input', () => {
  for (const category of ['trousers', 'sfifa', 'brim', 'mesbanto']) assert.equal(workerTransferCategory({ category, workType: 'client', tailoring: { garmentType: category === 'trousers' ? 'trousers' : 'djellaba' } }), null);
  const source = { _id: '111111111111111111111111', category: 'machine', garmentType: 'djellaba', workType: 'shop', quantity: 3, completedQuantity: 3 };
  const rows = workerTransferChoices(source, { works: [{ _id: source._id, available: true }] });
  const input = workerTransferInput(source, rows, ['all'], 5); assert.equal(input.lineIds, undefined); assert.equal(input.shopOriginId, source._id);
  for (const selected of [[], ['bad'], ['all', 'all'], null]) assert.throws(() => workerTransferInput(source, rows, selected, 5), /invalidWork/);
  for (const wage of ['', undefined, -1, '0.001']) assert.throws(() => workerTransferInput(source, rows, ['all'], wage), /invalidWork/);
  assert.equal(workerCanTransfer({ ...source, materialStatus: 'pending' }), false); assert.equal(workerCanTransfer({ ...source, editPending: true }), false); assert.equal(workerCanTransfer({ ...source, deletedAt: new Date() }), false);
});
