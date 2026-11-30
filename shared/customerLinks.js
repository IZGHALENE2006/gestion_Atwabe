import { canEmployeeOperation } from './employeeOperations.js';

// Identity dependencies for selectors, without exposing the credit ledger.
export function canReadCustomerLinks(role, user, source, context) {
  if (!['admin', 'Employe'].includes(role)) return false;
  const can = (module, operation) => role === 'admin' || canEmployeeOperation(role, user, module, operation);
  if (source === 'credit') return context === 'clients' && can('clients', 'add');
  if (source !== 'client') return false;
  if (context === 'credit') return can('credit', 'add');
  if (!can('credit', 'addDebt')) return false;
  if (context === 'cashier') return can('cashier', 'creditSale');
  if (context === 'fabric-sale') return can('fabrics', 'sell') && can('fabrics', 'creditSale');
  return context === 'fabric-invoice' && can('fabrics', 'sell') && can('fabrics', 'addInvoice') && can('fabrics', 'creditSale');
}
