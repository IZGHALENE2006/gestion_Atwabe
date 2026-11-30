import { workerMaterialRows, workerMaterialPending } from './workerMaterials.js';
import { completedTrouserColorIds } from './workerShopTrousers.js';
import { shopPieceBarcode } from './workerShopFlow.js';
import { tailoringMoneyCents } from './tailoring.js';

export const READY_GARMENT_TYPES = ['djellaba', 'trousers'];
const active = work => !work.deletedAt && !work.relocatedAt && !work.editPending && !workerMaterialPending(work);
const id = value => String(value || '');
const completeLines = work => new Set(!active(work) ? [] : work.completedQuantity === work.quantity
  ? workerMaterialRows(work).map(row => row.lineId)
  : (work.completions || []).flatMap(event => event.lineIds || []));
const safeQuantity = work => Number.isSafeInteger(work.quantity) && work.quantity > 0 && work.quantity <= 1000;

export function readyShopPieces(works) {
  const result = [], current = works.filter(work => active(work) && work.workType !== 'client');
  for (const origin of current) {
    if (!safeQuantity(origin)) continue;
    if (origin.category === 'machine' && origin.garmentType === 'djellaba') {
      const rows = workerMaterialRows(origin), machineDone = completeLines(origin);
      const stages = category => current.filter(work => work.category === category && id(work.shopFlow?.originId) === id(origin._id));
      const finishing = stages('finishing'), laundry = stages('mesbanto');
      const detailed = rows.length === origin.quantity;
      if (!detailed && (origin.completedQuantity !== origin.quantity || !['finishing','mesbanto'].every(category => stages(category).some(work => work.completedQuantity === work.quantity && work.quantity === origin.quantity)))) continue;
      const pieces = detailed ? rows : Array.from({ length: origin.quantity }, (_, index) => ({ lineId: 'piece-' + (index + 1) }));
      for (const [index, row] of pieces.entries()) {
        const finish = finishing.find(work => detailed ? completeLines(work).has(row.lineId) : work.completedQuantity === origin.quantity);
        const wash = laundry.find(work => detailed ? completeLines(work).has(row.lineId) : work.completedQuantity === origin.quantity);
        if ((detailed && !machineDone.has(row.lineId)) || !finish || !wash) continue;
        result.push({ sourceKey: id(origin._id) + ':' + row.lineId, originId: id(origin._id), lineId: row.lineId, garmentType: 'djellaba',
          pieceNumber: index + 1, barcode: shopPieceBarcode(origin, index + 1), productName: origin.productName || '',
          fabricType: row.fabricType || '', fabricColor: row.fabricColor || '', fabricReference: row.fabricReference || '',
          meters: row.meters, size: row.size || '', modelNumber: row.modelNumber,
          sfifaWidth: row.sfifaWidth || '', sfifaFamily: row.sfifaFamily || '', sfifaCode: row.sfifaCode, sfifaStyle: row.sfifaStyle || '',
          stageWorkIds: [origin, finish, wash].map(work => id(work._id)), completedAt: wash.completions?.at(-1)?.date || wash.updatedAt || wash.createdAt });
      }
    }
    if (origin.category === 'trousers' && origin.workType === 'shop') {
      if ((origin.trouserStockOperations || []).some(operation => ['reserving','rollingBack'].includes(operation.state))) continue;
      const colors = origin.shopTrouser?.colors || [], completed = new Set(completedTrouserColorIds(origin));
      const detailed = colors.length === origin.quantity;
      const pieces = detailed ? colors : Array.from({ length: origin.quantity }, (_, index) => ({ colorId: 'piece-' + (index + 1) }));
      for (const [index, color] of pieces.entries()) {
        if (detailed ? !completed.has(id(color.colorId)) : index >= origin.completedQuantity) continue;
        const lineId = id(color.colorId);
        result.push({ sourceKey: id(origin._id) + ':' + lineId, originId: id(origin._id), lineId, garmentType: 'trousers', pieceNumber: index + 1,
          barcode: 'ST-' + id(origin._id).toUpperCase() + '-' + String(index + 1).padStart(3,'0'), productName: origin.productName || '',
          fabricType: origin.shopTrouser?.fabricType || '', fabricReference: origin.shopTrouser?.fabricReference || '', fabricColor: color.name || '', colorNumber: color.number || '',
          size: origin.shopTrouser?.size || '', length: origin.shopTrouser?.length, meters: origin.shopTrouser?.metersPerPiece,
          trouserType: origin.trouserType || 'regular', stageWorkIds: [id(origin._id)], completedAt: origin.completions?.at(-1)?.date || origin.updatedAt || origin.createdAt });
      }
    }
  }
  return result;
}

export function validateReadyImport(body) {
  const fields = {}, categoryId = typeof body?.categoryId === 'string' ? body.categoryId.toLowerCase() : '';
  if (!/^[a-f\d]{24}$/.test(categoryId)) fields.categoryId = 'category';
  if (!Array.isArray(body?.items) || !body.items.length || body.items.length > 50) throw Object.assign(new Error('readyInvalidInput'), { status: 400, fields: { items: 'selection' } });
  const seen = new Set();
  const items = body.items.map((item,index) => {
    const sourceKey = typeof item?.sourceKey === 'string' ? item.sourceKey : '';
    if (!/^[a-f\d]{24}:(?:[a-f\d]{24}|piece-[1-9]\d{0,3})$/.test(sourceKey) || seen.has(sourceKey)) fields.items = 'selection';
    seen.add(sourceKey);
    const cost = tailoringMoneyCents(item?.cost), sale = tailoringMoneyCents(item?.salePrice);
    const wholesale = item?.wholesalePrice === '' || item?.wholesalePrice == null ? null : tailoringMoneyCents(item.wholesalePrice);
    if (cost === null) fields['items.' + index + '.cost'] = 'cost';
    if (sale === null) fields['items.' + index + '.salePrice'] = 'salePrice';
    if (wholesale === null && item?.wholesalePrice !== '' && item?.wholesalePrice != null) fields['items.' + index + '.wholesalePrice'] = 'salePrice';
    return { sourceKey, cost: cost / 100, salePrice: sale / 100, wholesalePrice: wholesale === null ? null : wholesale / 100 };
  });
  if (Object.keys(fields).length) throw Object.assign(new Error('readyInvalidInput'), { status: 400, fields });
  return { categoryId, items };
}
