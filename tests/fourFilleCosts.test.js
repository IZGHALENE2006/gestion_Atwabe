import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import Order from '../BackEnd/models/TailoringOrder.js';
import ShirtSettings from '../BackEnd/models/ShirtCostSettings.js';
import JabadorSettings from '../BackEnd/models/JabadorCostSettings.js';
import MalakiyaSettings from '../BackEnd/models/MalakiyaCostSettings.js';
import { djellabaFixture, garment, orderInput, owner, otherOwner, employee } from './helpers/djellabaCostsFixture.js';
import { tailoringPieceAmounts } from '../shared/tailoringDelivery.js';
import { fourFilleCostsTotal, expensesWithFourFille } from '../shared/tailoringFourFilleCosts.js';
import { tailoringProfitEntries, summarizeTailoringProfits } from '../shared/tailoringProfits.js';
const secret=process.env.JWT_SECRET,admin={id:owner,role:'admin'};
let server,base;
before(async()=>{process.env.JWT_SECRET='isolated-four-fille-costs';server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base='http://127.0.0.1:'+server.address().port+'/tailoring-orders';});
after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));if(secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=secret;});
async function request(path='',body,method=body===undefined?'GET':'POST',actor=admin){const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+jwt.sign(actor,process.env.JWT_SECRET),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};}
const rates={thinSfifaCostPrice:25,thinSfifaPrice:100,thickSfifaCostPrice:50,thickSfifaPrice:160,laborPrice:0,fourFillePrice:20,fourFilleCostPrice:7.25};
const settingsPath=type=>'/cost-settings?garment='+type+'&pricingVersion=3';
function setup(t,type='djellaba',extra={}){
  const f=djellabaFixture(t);f.seedSettings({...rates,...extra});
  if(type==='djellaba')return {...f,row:()=>f.settings.get(owner)};
  const Model={shirts:ShirtSettings,jabador:JabadorSettings,malakiya:MalakiyaSettings}[type];let row=new Model({idAdmin:owner,updatedBy:owner,__v:0,...rates,...extra});
  t.mock.method(Model,'findOne',async scope=>String(scope.idAdmin)===owner?new Model(row.toObject()):null);
  t.mock.method(Model.prototype,'save',async function(){await this.validate();if(this.__v!==row.__v)throw Object.assign(new Error('Conflict'),{name:'VersionError'});this.__v++;row=new Model(this.toObject());return this;});
  return {...f,row:()=>row};
}
function input(type='djellaba',version=0,patch={}){
  const shirts=type==='shirts';
  return orderInput({garmentType:type,paidAmount:0,...(shirts?{automaticCosting:undefined,expenseAmount:30}:{salePricingVersion:3,costSettingsVersion:version}),adjustments:{version:1,fourFilleUnitPrice:20,settingsVersion:version,discount:{type:'amount',value:0}},items:[true,false,true].map(fourFille=>garment({price:100,fourFille,...(shirts?{shirtType:'قميص'}:{})})),...patch});
}
async function create(body){const r=await request('',body);assert.equal(r.status,201,JSON.stringify(r));return r.data;}
function editing(order,patch={}){return {...order,version:order.__v,automaticCosting:Boolean(order.costing),salePricingVersion:order.costing?.pricingVersion,costSettingsVersion:order.costing?.settingsVersion,expenseAmount:order.adjustments?.baseExpenseAmount??order.expenseAmount,items:order.items.map(item=>({...item,price:item.pricing.basePrice,fourFille:item.pricing.fourFille,discount:item.pricing.discount,fabricUnitPrice:item.costs?.fabricUnitPrice??0})),...patch};}

test('4fille costs count checked pieces once, round in centimes and guard overflowing expenses',()=>{
  const items=[{fourFille:true},{fourFille:false},{pricing:{fourFille:true}}];assert.equal(fourFilleCostsTotal(items,7.25),14.5);assert.equal(expensesWithFourFille(25,items,7.25),39.5);assert.equal(fourFilleCostsTotal(items,.01),.02);assert.equal(fourFilleCostsTotal(items),0);assert.equal(expensesWithFourFille(999999999.99,items,1),null);
});
test('editing the checkbox takes precedence over its previously saved pricing snapshot',()=>{
  assert.equal(fourFilleCostsTotal([{fourFille:false,pricing:{fourFille:true}}],7.25),0);
  assert.equal(fourFilleCostsTotal([{fourFille:true,pricing:{fourFille:false}}],7.25),7.25);
});
for(const type of ['djellaba','jabador','malakiya','shirts'])test(type+': independent cost and sale settings produce expenses and profit for selected pieces only',async t=>{
  setup(t,type);const order=await create(input(type));assert.equal(order.totalPrice,340);assert.equal(order.adjustments.fourFilleUnitCost,7.25);assert.equal(order.adjustments.fourFilleUnitPrice,20);
  assert.equal(order.adjustments.baseExpenseAmount,type==='shirts'?30:75);assert.equal(order.expenseAmount,type==='shirts'?44.5:89.5);assert.equal(order.profitAmount,type==='shirts'?295.5:250.5);
  assert.equal(order.customerReceipt.totalPrice,340);assert.deepEqual(order.customerReceipt.items.map(item=>item.pricing.fourFilleAmount),[20,0,20]);
  const receipt=JSON.stringify(order.customerReceipt);assert.ok(!receipt.includes('fourFilleUnitCost'));assert.ok(!receipt.includes('baseExpenseAmount'));assert.ok(!receipt.includes('expenseAmount'));
  if(type!=='shirts')assert.deepEqual(tailoringPieceAmounts(order).map(row=>row.expenseAmount),[32.25,25,32.25]);
});
for(const type of ['djellaba','jabador','malakiya','shirts'])test(type+': saving one rate preserves the other, supports retries and checks stale versions and invalid costs',async t=>{
  const f=setup(t,type),url=settingsPath(type);let r=await request(url);assert.equal(r.data.fourFillePrice,20);assert.equal(r.data.fourFilleCostPrice,7.25);
  const body={rates:r.data.rates,fourFilleCostPrice:'8,50',version:0};r=await request(url,body,'PUT');assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.fourFilleCostPrice,8.5);assert.equal(r.data.fourFillePrice,20);assert.equal(r.data.version,1);
  assert.equal((await request(url,body,'PUT')).status,200);assert.equal((await request(url,{...body,fourFilleCostPrice:9},'PUT')).status,409);
  for(const fourFilleCostPrice of [-1,'0.001',true,null,'']){const bad=await request(url,{...body,version:1,fourFilleCostPrice},'PUT');assert.equal(bad.status,400,JSON.stringify(bad));assert.equal(bad.data.fields.fourFilleCostPrice,'invalidMoney');}
  r=await request(url,{rates:r.data.rates,fourFillePrice:0,version:1},'PUT');assert.equal(r.status,200);assert.equal(r.data.fourFilleCostPrice,8.5);assert.equal(r.data.fourFillePrice,0);assert.equal(f.row().fourFilleCostPrice,8.5);
});
for(const type of ['djellaba','shirts'])test(type+': edits retain the saved cost and sale prices after settings change and never add costs twice',async t=>{
  const f=setup(t,type);let order=await create(input(type));const originalReceipt=structuredClone(order.customerReceipt),expense=order.expenseAmount;
  const r=await request(settingsPath(type),{rates:type==='shirts'?{}:rates,fourFilleCostPrice:90,fourFillePrice:200,version:0},'PUT');assert.equal(r.status,200);
  let updated=await request('/'+order._id,editing(order,{phone:'0698765432'}),'PUT');assert.equal(updated.status,200,JSON.stringify(updated));order=updated.data;
  assert.equal(order.expenseAmount,expense);assert.equal(order.adjustments.fourFilleUnitCost,7.25);assert.equal(order.adjustments.fourFilleUnitPrice,20);assert.deepEqual(order.customerReceipt,originalReceipt);
  const body=editing(order);body.items[0].fourFille=false;updated=await request('/'+order._id,body,'PUT');assert.equal(updated.status,200,JSON.stringify(updated));assert.equal(updated.data.totalPrice,320);assert.equal(updated.data.expenseAmount,expense-7.25);
  assert.equal(f.orders.get(order._id).adjustments.fourFilleUnitCost,7.25);
});
test('a cost-only settings change rejects a stale order quote, while forged order cost fields never replace the trusted rate',async t=>{
  setup(t);const stale=input();let r=await request(settingsPath('djellaba'),{rates,fourFilleCostPrice:15,version:0},'PUT');assert.equal(r.status,200);
  r=await request('',stale);assert.equal(r.status,409);assert.equal(r.data.message,'costSettingsChanged');
  const body=input('djellaba',1);body.adjustments.fourFilleUnitCost=0;body.adjustments.baseExpenseAmount=0;body.expenseAmount=0;const order=await create(body);assert.equal(order.adjustments.fourFilleUnitCost,15);assert.equal(order.expenseAmount,105);
});
test('legacy saved orders without a cost snapshot retain zero 4fille costs after prices are configured',async t=>{
  const f=setup(t,'djellaba',{fourFilleCostPrice:0});let order=await create(input());const old=f.orders.get(order._id);old.adjustments.fourFilleUnitCost=undefined;old.adjustments.baseExpenseAmount=undefined;await old.validate();
  f.row().fourFilleCostPrice=70;f.row().fourFillePrice=90;f.row().__v=1;
  const listed=await request();order=listed.data.orders.find(row=>row._id===order._id);const r=await request('/'+order._id,editing(order,{phone:'0698765432'}),'PUT');assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.expenseAmount,75);assert.equal(r.data.totalPrice,340);assert.equal(r.data.adjustments.fourFilleUnitCost,0);
});
test('partial deliveries attribute the 4fille cost to its actual piece and recognize only delivered profit',async t=>{
  setup(t);let order=await create(input('djellaba',0,{paidAmount:340}));
  for(const [index,expense,profit] of [[1,25,75],[0,32.25,87.75],[2,32.25,87.75]]){const r=await request('/'+order._id+'/deliver',{version:order.__v,requestId:randomUUID(),lineIds:[order.items[index].lineId],paymentAmount:0,deliverOnCredit:false});assert.equal(r.status,200,JSON.stringify(r));order=r.data;const batch=order.deliveryBatches.at(-1);assert.equal(batch.financials.expenseAmount,expense);assert.equal(batch.financials.revenueAmount-expense,profit);}
  const totals=summarizeTailoringProfits(tailoringProfitEntries([order],'all'));assert.equal(totals.profitAmount,250.5);assert.equal(totals.expenseAmount,89.5);
});
test('discounts reduce revenue while preserving 4fille costs, including a negative 4fille margin',async t=>{
  setup(t,'djellaba',{fourFilleCostPrice:30});const body=input();body.adjustments.discount={type:'amount',value:40};body.items[0].discount={type:'percent',value:50};const order=await create(body);assert.equal(order.totalPrice,240);assert.equal(order.expenseAmount,135);assert.equal(order.profitAmount,105);
});
test('invalid expense snapshots and overflowing selected costs fail without saving an order',async t=>{
  const f=setup(t);const order=await create(input()),stored=f.orders.get(order._id).toObject();
  for(const mutate of [row=>{row.expenseAmount=1;},row=>{row.adjustments.fourFilleUnitCost=-1;},row=>{row.adjustments.baseExpenseAmount=0;}]){const copy=structuredClone(stored);mutate(copy);await assert.rejects(new Order(copy).validate());}
  f.row().fourFilleCostPrice=999999999.99;const r=await request('',input());assert.equal(r.status,400,JSON.stringify(r));assert.equal(f.orders.size,1);
});
test('4fille cost settings respect permissions and owner scoping and remain unavailable for trousers',async t=>{
  const f=setup(t);Object.assign(f.staff,{moduleAccess:['tailoring'],operationPermissions:{tailoring:['view','add']}});
  assert.equal((await request(settingsPath('djellaba'),{rates,fourFilleCostPrice:9,version:0},'PUT',{id:employee,role:'Employe'})).status,403);
  const other=await request(settingsPath('djellaba'),undefined,'GET',{id:otherOwner,role:'admin'});assert.equal(other.data.fourFilleCostPrice,0);
  const trousers=await request(settingsPath('trousers'),{rates:{regularLaborPrice:10,qandrissiLaborPrice:20},fourFilleCostPrice:0,version:null},'PUT');assert.equal(trousers.status,400);assert.equal(trousers.data.fields.fourFilleCostPrice,'invalidFourFille');
});
