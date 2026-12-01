import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import axios from 'axios';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = {
  config: 'config/api.js',
  fabrics: 'composent/Atwabe/fabricsApi.js',
  fabricInvoices: 'composent/Atwabe/fabricInvoicesApi.js',
  clients: 'composent/Clients/clientsApi.js',
  tailoring: 'composent/Fesla/feslaApi.js',
  assignments: 'composent/Fesla/tailoringAssignmentsApi.js',
  workers: 'composent/Khadama/workersApi.js',
  sfifa: 'composent/SfifaStock/sfifaStockApi.js',
  expenses: 'composent/SideExpenses/sideExpensesApi.js',
  debts: 'composent/Usercridit/ownerDebtsApi.js',
  suppliers: 'composent/Fornisseur/supplierInvoiceApi.js',
  payroll: 'composent/employe/employeePayrollApi.js',
  invoices: 'composent/Facture/invoiceSettingsApi.js',
  documents: 'composent/Facture/salesDocumentsApi.js',
  images: 'composent/ProductPg/productImageUtils.js',
  logos: 'composent/Facture/invoicePresentation.js',
  auth: 'slices/SliceLoginAdmin.jsx',
  registration: 'slices/sliceLogin.jsx',
  products: 'slices/SliceProduct.jsx',
  categories: 'slices/SilceCategory.jsx',
  supplierSlice: 'slices/SliceFournisseur.jsx',
  employees: 'slices/sliceEmploye.jsx',
  credit: 'slices/SliceCridite.jsx',
};

async function withConfiguration(environment, check, location) {
  const directory = fs.mkdtempSync(path.join(root, 'tests', '.api-config-'));
  const output = path.join(directory, 'bundle.mjs');
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  if (location) Object.defineProperty(globalThis, 'location', { configurable: true, value: location });
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => 'test-token' },
  });
  try {
    await build({
      stdin: {
        contents: Object.entries(modules).map(([name, file]) => `export * as ${name} from './src/${file}';`).join('\n'),
        resolveDir: root,
      },
      outfile: output, bundle: true, platform: 'node', format: 'esm', packages: 'external',
      define: { 'import.meta.env': JSON.stringify(environment) },
    });
    await check(await import(pathToFileURL(output).href));
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation);
    else delete globalThis.location;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    assert.ok(directory.startsWith(path.join(root, 'tests', '.api-config-')));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('the default API address and upload URLs remain compatible', async () => {
  await withConfiguration({}, async ({ config, images, logos }) => {
    assert.equal(config.API_BASE_URL, 'http://localhost:7000');
    assert.equal(images.productImageUrl('/uploads/products/test.jpg'), 'http://localhost:7000/uploads/products/test.jpg');
    assert.equal(images.productImageUrl('https://example.com/image.jpg'), '');
    assert.equal(logos.invoiceLogoUrl('/other/logo.png'), '');
  });
});

test('default API and uploaded images follow localhost, LAN hosts and IPv6 page addresses', async () => {
  for (const hostname of ['localhost', '127.0.0.1', '192.168.1.42', '[::1]']) {
    await withConfiguration({}, async ({ config, images }) => {
      const base = 'http://' + hostname + ':7000';
      assert.equal(config.API_BASE_URL, base);
      assert.equal(images.productImageUrl('/uploads/products/example.png'), base + '/uploads/products/example.png');
    }, { hostname, protocol: 'http:' });
  }
});

test('an explicit API address overrides the page host, and HTTPS pages retain their protocol by default', async () => {
  await withConfiguration({ VITE_API_URL: 'http://192.168.1.10:7001///' }, async ({ config }) => {
    assert.equal(config.API_BASE_URL, 'http://192.168.1.10:7001');
  }, { hostname: '192.168.1.42', protocol: 'http:' });
  await withConfiguration({}, async ({ config }) => {
    assert.equal(config.API_BASE_URL, 'https://stock.example:7000');
  }, { hostname: 'stock.example', protocol: 'https:' });
});

test('one LAN address routes API helpers, legacy Redux calls and uploads to the same server', async () => {
  const base = 'http://192.168.50.23:7000';
  await withConfiguration({ VITE_API_URL: base + '///' }, async api => {
    assert.equal(api.config.API_BASE_URL, base);
    const previousAdapter = axios.defaults.adapter;
    const calls = [];
    axios.defaults.adapter = async config => {
      calls.push(config);
      return { config, data: { user: {}, marker: 'ok' }, status: 200, statusText: 'OK', headers: {} };
    };
    const signal = new AbortController().signal;
    const request = async (run, method, endpoint, authenticated = true) => {
      const before = calls.length;
      await run();
      assert.equal(calls.length, before + 1, endpoint);
      const call = calls.at(-1);
      assert.equal(call.url, base + endpoint);
      assert.equal(call.method, method);
      assert.equal(call.headers.get('Authorization'), authenticated ? 'Bearer test-token' : undefined);
      return call;
    };
    const thunk = async (creator, input) => {
      const result = await creator(input)(() => {}, () => ({}), undefined);
      assert.equal(result.meta.requestStatus, 'fulfilled');
    };
    try {
      assert.equal((await request(() => api.fabrics.loadFabrics('test-token', signal), 'get', '/fabrics')).signal, signal);
      const update = await request(() => api.fabrics.saveFabric({ name: 'Fabric' }, 'test-token', 'id/1', 4), 'put', '/fabrics/id%2F1');
      assert.deepEqual(JSON.parse(update.data), { name: 'Fabric', version: 4 });
      await request(() => api.fabricInvoices.loadFabricInvoices('test-token', signal), 'get', '/fabrics/invoices');
      await request(() => api.clients.loadClients(signal), 'get', '/clients');
      await request(() => api.tailoring.loadTailoringOrders('test-token', signal), 'get', '/tailoring-orders');
      const payment = await request(() => api.tailoring.addTailoringPayment({ _id: 'order/1', __v: 2 }, 50, 'request-1', 'test-token'), 'post', '/tailoring-orders/order%2F1/payments');
      assert.deepEqual(JSON.parse(payment.data), { amount: 50, requestId: 'request-1', version: 2 });
      const photo = await request(() => api.tailoring.loadTailoringPhoto({ _id: 'order' }, 'test-token', signal, 'line'), 'get', '/tailoring-orders/order/items/line/photo');
      assert.equal(photo.responseType, 'blob');
      await request(() => api.assignments.loadOrderAssignmentWorkers('test-token', 'order', signal), 'get', '/tailoring-orders/order/assignment-workers');
      await request(() => api.workers.loadTailoringWorkers('test-token', signal), 'get', '/tailoring-workers');
      await request(() => api.sfifa.loadSfifaStock('test-token', signal), 'get', '/sfifa-stock');
      await request(() => api.expenses.loadSideExpenses('test-token', signal), 'get', '/side-expenses');
      await request(() => api.debts.loadOwnerDebts('test-token', signal), 'get', '/owner-debts');
      await request(() => api.suppliers.getSupplierInvoices('supplier/1', signal), 'get', '/Fournisseur/supplier%2F1/invoices');
      await request(() => api.payroll.employeePayrollRequest('employee/1', '', undefined, signal), 'get', '/Employe/employee%2F1/payroll');
      await request(() => api.invoices.loadInvoiceSettings(signal), 'get', '/invoice-settings');
      await request(() => api.documents.loadSalesDocuments(signal), 'get', '/sales-documents');
      await request(() => thunk(api.auth.Loginuser, { role: 'admin', data: { email: 'test@example.com' } }), 'post', '/api/admin/Login', false);
      await request(() => thunk(api.auth.Loginuser, { role: 'employe', data: {} }), 'post', '/Employe/Login', false);
      await request(() => thunk(api.auth.getMe), 'get', '/user/getMe');
      await request(() => thunk(api.registration.RegistreAdmin, {}), 'post', '/api/admin/register', false);
      await request(() => thunk(api.products.GetAllProduct), 'get', '/Product/Get');
      await request(() => thunk(api.categories.GetAllCatefory), 'get', '/Category/Get');
      await request(() => thunk(api.supplierSlice.GetAllFournisseur), 'get', '/Fournisseur/Get');
      await request(() => thunk(api.employees.GetAllEmploye), 'get', '/Employe/get');
      await request(() => thunk(api.credit.GetAllUserCridite), 'get', '/usercridite/get');
      assert.equal(api.images.productImageUrl('/uploads/products/test.jpg'), base + '/uploads/products/test.jpg');
      const logo = '/uploads/invoice-logos/12345678-abcd-abcd-abcd-1234567890ab.png';
      assert.equal(api.logos.invoiceLogoUrl(logo), base + logo);
    } finally {
      axios.defaults.adapter = previousAdapter;
    }
  });
});

test('frontend modules have no independent local API address or Vite API override', () => {
  const inspect = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) inspect(file);
      else if (/\.[jt]sx?$/.test(file) && file !== path.join(root, 'src', 'config', 'api.js')) {
        assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /https?:\/\/(?:localhost|127\.0\.0\.1)(?=[:/])|import\.meta\.env\??\.VITE_API_URL/, path.relative(root, file));
      }
    }
  };
  inspect(path.join(root, 'src'));
});
