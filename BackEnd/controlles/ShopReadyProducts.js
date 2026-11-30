import { createHash } from 'node:crypto';
import Product from '../models/productModel.js';
import Category from '../models/Category.js';
import WorkerWork from '../models/WorkerWork.js';
import Admin from '../models/AdminModel.js';
import { readyShopPieces, validateReadyImport } from '../../shared/shopReadyProducts.js';
import { productVersionScope } from '../utils/productStock.js';
import { withOrderAssignmentLock } from '../utils/workerAvailability.js';
import { workerMaterialPending } from '../../shared/workerMaterials.js';

const fail = (message, status = 409) => Object.assign(new Error(message), { status });
const hash = value => createHash('sha256').update(value).digest('hex');
async function loadPieces(owner) {
  const works = await WorkerWork.find({ idAdmin: owner, $or: [{ category: 'machine', garmentType: 'djellaba' }, { 'shopFlow.originId': { $exists: true } }, { category: 'trousers', workType: 'shop' }] }).lean();
  return readyShopPieces(works).map(piece => {
    const reservation = works.find(work => String(work._id) === piece.stageWorkIds.at(-1))?.readyProductReservations?.find(row => row.sourceKey === piece.sourceKey);
    return { ...piece, ...(reservation ? { reservation: { categoryId: reservation.categoryId, cost: reservation.cost, salePrice: reservation.salePrice, wholesalePrice: reservation.wholesalePrice } } : {}) };
  });
}

async function reservePiece(owner, input, categoryId, fingerprint, actor) {
  return withOrderAssignmentLock(owner, `shop-flow:${input.sourceKey.split(':')[0]}`, async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const piece = (await loadPieces(owner)).find(row => row.sourceKey === input.sourceKey);
      if (!piece) throw fail('readyPieceUnavailable');
      const terminal = await WorkerWork.findOne({ _id: piece.stageWorkIds.at(-1), idAdmin: owner }).lean();
      if (!terminal || terminal.deletedAt || terminal.relocatedAt || terminal.editPending || workerMaterialPending(terminal) || (terminal.trouserStockOperations || []).some(row => ['reserving', 'rollingBack'].includes(row.state))) throw fail('readyPieceUnavailable');
      const saved = terminal.readyProductReservations?.find(row => row.sourceKey === input.sourceKey);
      if (saved) {
        if (saved.fingerprint !== fingerprint) throw fail('readyAlreadyAdded');
        return { piece, reservation: saved };
      }
      const reservation = { ...input, categoryId, fingerprint, addedAt: new Date(), addedBy: actor.id, addedByName: actor.name };
      const updated = await WorkerWork.findOneAndUpdate({ _id: terminal._id, idAdmin: owner, deletedAt: { $exists: false }, ...productVersionScope(terminal) }, { $push: { readyProductReservations: reservation }, $inc: { __v: 1 } }, { new: true, runValidators: true });
      if (updated) return { piece, reservation };
    }
    throw fail('readyPieceUnavailable');
  });
}
export async function listReadyShopProducts(req, res) {
  try {
    const [pieces, products] = await Promise.all([loadPieces(req.user.idAdmin), Product.find({ idAdmin: req.user.idAdmin, 'shopReady.sourceKey': { $exists: true } }).select('shopReady.sourceKey').lean()]);
    const used = new Set(products.map(product => product.shopReady.sourceKey));
    res.json({ pieces: pieces.filter(piece => !used.has(piece.sourceKey)) });
  } catch { res.status(500).json({ message: 'readyLoadFailed' }); }
}
export async function addReadyShopProducts(req, res) {
  try {
    const { categoryId, items } = validateReadyImport(req.body), owner = req.user.idAdmin;
    const [category, pieces, actor] = await Promise.all([
      Category.findOne({ _id: categoryId, idAdmin: owner }), loadPieces(owner),
      req.employeeAccount || Admin.findById(req.user.id).select('name'),
    ]);
    if (!category) throw fail('readyCategoryMissing', 400);
    const prepared = [];
    for (const input of items) {
      const fingerprint = hash(JSON.stringify({ categoryId, ...input }));
      const existing = await Product.findOne({ idAdmin: owner, 'shopReady.sourceKey': input.sourceKey });
      if (existing) {
        if (existing.shopReady.fingerprint !== fingerprint) throw fail('readyAlreadyAdded');
        prepared.push({ existing }); continue;
      }
      const piece = pieces.find(piece => piece.sourceKey === input.sourceKey);
      if (!piece) throw fail('readyPieceUnavailable');
      if (await Product.findOne({ idAdmin: owner, $or: [{ barcode: piece.barcode }, { 'stockBatches.barcode': piece.barcode }] })) throw fail('readyBarcodeUsed');
      prepared.push({ input, fingerprint });
    }
    // Reserve each physical piece before creating its product. The reservation
    // survives a failed save and also prevents returning its source materials.
    const products = [];
    for (const entry of prepared) {
      let product = entry.existing;
      if (!product) {
      const { input, fingerprint } = entry;
      const { piece, reservation } = await reservePiece(owner, input, categoryId, fingerprint, { id: req.user.id, name: actor?.name || '' });
      const { barcode, ...snapshot } = piece;
      delete snapshot.reservation;
      const values = {
        _id: hash(String(owner) + ':' + input.sourceKey).slice(0,24), idAdmin: owner,
        name: [piece.productName || (piece.garmentType === 'djellaba' ? 'جلابة المحل' : 'سروال المحل'), piece.fabricType, piece.fabricColor, piece.size, piece.length].filter(Boolean).join(' · '),
        barcode, quantite: 1, prix_achat: input.cost, prix_vente: input.salePrice, prix_gros: input.wholesalePrice,
        frais_total: 0, frais_quantite: 1, frais_unitaire: 0, profite: Math.round((input.salePrice - input.cost) * 100) / 100,
        categorie: category._id, fournisseur: '', image: '', datecreate: new Date(), status: true,
        shopReady: { ...snapshot, fingerprint, addedAt: reservation.addedAt, addedBy: reservation.addedBy, addedByName: reservation.addedByName },
      };
        try { product = await Product.create(values); }
        catch (error) {
          if (error.code !== 11000) throw error;
          product = await Product.findOne({ _id: values._id, idAdmin: owner });
          if (!product || product.shopReady?.fingerprint !== values.shopReady.fingerprint) throw fail('readyAlreadyAdded');
        }
      }
      products.push({ ...product.toObject(), categorie: { _id: category._id, name: category.name } });
    }
    res.status(201).json({ products });
  } catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'readySaveFailed', ...(error.fields ? { fields: error.fields } : {}) }); }
}

