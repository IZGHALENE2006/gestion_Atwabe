import Product from '../../BackEnd/models/productModel.js';
import Category from '../../BackEnd/models/Category.js';
import WorkerWork from '../../BackEnd/models/WorkerWork.js';
import { creditCheckoutFixture, owner } from './creditCheckoutFixture.js';
import { memoryQuery, matches, update } from './modelMemory.js';

export const categoryId = '999999999999999999999999';
export const machineId = 'a11111111111111111111111', finishingId = 'a22222222222222222222222', laundryId = 'a33333333333333333333333', trousersId = 'a44444444444444444444444';
export const lineIds = ['b11111111111111111111111', 'b22222222222222222222222'];
export function readySourceWorks() {
  const materials = lineIds.map((lineId,index) => ({ lineId, fabricType: 'قطن', fabricReference: 'F-12', fabricColor: index ? 'أزرق' : 'أحمر', meters: 2.5, size: 'L', modelNumber: 4, sfifaWidth: 'thin', sfifaCode: 12, sfifaMeters: 3 }));
  const base = { idAdmin: owner, workerId: 'c11111111111111111111111', workType: 'shop', garmentType: 'djellaba', quantity: 2, completedQuantity: 1, __v: 0, completions: [{ lineIds: [lineIds[1]], quantity: 1, date: new Date('2026-11-12T10:00:00Z') }] };
  return [
    { ...base, _id: machineId, category: 'machine', productName: 'جلابة المحل', materials },
    { ...base, _id: finishingId, category: 'finishing', shopFlow: { originId: machineId, materials, lineIds } },
    { ...base, _id: laundryId, category: 'mesbanto', shopFlow: { originId: machineId, materials, lineIds } },
    { ...base, _id: trousersId, category: 'trousers', garmentType: 'trousers', trouserType: 'regular', shopTrouser: { fabricType: 'كتان', fabricReference: 'T-1', size: 'XL', length: 90, metersPerPiece: 1.3, colors: lineIds.map((colorId,index) => ({ colorId, name: index ? 'أسود' : 'أبيض' })) }, completions: [{ shopTrouserColorIds: [lineIds[0]], quantity: 1, date: new Date('2026-11-13T12:00:00Z') }] },
  ];
}
export function shopReadyFixture(t) {
  const f = creditCheckoutFixture(t), works = structuredClone(readySourceWorks()), clone = value => value ? structuredClone(value) : null;
  t.mock.method(Category, 'findOne', scope => memoryQuery(() => scope._id === categoryId && String(scope.idAdmin) === owner ? new Category({ _id: categoryId, idAdmin: owner, name: 'إنتاج المحل' }) : null));
  t.mock.method(WorkerWork, 'find', scope => memoryQuery(() => works.filter(row => matches(row,scope)).map(clone)));
  t.mock.method(WorkerWork, 'findOne', scope => memoryQuery(() => clone(works.find(row => matches(row,scope)))));
  t.mock.method(WorkerWork, 'findOneAndUpdate', (scope, change) => memoryQuery(() => {
    if (f.controls.cancelBeforeReserve) { f.controls.cancelBeforeReserve = false; const row = works.find(row => String(row._id) === String(scope._id)); row.deletedAt = new Date(); row.__v++; }
    const row = works.find(row => matches(row,scope)); if (!row) return null; update(row,change); return clone(row);
  }));
  const create = Product.create;
  t.mock.method(Product, 'create', async values => {
    if (f.controls.failReadySource === values.shopReady?.sourceKey) { delete f.controls.failReadySource; throw Error('Simulated product write failure'); }
    const result = await create(values);
    if (f.controls.readyAfterCommit) { delete f.controls.readyAfterCommit; throw Error('Simulated lost response'); }
    return result;
  });
  return { ...f, works };
}
