import { tailoringMoneyCents } from './tailoring.js';
import { workerMaterialPending, workerMaterialRows, workerHasPieceSelection } from './workerMaterials.js';
import { SHOP_FLOW_GARMENTS, shopFlowOriginId } from './workerShopFlow.js';
import { workerWorkCompleted, workerWorkGarmentType, workerWorkType, validateWorkerWork } from './workerWork.js';

export function workerTransferCategory(work) {
  if (!work || work.deletedAt || work.relocatedAt) return null;
  const type = workerWorkGarmentType(work);
  if (workerWorkType(work) === 'client') {
    if (!work.tailoring) return null;
    if (work.category === 'shirts' && type === 'shirts') return 'mesbanto';
    if (!SHOP_FLOW_GARMENTS.includes(type)) return null;
  } else if (!SHOP_FLOW_GARMENTS.includes(type) || !shopFlowOriginId(work)) return null;
  return work.category === 'machine' ? 'finishing' : work.category === 'finishing' ? 'mesbanto' : null;
}

export function workerCanTransfer(work) {
  if (!workerTransferCategory(work) || workerMaterialPending(work) || work.editPending) return false;
  if (workerWorkType(work) === 'client' || !workerHasPieceSelection(work)) return workerWorkCompleted(work);
  return work.completedQuantity > 0;
}

// Scope the existing assignment options to this source job. In particular, two
// finishing jobs may share a machine origin but contain different pieces.
export function workerTransferChoices(work, response) {
  if (!workerTransferCategory(work)) return [];
  if (workerWorkType(work) === 'client') {
    const order = response.orders?.find(row => String(row._id) === String(work.tailoring.orderId));
    const ids = new Set(work.tailoring.lineIds);
    return (order?.items || []).filter(item => ids.has(item.lineId)).map(item => ({
      key: item.lineId, lineId: item.lineId, number: item.number,
      fabricType: item.fabricType, fabricColor: item.fabricColor, quantity: 1,
      available: Boolean(item.available && workerCanTransfer(work)), blockedBy: item.blockedBy || [],
    }));
  }
  const origin = response.works?.find(row => String(row._id) === shopFlowOriginId(work));
  if (!origin) return [];
  if (!origin.pieces) return [{ key: 'all', fabricType: work.productName, quantity: work.quantity, available: Boolean(origin.available && workerCanTransfer(work)) }];
  const materials = workerMaterialRows(work), ids = new Set(materials.map(row => row.lineId));
  const completed = new Set(workerWorkCompleted(work) ? [...ids] : (work.completions || []).flatMap(event => event.lineIds || []));
  return origin.pieces.filter(piece => ids.has(piece.lineId) && (!piece.sourceWorkId || String(piece.sourceWorkId) === String(work._id))).map(piece => {
    const item = materials.find(row => row.lineId === piece.lineId);
    return { key: piece.lineId, lineId: piece.lineId, number: piece.pieceNumber, barcode: piece.barcode,
      fabricType: item?.fabricType, fabricColor: item?.fabricColor, size: item?.size, quantity: 1,
      available: Boolean(piece.available && completed.has(piece.lineId) && workerCanTransfer(work)), reason: piece.reason,
    };
  });
}

export function workerTransferInput(work, choices, selectedKeys, unitWage) {
  const category = workerTransferCategory(work), selected = new Set(Array.isArray(selectedKeys) ? selectedKeys : []);
  if (!workerCanTransfer(work) || !Array.isArray(selectedKeys) || !selectedKeys.length || selected.size !== selectedKeys.length || selectedKeys.some(id => !choices.some(row => row.key === id && row.available))) throw Object.assign(new Error('invalidWork'), { fields: { lineIds: 'chooseGarments' } });
  if (tailoringMoneyCents(unitWage) === null) throw Object.assign(new Error('invalidWork'), { fields: { unitWage: 'invalidWage' } });
  const rows = choices.filter(row => selected.has(row.key));
  const sourceIds = new Set(work.tailoring?.lineIds || workerMaterialRows(work).map(row => row.lineId));
  if (rows.some(row => row.lineId && !sourceIds.has(row.lineId))) throw Object.assign(new Error('invalidWork'), { fields: { lineIds: 'chooseGarments' } });
  return validateWorkerWork({ category, workType: workerWorkType(work), unitWage,
    ...(work.tailoring ? { orderId: String(work.tailoring.orderId), lineIds: rows.map(row => row.lineId) }
      : { shopOriginId: shopFlowOriginId(work), garmentType: workerWorkGarmentType(work), ...(rows[0].lineId ? { lineIds: rows.map(row => row.lineId) } : {}) }),
  });
}
