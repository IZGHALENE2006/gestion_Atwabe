import { CustomerDebtPaymentContext } from './customerDebtPaymentContext.js';
export default function CustomerDebtPaymentScope({ value, children }) {
  return <CustomerDebtPaymentContext.Provider value={value.scope}>{children}</CustomerDebtPaymentContext.Provider>;
}
