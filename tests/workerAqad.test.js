import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import { workerMaterialsFixture } from './helpers/workerMaterialsFixture.js';
import { owner, otherOwner, employee } from './helpers/djellabaCostsFixture.js';
import { aqadWageCents, aqadCompletedColors } from '../shared/workerAqad.js';
import { validateWorkerWork } from '../shared/workerWork.js';
let server, base;
const oldSecret = process.env.JWT_SECRET;
before(async () => { process.env.JWT_SECRET = 'isolated-aqad-work'; server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret; });
const setup = t => { const f = workerMaterialsFixture(t); f.worker.categories = ['aqad']; f.fabric.colors.push({ name: 'أحمر', number: '02', pieces: [] }); return f; };
const body = (f, patch = {}) => ({ category: 'aqad', workType: 'shop', aqad: { fabricId: String(f.fabric._id), colors: f.fabric.colors.map(color => ({ colorId: String(color._id), quantity: 40 })), rateQuantity: 40, rateAmount: 10 }, requestId: randomUUID(), ...patch });
async function request(path, data, method = data === undefined ? 'GET' : 'POST', actor = { id: owner, role: 'admin' }) {
  const r = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + jwt.sign(actor, process.env.JWT_SECRET), 'Content-Type': 'application/json' }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) }); return { status: r.status, data: await r.json() };
}
const path = f => '/tailoring-workers/' + f.worker._id + '/work';
async function create(f, input = body(f)) { const r = await request(path(f), input); assert.equal(r.status, 201, JSON.stringify(r)); return r.data; }
const complete = (f, work, rows, extra = {}) => request(path(f) + '/' + work._id + '/completions', { quantity: rows.reduce((sum, row) => sum + row.quantity, 0), aqadColors: rows, version: work.__v, requestId: randomUUID(), ...extra });

test('bundle rates use exact cumulative centime rounding instead of rounding the per-button price', () => {
  for (const [quantity, cents] of [[1,25],[40,1000],[80,2000],[100,2500]]) assert.equal(aqadWageCents({ rateQuantity: 40, rateAmount: 10 }, quantity), cents);
  assert.deepEqual([1,2,3].map(quantity => aqadWageCents({ rateQuantity: 3, rateAmount: 1 }, quantity)), [33,67,100]);
});
test('assignment derives quantity and wage, ignores forged display snapshots and validates colors and rate', () => {
  const f = { fabric: { _id: 'a'.repeat(24), colors: [{ _id: 'b'.repeat(24) }] } }, input = body(f);
  input.quantity = 999; input.unitWage = 999; input.aqad.fabricType = 'forged';
  const parsed = validateWorkerWork(input); assert.equal(parsed.quantity, 40); assert.equal(parsed.unitWage, .25); assert.equal(parsed.aqad.fabricType, undefined);
  for (const patch of [{ rateQuantity: 0 }, { rateQuantity: true }, { rateAmount: -1 }, { rateAmount: '1.111' }, { colors: [] }, { colors: [{ colorId: 'b'.repeat(24), quantity: -1 }] }, { colors: [...input.aqad.colors, ...input.aqad.colors] }]) assert.throws(() => validateWorkerWork({ ...input, aqad: { ...input.aqad, ...patch } }), /invalidWork/);
  assert.throws(() => validateWorkerWork({ ...input, category: 'machine' }), /invalidWork/);
});
test('fabric choices are available to aqad workers and are restricted to this shop', async t => {
  const f = setup(t); f.seedFabric({ idAdmin: otherOwner });
  const r = await request(path(f) + '/fabric-options'); assert.equal(r.status, 200); assert.equal(r.data.fabrics.length, 1); assert.equal(r.data.fabrics[0].colors.length, 2);
});
test('multiple color quantities and rate snapshots save without changing fabric stock; exact retries do not duplicate work', async t => {
  const f = setup(t), input = body(f), before = JSON.stringify(f.fabrics), work = await create(f, input);
  assert.equal(work.quantity, 80); assert.equal(work.unitWage, .25); assert.equal(work.aqad.fabricType, 'قطن'); assert.deepEqual(work.aqad.colors.map(row => [row.name, row.quantity]), [['أزرق',40],['أحمر',40]]); assert.equal(JSON.stringify(f.fabrics), before);
  const retry = await request(path(f), input); assert.equal(retry.status, 200); assert.equal(f.records.length, 1);
});
test('per-color partial completion pays only completed buttons and preserves color balances', async t => {
  const f = setup(t), work = await create(f), [blue,red] = work.aqad.colors;
  let r = await complete(f, work, [{ colorId: blue.colorId, quantity: 20 }, { colorId: red.colorId, quantity: 10 }]); assert.equal(r.status, 201, JSON.stringify(r));
  assert.equal(r.data.completedQuantity, 30); assert.equal(r.data.completions[0].earningAmount, 7.5); assert.equal(aqadCompletedColors(r.data).get(blue.colorId),20);
  r = await complete(f, r.data, [{ colorId: blue.colorId, quantity: 20 }, { colorId: red.colorId, quantity: 30 }]); assert.equal(r.status, 201); assert.equal(r.data.remainingQuantity, 0); assert.equal(r.data.completions.reduce((sum,event) => sum + event.earningAmount, 0),20);
  const account = await request('/tailoring-workers/' + f.worker._id + '/payroll'); assert.equal(account.status, 200); assert.equal(account.data.totals.earned, 20);
});
test('split completions preserve the entire bundle price even for recurring fractional per-button wages', async t => {
  const f = setup(t), input = body(f); input.aqad.rateQuantity=3; input.aqad.rateAmount=1; input.aqad.colors=[{colorId:String(f.fabric.colors[0]._id),quantity:3}];
  let work = await create(f,input);
  for(let i=0;i<3;i++){const r=await complete(f,work,[{colorId:work.aqad.colors[0].colorId,quantity:1}]); assert.equal(r.status,201,JSON.stringify(r)); work=r.data;}
  assert.deepEqual(work.completions.map(event=>event.earningAmount),[.33,.34,.33]);
});
test('completion rejects a quantity from the wrong or exhausted color, duplicate colors and mismatching totals', async t => {
  const f=setup(t),work=await create(f),colorId=work.aqad.colors[0].colorId;
  for(const rows of [[{colorId,quantity:41}],[{colorId:'c'.repeat(24),quantity:1}],[{colorId,quantity:1},{colorId,quantity:1}]]){const r=await complete(f,work,rows);assert.equal(r.status,400,JSON.stringify(r));}
  const r=await complete(f,work,[{colorId,quantity:1}],{quantity:2});assert.equal(r.status,400);assert.equal(f.records[0].completedQuantity,0);
});
test('completion retry is idempotent and a reused request cannot substitute a different color', async t => {
  const f=setup(t),work=await create(f),[blue,red]=work.aqad.colors,requestId=randomUUID(),rows=[{colorId:blue.colorId,quantity:10}];
  assert.equal((await complete(f,work,rows,{requestId})).status,201);assert.equal((await complete(f,work,rows,{requestId})).status,200);
  assert.equal((await complete(f,work,[{colorId:red.colorId,quantity:10}],{requestId})).status,409);assert.equal(f.records[0].completions.length,1);
});
test('increases add quantities to their specific colors while retaining the saved rate', async t => {
  const f=setup(t),work=await create(f),[blue,red]=work.aqad.colors;
  let r=await request(path(f)+'/'+work._id+'/increases',{aqadColors:[{colorId:blue.colorId,quantity:5},{colorId:red.colorId,quantity:15}],requestId:randomUUID(),version:work.__v});
  assert.equal(r.status,201,JSON.stringify(r));assert.equal(r.data.quantity,100);assert.deepEqual(r.data.aqad.colors.map(row=>row.quantity),[45,55]);assert.equal(r.data.aqad.rateAmount,10);
  r=await complete(f,r.data,[{colorId:blue.colorId,quantity:45},{colorId:red.colorId,quantity:55}]);assert.equal(r.status,201,JSON.stringify(r));assert.equal(r.data.completions[0].earningAmount,25);
});
test('foreign fabric and missing color selections are rejected before saving', async t => {
  const f=setup(t),foreign=f.seedFabric({idAdmin:otherOwner}),input=body(f); input.aqad.fabricId=String(foreign._id);
  let response=await request(path(f),input);assert.equal(response.status,409,JSON.stringify(response));input.aqad.fabricId=String(f.fabric._id);input.aqad.colors[0].colorId='c'.repeat(24);response=await request(path(f),input);assert.equal(response.status,400,JSON.stringify(response));assert.equal(response.data.fields['aqad.colors'],'aqadColorsChanged');assert.equal(f.records.length,0);
});
test('employees without financial visibility can see colors and quantities without the saved bundle price', async t => {
  const f=setup(t);await create(f);Object.assign(f.staff,{moduleAccess:['workers'],operationPermissions:{workers:['details']}});
  const r=await request(path(f)+'?category=aqad',undefined,'GET',{id:employee,role:'Employe'});assert.equal(r.status,200);assert.equal(r.data.works[0].aqad.colors.length,2);assert.equal(r.data.works[0].aqad.rateAmount,undefined);assert.equal(r.data.works[0].unitWage,undefined);
});
