import { tailoringMoneyCents } from './tailoring.js';

export const normalizeCustomerDebtAmount = value => String(value ?? '').replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0)).replace(/٫/g, '.');

export function customerDebtPaymentSelection(selection) {
  if (!selection?.checked) return null;
  const fail = code => { throw Object.assign(new Error(code), { status: 400 }); };
  if (selection.loading) fail('customerDebtOptionsLoading');
  if (selection.error || !selection.quote) fail('customerDebtOptionsFailed');
  const remaining = tailoringMoneyCents(selection.remainingAmount);
  if (remaining === 0) return null;
  const amount = tailoringMoneyCents(normalizeCustomerDebtAmount(selection.amount));
  if (remaining === null || amount === null || amount <= 0 || amount > remaining) fail('customerDebtInvalidAmount');
  return { quote: selection.quote, amount: amount / 100 };
}

export function customerDebtPaymentPlan(accounts, amount) {
  let remaining = tailoringMoneyCents(amount);
  if (remaining === null || remaining <= 0) throw Error('customerDebtInvalidAmount');
  const plan = [];
  for (const account of accounts) {
    const allocations = [];
    for (const debt of account.debts) {
      const used = Math.min(remaining, tailoringMoneyCents(debt.remainingAmount) || 0);
      if (used) { allocations.push({ invoiceId: debt.invoiceId, amount: used / 100 }); remaining -= used; }
    }
    if (allocations.length) plan.push({ accountId: account.accountId, amount: allocations.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100, allocations });
    if (!remaining) break;
  }
  if (remaining) throw Error('customerDebtInvalidAmount');
  return plan;
}
