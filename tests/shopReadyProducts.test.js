import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from '../BackEnd/node_modules/jsonwebtoken/index.js';
import app from '../BackEnd/app.js';
import Employee from '../BackEnd/models/EmployeModele.js';
import { readyShopPieces, validateReadyImport } from '../shared/shopReadyProducts.js';
import { employeeCanRequest } from '../shared/employeePermissions.js';
import { readySourceWorks, shopReadyFixture, categoryId, machineId, laundryId, trousersId, lineIds } from './helpers/shopReadyFixture.js';
import { owner, otherOwner, employeeId } from './helpers/creditCheckoutFixture.js';

let server, base; const previousSecret = process.env.JWT_SECRET;
before(async () => { process.env.JWT_SECRET = 'isolated-ready-shop'; server = app.listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
const admin = { id: owner, role: 'admin' }, staff = { id: employeeId, role: 'Employe', idAdmin: otherOwner };
async function request(path, body, actor = admin, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(base + path, { method, headers: { ...(actor ? { Authorization: 'Bearer ' + jwt.sign(actor,process.env.JWT_SECRET) } : {}), ...(body === undefined ? {} : { 'Content-Type':'application/json' }) }, ...(body === undefined ? {} : { body:JSON.stringify(body) }) });
  return { status:response.status, data:await response.json() };
}
const key = machineId + ':' + lineIds[1], trouserKey = trousersId + ':' + lineIds[0];
const input = (items = [{ sourceKey:key, cost:180, salePrice:300, wholesalePrice:250 }]) => ({ categoryId, items });
const intake = (body = input(), actor) => request('/Product/ready-shop',body,actor);

test('only independently finished shop garments become ready: all three djellaba stages, trousers completed color, no client work', () => {
  const works = readySourceWorks(), pieces = readyShopPieces(works);
  assert.deepEqual(pieces.map(piece => piece.sourceKey),[key,trouserKey]);
  assert.equal(pieces[0].pieceNumber,2); assert.equal(pieces[0].fabricColor,'أزرق'); assert.equal(pieces[0].barcode,'SW-' + machineId.toUpperCase() + '-002');
  assert.equal(pieces[1].fabricColor,'أبيض'); assert.equal(pieces[1].length,90); assert.match(pieces[1].barcode,/^ST-/);
  works[2].completions=[]; works[2].completedQuantity=0; assert.deepEqual(readyShopPieces(works).map(piece=>piece.sourceKey),[trouserKey]);
  works[3].workType='client'; assert.deepEqual(readyShopPieces(works),[]);
});
test('deleted, relocating, pending stock and unfinished finishing stages cannot enter products', () => {
  for (const patch of [{ deletedAt:new Date() },{ relocatedAt:new Date() },{ materialStatus:'pending' }]) { const works=readySourceWorks(); Object.assign(works[2],patch); assert.deepEqual(readyShopPieces(works).map(piece=>piece.sourceKey),[trouserKey]); }
  const works=readySourceWorks(); works[1].completedQuantity=0; works[1].completions=[]; works[3].trouserStockOperations=[{state:'reserving'}]; assert.deepEqual(readyShopPieces(works),[]);
});
test('legacy jobs are available only after complete djellaba workflow; each piece still receives a distinct barcode', () => {
  const works=readySourceWorks().slice(0,3).map(work=>({...work,materials:undefined,shopFlow:work.shopFlow?{originId:machineId}:undefined,completedQuantity:2}));
  const pieces=readyShopPieces(works); assert.equal(pieces.length,2); assert.equal(new Set(pieces.map(piece=>piece.barcode)).size,2); works[2].completedQuantity=1; assert.deepEqual(readyShopPieces(works),[]);
});
test('manual costs use exact cents and reject empty, invalid, duplicate or oversized selections', () => {
  assert.deepEqual(validateReadyImport(input([{sourceKey:key,cost:'180,25',salePrice:'300.50',wholesalePrice:''}])).items[0],{sourceKey:key,cost:180.25,salePrice:300.5,wholesalePrice:null});
  for (const cost of ['',true,-1,'1.001',Infinity]) assert.throws(()=>validateReadyImport(input([{sourceKey:key,cost,salePrice:300}])));
  for(const body of [input([]),input(Array(51).fill(input().items[0])),input([input().items[0],input().items[0]]),{...input(),categoryId:otherOwner+'x'}]) assert.throws(()=>validateReadyImport(body));
});
test('intake trusts source details, manually sets complete cost, preserves barcode, and changes no source stock or wages', async t => {
  const f=shopReadyFixture(t), before=JSON.stringify(f.works.map(work=>({...work,readyProductReservations:undefined,__v:undefined}))), result=await intake({...input(),quantite:99,barcode:'FORGED',items:[{...input().items[0],fabricColor:'FORGED',quantity:100}]});
  assert.equal(result.status,201,JSON.stringify(result)); const product=result.data.products[0];
  assert.equal(product.quantite,1); assert.equal(product.prix_achat,180); assert.equal(product.prix_vente,300); assert.equal(product.profite,120); assert.equal(product.shopReady.fabricColor,'أزرق'); assert.match(product.barcode,/-002$/); assert.equal(product.shopReady.addedByName,'صاحب المحل');
  assert.equal(JSON.stringify(f.works.map(work=>({...work,readyProductReservations:undefined,__v:undefined}))),before); assert.equal(f.actor().ventes.length,0); assert.equal(f.actor().Facture.length,0);
  assert.equal(f.works.find(work=>work._id===laundryId).readyProductReservations.length,1); assert.deepEqual((await request('/Product/ready-shop')).data.pieces.map(piece=>piece.sourceKey),[trouserKey]);
});
test('concurrent retries, lost response and later sold stock never duplicate or replenish a physical piece', async t => {
  const f=shopReadyFixture(t); f.controls.readyAfterCommit=true; assert.equal((await intake()).status,500);
  const replies=await Promise.all([intake(),intake(),intake()]); assert.ok(replies.every(reply=>reply.status===201)); assert.equal(f.products().length,3);
  const product=f.products().find(row=>row.shopReady); product.quantite=0; assert.equal((await intake()).status,201); assert.equal(f.products().find(row=>row.shopReady).quantite,0);
  assert.equal((await intake(input([{...input().items[0],cost:181}]))).status,409); assert.equal(f.works[2].readyProductReservations.length,1);
});
test('a partially saved batch resumes its pending piece with the original price and actor', async t => {
  const f=shopReadyFixture(t), body=input([...input().items,{sourceKey:trouserKey,cost:90,salePrice:150,wholesalePrice:null}]); f.controls.failReadySource=trouserKey;
  assert.equal((await intake(body)).status,500); assert.equal(f.products().length,3);
  const list=await request('/Product/ready-shop'); assert.equal(list.data.pieces.length,1); assert.deepEqual(list.data.pieces[0].reservation,{categoryId,cost:90,salePrice:150,wholesalePrice:null});
  assert.equal((await intake(input([{sourceKey:trouserKey,cost:91,salePrice:150}]))).status,409);
  assert.equal((await intake(body)).status,201); assert.equal(f.products().length,4); assert.equal(f.works[3].readyProductReservations.length,1);
});
test('cancellation winning the source version race prevents adding the piece', async t => {
  const f=shopReadyFixture(t); f.controls.cancelBeforeReserve=true; assert.equal((await intake()).status,409); assert.equal(f.products().length,2); assert.equal(f.works[2].readyProductReservations,undefined);
});
test('ready products cannot be restocked or have barcode/quantity forged; archiving permanently prevents reimport', async t => {
  const f=shopReadyFixture(t), result=await intake(), product=result.data.products[0];
  assert.equal((await request('/Product/'+product._id+'/restocks',{requestId:randomUUID(),quantite:2,prix_achat:100,prix_vente_base:300})).data.message,'readyStockLocked');
  const values={...product,categorie:categoryId};
  for(const patch of [{quantite:2},{barcode:'FORGED'}]) assert.equal((await request('/Product/Update/'+product._id,{...values,...patch},admin,'PUT')).data.message,'readyStockLocked');
  assert.equal((await request('/Product/Update/'+product._id,{...values,prix_vente:350},admin,'PUT')).status,200);
  assert.equal((await request('/Product/Delete/'+product._id,undefined,admin,'DELETE')).status,200);
  assert.ok(f.products().find(row=>String(row._id)===product._id).shopReady.archivedAt); assert.ok(!(await request('/Product/Get')).data.some(row=>row._id===product._id));
  assert.equal((await intake()).status,201); assert.equal(f.products().length,3); assert.equal(f.products().at(-1).quantite,0); assert.equal((await request('/Product/ready-shop')).data.pieces.length,1);
});
for(const credit of [false,true]) test((credit?'credit':'cash')+' sale uses the manually entered full cost and the ready piece stock exactly once', async t => {
  const f=shopReadyFixture(t), product=(await intake()).data.products[0], body={requestId:randomUUID(),cart:[{id:product._id,qty:1,price:0.01}],amountPaid:credit?50:300,...(credit?{customerId:String(f.customer._id)}:{})};
  const result=await request(credit?'/addVentes/credit':'/addVentes',body); assert.equal(result.status,201,JSON.stringify(result)); assert.equal(result.data.facture.TotalPrix,300); assert.equal(result.data.lastVentes[0].profite,120); assert.equal(result.data.facture.Product[0].code,product.barcode); assert.equal(f.products().at(-1).quantite,0);
  assert.equal((await request(credit?'/addVentes/credit':'/addVentes',body)).status,201); assert.equal(f.actor().ventes.length,1);
});
test('owner scope and explicit add permission protect listing, intake and recorded employee identity', async t => {
  const f=shopReadyFixture(t); assert.equal((await intake(input(),null)).status,401); assert.equal((await intake(input(),{id:otherOwner,role:'admin'})).status,400);
  const account=f.rows(Employee).find(row=>String(row._id)===employeeId); account.moduleAccess=['products']; account.operationPermissions={products:['details']};
  assert.equal((await request('/Product/ready-shop',undefined,staff)).status,403); assert.equal((await intake(input(),staff)).status,403);
  account.operationPermissions={products:['add']}; const result=await intake(input(),staff); assert.equal(result.status,201,JSON.stringify(result)); assert.equal(result.data.products[0].shopReady.addedBy,employeeId); assert.equal(result.data.products[0].shopReady.addedByName,'خديجة');
  const permission={moduleAccess:['products'],operationPermissions:{products:['add']}}; assert.equal(employeeCanRequest(permission,'GET','/Product/ready-shop'),true); assert.equal(employeeCanRequest(permission,'POST','/Product/ready-shop'),true); assert.equal(employeeCanRequest(permission,'DELETE','/Product/ready-shop'),false);
});
test('unfinished pieces, forged sources, foreign categories and duplicate barcodes cause no intake writes', async t => {
  const f=shopReadyFixture(t);
  for(const body of [input([{sourceKey:machineId+':'+lineIds[0],cost:10,salePrice:20}]),{...input(),categoryId:otherOwner},input([{sourceKey:otherOwner+':'+lineIds[0],cost:10,salePrice:20}])]) assert.ok([400,409].includes((await intake(body)).status));
  f.products()[0].barcode='SW-'+machineId.toUpperCase()+'-002'; assert.equal((await intake()).data.message,'readyBarcodeUsed'); assert.equal(f.products().length,2); assert.ok(f.works.every(work=>!work.readyProductReservations));
});
