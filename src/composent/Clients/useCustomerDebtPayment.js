import { useState } from 'react';
import { createRequestId } from '../../../shared/requestId.js';
import { tailoringMoneyCents } from '../../../shared/tailoring.js';
import { customerDebtPaymentSelection } from '../../../shared/customerDebtPayments.js';
import { debtTargetKey, openCustomerDebtPayment } from './customerDebtPaymentContext.js';
export default function useCustomerDebtPayment({ kind = 'client', id, currentAmount = 0, token = localStorage.getItem('token') }) {
  const [selection, setSelection] = useState(null);
  const key = debtTargetKey(kind, id);
  const value = selection?.key === key ? selection : null;
  const scope = { key, value, currentAmount, setValue: next => setSelection(next ? { ...next, key } : null) };
  const run = async save => {
    const selection = customerDebtPaymentSelection(value);
    const plan = selection && { ...selection, requestId: createRequestId(), currentAmount: (tailoringMoneyCents(currentAmount) || 0) / 100, hasOperation: true };
    const result = await save();
    if (plan && result !== false) await openCustomerDebtPayment(plan, token);
    return result;
  };
  return { scope, run };
}
