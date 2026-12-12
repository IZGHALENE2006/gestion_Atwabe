import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import WorkerWork from '../BackEnd/models/WorkerWork.js';
import { WORKER_CATEGORIES } from '../shared/workers.js';
import { workerCompletionEarning, workerExpectedWageCents } from '../shared/workerPayroll.js';
import { parseCompletionWage } from '../shared/workerCompletionPricing.js';
import { workerMaterialsFixture } from './helpers/workerMaterialsFixture.js';
import { owner, employee } from './helpers/djellabaCostsFixture.js';
let server, base;
const secret = process.env.JWT_SECRET;
before(async () => { process.env.JWT_SECRET = 'isolated-completion-pricing'; server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve)); base='http://127.0.0.1:'+server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); if(secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=secret; });
const setup=t=>{const f=workerMaterialsFixture(t);f.worker.categories=[...WORKER_CATEGORIES];return f;};
const path=f=>'/tailoring-workers/'+f.worker._id+'/work';
async function request(url,body,actor={id:owner,role:'admin'}){const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+jwt.sign(actor,process.env.JWT_SECRET),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
const job=(f,category,patch={})=>({category,workType:'shop',productName:'عمل تجريبي',quantity:10,unitWage:10,...(category==='sfifa'?{sfifa:{width:'thin',family:'01-30',code:12}}:{}),...(category==='trousers'?{trouserType:'regular',shopTrouser:{fabricId:String(f.fabric._id),size:'L'}}:{}),...patch,requestId:randomUUID()});
async function assign(f,input){const r=await request(path(f),input);assert.equal(r.status,201,JSON.stringify(r));return r.data;}
const finish=(f,work,quantity,patch={},actor)=>request(path(f)+'/'+work._id+'/completions',{quantity,version:work.__v,requestId:randomUUID(),...patch},actor);
const account=f=>request('/tailoring-workers/'+f.worker._id+'/payroll');

test('the optional price accepts blank, zero and decimal commas and rejects malformed or negative amounts',()=>{
  for(const value of [undefined,'','  '])assert.equal(parseCompletionWage(value),undefined);
  assert.equal(parseCompletionWage('0'),0);assert.equal(parseCompletionWage('12,50'),12.5);
  for(const value of [-1,'1.001',null,true,{},'no',Infinity])assert.throws(()=>parseCompletionWage(value),error=>error.fields.completionWage==='invalidCompletionWage');
});
for(const category of WORKER_CATEGORIES.filter(category=>category!=='aqad'))test(category+': an optional price applies only to this completion and preserves previous and later original wages',async t=>{
  const f=setup(t);let work=await assign(f,job(f,category));
  let r=await finish(f,work,2,{completionWage:''});assert.equal(r.status,201,JSON.stringify(r));work=r.data;
  r=await finish(f,work,3,{completionWage:'15,50'});assert.equal(r.status,201,JSON.stringify(r));work=r.data;
  r=await finish(f,work,1);assert.equal(r.status,201,JSON.stringify(r));work=r.data;
  assert.deepEqual(work.completions.map(event=>event.earningAmount),[20,46.5,10]);assert.deepEqual(work.completions.map(event=>event.completionWage),[undefined,15.5,undefined]);assert.equal(work.unitWage,10);assert.equal(work.remainingQuantity,4);
  const ledger=await account(f);assert.equal(ledger.status,200,JSON.stringify(ledger));assert.equal(ledger.data.totals.earned,76.5);assert.equal(ledger.data.entries.find(entry=>entry.completionWage!==undefined).unitWage,15.5);assert.equal(workerExpectedWageCents(work),11650);
  if(category==='sfifa'){const group=f.stocks.find(row=>row.production?.some(entry=>String(entry._id)===work._id));assert.equal(group.production[0].completedQuantity,6);assert.equal(group.receipts.reduce((sum,row)=>sum+row.quantity,0),6);}
});
test('per-piece shop work can override the selected pieces only without changing their original wages or material deductions',async t=>{
  const f=setup(t),id=()=>randomUUID().replaceAll('-','').slice(0,24),materials=[{...f.selection(id(),2),unitWage:10},{...f.selection(id(),2),unitWage:30}];
  let work=await assign(f,job(f,'machine',{garmentType:'djellaba',quantity:2,unitWage:undefined,materials}));const stock=JSON.stringify([f.fabrics,f.stocks]);
  let r=await finish(f,work,1,{lineIds:[materials[0].lineId],completionWage:25});assert.equal(r.status,201,JSON.stringify(r));work=r.data;assert.equal(workerExpectedWageCents(work),5500);
  r=await finish(f,work,1,{lineIds:[materials[1].lineId]});assert.equal(r.status,201,JSON.stringify(r));assert.deepEqual(r.data.completions.map(event=>event.earningAmount),[25,30]);assert.deepEqual(r.data.materials.map(row=>row.unitWage),[10,30]);assert.equal(JSON.stringify([f.fabrics,f.stocks]),stock);
  const ledger=(await account(f)).data;assert.equal(ledger.totals.earned,55);assert.equal(ledger.entries.find(row=>row.completionWage===25).pieceWages,undefined);
});
test('aqad changes the price of the saved bundle and keeps exact centimes across separate original and changed-price completions',async t=>{
  const f=setup(t),colorId=String(f.fabric.colors[0]._id);let work=await assign(f,job(f,'aqad',{aqad:{fabricId:String(f.fabric._id),colors:[{colorId,quantity:5}],rateQuantity:3,rateAmount:1}}));
  for(const completionWage of [undefined,2,undefined,2,undefined]){const r=await finish(f,work,1,{aqadColors:[{colorId,quantity:1}],...(completionWage!==undefined?{completionWage}:{})});assert.equal(r.status,201,JSON.stringify(r));work=r.data;}
  assert.deepEqual(work.completions.map(row=>row.earningAmount),[.33,.67,.34,.66,.33]);assert.equal(work.aqad.rateAmount,1);assert.equal(workerExpectedWageCents(work),233);const ledger=(await account(f)).data;assert.equal(ledger.totals.earned,2.33);assert.equal(ledger.entries.find(row=>row.completionWage===2).aqadRate.rateAmount,2);
});
test('sfifa preserves fractional metre rounding separately at each price and never credits client work to stock',async t=>{
  const f=setup(t);let work=await assign(f,job(f,'sfifa',{workType:'client',quantity:2,unitWage:.05}));const before=JSON.stringify(f.stocks.map(row=>[row.quantity,row.receipts.length,row.variants]));
  for(const [quantity,completionWage] of [[.333,undefined],[.1,1],[.334,undefined],[.333,undefined]]){const r=await finish(f,work,quantity,{...(completionWage!==undefined?{completionWage}:{})});assert.equal(r.status,201,JSON.stringify(r));work=r.data;}
  assert.deepEqual(work.completions.map(row=>row.earningAmount),[.02,.1,.01,.02]);assert.equal(JSON.stringify(f.stocks.map(row=>[row.quantity,row.receipts.length,row.variants])),before);assert.equal((await account(f)).data.totals.earned,.15);
});
test('zero is a real override and a legacy unpriced job can be priced for one completion without pricing its other work',async t=>{
  const f=setup(t);let work=await assign(f,job(f,'brim',{unitWage:undefined}));let r=await finish(f,work,1,{completionWage:0});assert.equal(r.status,201,JSON.stringify(r));work=r.data;
  r=await finish(f,work,1,{completionWage:20});assert.equal(r.status,201);work=r.data;r=await finish(f,work,1);assert.equal(r.status,201);assert.deepEqual(r.data.completions.map(event=>event.earningAmount),[0,20,undefined]);const ledger=(await account(f)).data;assert.equal(ledger.totals.earned,20);assert.equal(ledger.totals.unpriced,1);
});
for(const category of ['brim','sfifa'])test(category+': retries cannot change or duplicate a saved price, and stale competing completions conflict',async t=>{
  const f=setup(t),work=await assign(f,job(f,category)),requestId=randomUUID();
  let r=await finish(f,work,2,{completionWage:'12.50',requestId});assert.equal(r.status,201,JSON.stringify(r));
  assert.equal((await finish(f,work,2,{completionWage:12.5,requestId})).status,200);
  for(const completionWage of [undefined,0,13])assert.equal((await finish(f,work,2,{completionWage,requestId})).status,409);
  assert.equal((await finish(f,work,2,{completionWage:12.5})).status,409);assert.equal((await account(f)).data.totals.earned,25);
});
test('invalid amounts and overflow fail before any completion or stock change',async t=>{
  const f=setup(t),work=await assign(f,job(f,'sfifa')),before=JSON.stringify(f.stocks);
  for(const completionWage of [-1,'1.001',null,true,'x',999999999.99]){const r=await finish(f,work,10,{completionWage});assert.equal(r.status,400,JSON.stringify(r));assert.equal(r.data.fields.completionWage,'invalidCompletionWage');}
  assert.equal(JSON.stringify(f.stocks),before);
});
test('a completion-only employee cannot change or read wages but can still complete at the saved price',async t=>{
  const f=setup(t),work=await assign(f,job(f,'brim'));Object.assign(f.staff,{moduleAccess:['workers'],operationPermissions:{workers:['complete','details']}});const actor={id:employee,role:'Employe'};
  assert.equal((await finish(f,work,1,{completionWage:20},actor)).status,403);
  const r=await finish(f,work,1,{},actor);assert.equal(r.status,201,JSON.stringify(r));assert.equal(r.data.completions[0].earningAmount,undefined);
  const current=(await finish(f,r.data,1,{completionWage:20})).data;const listed=await request(path(f)+'?category=brim',undefined,actor);assert.equal(listed.status,200);assert.equal(listed.data.works[0].completions[1].completionWage,undefined);assert.equal(current.completions[1].completionWage,20);
});
test('the stored history rejects an earning amount that does not match its override',async t=>{
  const f=setup(t),work=await assign(f,job(f,'brim'));await finish(f,work,2,{completionWage:25});const document=new WorkerWork(f.records[0].toObject());document.completions[0].earningAmount=999;await assert.rejects(document.validate(),/completion/i);
});
test('earning calculation rejects an invalid override rather than trusting a supplied earning amount',()=>{
  assert.throws(()=>workerCompletionEarning({category:'brim',unitWage:10,completedQuantity:0},1,new Date(),undefined,-1),/invalidWork/);
});
