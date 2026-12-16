import { createContext } from 'react';
export const CustomerDebtPaymentContext = createContext(null);
export const debtTargetKey = (kind, id) => kind + ':' + (id || '');
export function openCustomerDebtPayment(plan, token) {
  return new Promise(resolve => window.dispatchEvent(new CustomEvent('atwabe:customer-debt-pay', { detail: { plan, token, resolve } })));
}
