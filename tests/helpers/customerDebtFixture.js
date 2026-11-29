import Client from '../../BackEnd/models/Client.js';
import Order from '../../BackEnd/models/TailoringOrder.js';
import Credit from '../../BackEnd/models/userCidit.js';
import { creditCheckoutFixture, owner, otherOwner, employeeId } from './creditCheckoutFixture.js';
import { memoryQuery, matches } from './modelMemory.js';
export { owner, otherOwner, employeeId };
export function customerDebtFixture(t) {
  const f = creditCheckoutFixture(t), clients = [], orders = [];
  const seedClient = patch => { const row = new Client({ idAdmin: owner, createdBy: owner, type: 'person', name: 'أمينة', phone: '0612345678', address: 'الرباط', ...patch }); clients.push(row); return row; };
  const seedOrder = patch => { const row = new Order({ idAdmin: owner, createdBy: owner, clientName: 'أمينة', phone: '0612345678', garmentType: 'djellaba', totalPrice: 500, paidAmount: 200, ...patch }); orders.push(row); return row; };
  for (const [Model, rows] of [[Client, clients], [Order, orders]]) {
    const copy = row => row ? new Model(row.toObject()) : null;
    t.mock.method(Model, 'findOne', filter => memoryQuery(() => copy(rows.find(row => matches(row, filter)))));
    t.mock.method(Model, 'find', filter => memoryQuery(() => rows.filter(row => matches(row, filter)).map(copy)));
  }
  t.mock.method(Credit, 'find', filter => memoryQuery(() => { if (f.controls.debtRead) throw Error('Isolated private database details'); return f.accounts().filter(row => matches(row, filter)).map(row => new Credit(row.toObject())); }));
  const client = seedClient(), clearClient = seedClient({ name: 'زبون دون دين', phone: '0666666666' }), foreignClient = seedClient({ idAdmin: otherOwner, name: 'زبون محل آخر' });
  f.account().clientId = client._id;
  const order = seedOrder({ clientId: client._id }), legacyOrder = seedOrder(), foreignOrder = seedOrder({ idAdmin: otherOwner, clientId: foreignClient._id });
  return { ...f, clients, orders, client, clearClient, foreignClient, order, legacyOrder, foreignOrder, seedClient, seedOrder };
}
