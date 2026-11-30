import Client from '../../BackEnd/models/Client.js';
import Credit from '../../BackEnd/models/userCidit.js';
import { fabricInvoiceFixture } from './fabricInvoiceFixture.js';
import { owner } from './creditCheckoutFixture.js';
import { memoryQuery, matches, update } from './modelMemory.js';
export function customerLinksFixture(t) {
  const f = fabricInvoiceFixture(t), clients = [], copy = row => row ? new Client(row.toObject()) : null;
  const seedClient = patch => { const row = new Client({ idAdmin: owner, createdBy: owner, type: 'person', name: 'زبون مسجّل', phone: '0666666666', address: 'الرباط', ...patch }); clients.push(row); return row; };
  t.mock.method(Client, 'find', scope => memoryQuery(() => clients.filter(row => matches(row, scope)).map(copy)));
  t.mock.method(Client, 'findOne', scope => memoryQuery(() => copy(clients.find(row => matches(row, scope)))));
  t.mock.method(Client, 'create', async value => {
    if (clients.some(row => String(row._id) === String(value._id))) throw Object.assign(Error('duplicate'), { code: 11000 });
    const row = new Client(value); await row.validate(); clients.push(row); return copy(row);
  });
  t.mock.method(Client, 'findOneAndUpdate', async (scope, change) => { const row = clients.find(row => matches(row, scope)); if (!row) return null; update(row, change); await row.validate(); return copy(row); });
  t.mock.method(Client.prototype, 'save', async function () { await this.validate(); const index = clients.findIndex(row => String(row._id) === String(this._id)); if (index < 0) throw Error('Missing client'); clients[index] = copy(this); return this; });
  const create = Credit.create, change = Credit.findOneAndUpdate;
  const uniqueLink = (clientId, id, ownerId) => { if (clientId && f.accounts().some(row => String(row.idUser) === String(ownerId) && String(row.clientId) === String(clientId) && String(row._id) !== String(id))) throw Object.assign(Error('unique client link'), { code: 11000 }); };
  t.mock.method(Credit, 'create', value => { uniqueLink(value.clientId, value._id, value.idUser); return create(value); });
  t.mock.method(Credit, 'findOneAndUpdate', (scope, patch, options) => { uniqueLink(patch.$set?.clientId, scope._id, scope.idUser); return change(scope, patch, options); });
  const client = seedClient();
  return { ...f, clients, client, seedClient };
}
