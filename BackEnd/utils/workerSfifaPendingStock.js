import SfifaStock from '../models/SfifaStock.js';
import TailoringOrder from '../models/TailoringOrder.js';
import { resumeTailoringFabricStock } from './tailoringFabricStockStandalone.js';

// A standalone order releases its worker quota before its final order write.
// Finish that durable operation before another request can reuse the quota,
// complete the work, or move it to another stock group.
export async function readyWorkerSfifaStock(stock, { operationId, session } = {}) {
  const markers = (stock?.tailoringStockOperations || []).filter(marker => !marker.returnedAt && marker.operationId !== operationId && marker.workerBefore?.length);
  if (!markers.length) return stock;
  const pending = await TailoringOrder.find({ idAdmin: stock.idAdmin, _id: { $in: markers.map(marker => marker.orderId) }, 'stockOperation.id': { $in: markers.map(marker => marker.operationId) } }).select('_id stockOperation');
  let changed = false;
  for (const row of pending) {
    if (!markers.some(marker => String(marker.orderId) === String(row._id) && marker.operationId === row.stockOperation?.id)) continue;
    if (session) throw Object.assign(new Error('sfifaStockUnavailable'), { status: 409 });
    const order = await TailoringOrder.findOne({ _id: row._id, idAdmin: stock.idAdmin });
    if (!order?.stockOperation) continue;
    await resumeTailoringFabricStock(order); changed = true;
  }
  return changed ? SfifaStock.findOne({ _id: stock._id, idAdmin: stock.idAdmin }) : stock;
}
