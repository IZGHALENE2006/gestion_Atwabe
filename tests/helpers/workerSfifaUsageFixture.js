import { randomUUID } from 'node:crypto';
import SfifaStock from '../../BackEnd/models/SfifaStock.js';
import TailoringWorker from '../../BackEnd/models/TailoringWorker.js';
import WorkerWork from '../../BackEnd/models/WorkerWork.js';
import { tailoringSfifaFixture } from './tailoringSfifaFixture.js';
import { owner } from './djellabaCostsFixture.js';
import { matches, memoryQuery } from './modelMemory.js';

export function workerSfifaUsageFixture(t) {
  const f = tailoringSfifaFixture(t), workers = [];
  const seedWorker = (patch = {}) => { const worker = new TailoringWorker({ idAdmin: owner, createdBy: owner, name: 'قاسم', categories: ['sfifa'], phone: '0612345678', requestId: randomUUID(), requestFingerprint: 'fixture', __v: 0, ...patch }); workers.push(worker); return worker; };
  const worker = seedWorker();
  t.mock.method(TailoringWorker, 'findOne', scope => memoryQuery(() => { const row = workers.find(row => matches(row, scope)); return row ? new TailoringWorker(row.toObject()) : null; }));
  t.mock.method(TailoringWorker, 'find', scope => memoryQuery(() => workers.filter(row => matches(row, scope)).map(row => row.toObject())));
  t.mock.method(WorkerWork, 'findOne', () => memoryQuery(() => null));
  t.mock.method(SfifaStock, 'findOne', scope => memoryQuery(() => { const row = [...f.stocks.values()].find(row => matches(row, scope)); return row ? new SfifaStock(row.toObject()) : null; }));
  t.mock.method(SfifaStock, 'find', scope => memoryQuery(() => [...f.stocks.values()].filter(row => matches(row, scope)).map(row => row.toObject())));
  const production = work => [...f.stocks.values()].flatMap(row => row.production || []).find(row => String(row._id) === String(work._id));
  const selection = (work, meters = 3) => ({ stockId: String([...f.stocks.values()].find(row => row.production?.some(entry => String(entry._id) === String(work._id)))._id), workId: String(work._id), workerId: String(production(work).workerId), meters });
  return { ...f, worker, workers, seedWorker, production, workerSelection: selection };
}
