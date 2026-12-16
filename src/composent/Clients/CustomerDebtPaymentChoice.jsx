import { useContext, useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import useEmployeeOperations from '../../hooks/useEmployeeOperations.js';
import { API_BASE_URL } from '../../config/api.js';
import { createRequestId } from '../../../shared/requestId.js';
import { tailoringMoneyCents } from '../../../shared/tailoring.js';
import { normalizeCustomerDebtAmount } from '../../../shared/customerDebtPayments.js';
import { CustomerDebtPaymentContext, debtTargetKey, openCustomerDebtPayment } from './customerDebtPaymentContext.js';
export default function CustomerDebtPaymentChoice({ kind, id, token }) {
  const { t, i18n } = useTranslation(), operations = useEmployeeOperations('credit'), inputId = useId();
  const context = useContext(CustomerDebtPaymentContext);
  const scope = context?.key === debtTargetKey(kind, id) ? context : null;
  const [local, setLocal] = useState(null), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), [kind, id, token]);
  const value = scope ? scope.value : local;
  const setValue = next => scope ? scope.setValue(next) : setLocal(next);
  const money = value => new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);
  if (!operations.payment) return null;
  const choose = async checked => {
    request.current?.abort();
    setError('');
    if (!checked) { setValue(null); setLoading(false); return; }
    const controller = new AbortController(); request.current = controller;
    setValue({ checked: true, amount: "", remainingAmount: 0, loading: true });
    setLoading(true);
    try {
      const { data } = await axios.get(API_BASE_URL + '/customer-debt/payment-options', { params: { kind, id }, headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, timeout: 15000 });
      if (controller.signal.aborted) return;
      if (typeof data.quote !== 'string' || !data.quote || tailoringMoneyCents(data.remainingAmount) === null) throw Error('Invalid debt options');
      setValue({ ...data, checked: true, amount: String(data.remainingAmount) });
    } catch (failure) {
      if (controller.signal.aborted) return;
      const code = failure.response?.data?.message === 'customerDebtAmbiguous' ? 'ambiguous' : failure.response?.status === 403 ? 'paymentForbidden' : 'optionsFailed';
      setValue({ checked: true, amount: '', remainingAmount: 0, error: true }); setError(code);
    } finally { if (!controller.signal.aborted) setLoading(false); }
  };
  const amount = tailoringMoneyCents(value?.amount), valid = amount !== null && amount > 0 && amount <= tailoringMoneyCents(value?.remainingAmount);
  return <section className="customer-debt-payment-choice" data-debt-payment-choice>
    <label className="customer-debt-payment-toggle"><input type="checkbox" data-include-existing-debt checked={Boolean(value?.checked)} onChange={event => choose(event.target.checked)} /><span>{t('customerDebt.' + (scope ? 'includePayment' : 'payHere'))}</span></label>
    {loading && <p role="status">{t('customerDebt.loading')}</p>}
    {value?.checked && !loading && !error && <div className="customer-debt-payment-fields">
      {value.excludesCurrentOrder && <p>{t('customerDebt.excludesOrder')}</p>}
      <label htmlFor={inputId}>{t('customerDebt.debtPaymentAmount')}<input id={inputId} data-existing-debt-payment type="text" inputMode="decimal" dir="ltr" maxLength={14} value={value.amount} onChange={event => setValue({ ...value, amount: normalizeCustomerDebtAmount(event.target.value) })} aria-invalid={!valid && value.remainingAmount > 0} disabled={value.remainingAmount === 0} /></label>
      <button type="button" className="customer-debt-pay-all" onClick={() => setValue({ ...value, amount: String(value.remainingAmount) })}>{t('customerDebt.payAll', { amount: money(value.remainingAmount) })}</button>
      {value.remainingAmount === 0 ? <p>{t('customerDebt.noOtherDebt')}</p> : !valid && <p role="alert">{t('customerDebt.invalidAmount')}</p>}
      {scope && <dl className="customer-debt-combined-total"><div><dt>{t('customerDebt.operationAmount')}</dt><dd>{money(scope.currentAmount)}</dd></div><div><dt>{t('customerDebt.debtPayment')}</dt><dd>{money(valid ? amount / 100 : 0)}</dd></div><div><dt>{t('customerDebt.combinedTotal')}</dt><dd data-debt-combined-total data-value={((tailoringMoneyCents(scope.currentAmount) || 0) + (valid ? amount : 0)) / 100}>{money(((tailoringMoneyCents(scope.currentAmount) || 0) + (valid ? amount : 0)) / 100)} {t('fesla.currency')}</dd></div></dl>}
      {!scope && <button type="button" className="customer-debt-confirm-payment" data-pay-debt-here disabled={!valid} onClick={async () => { await openCustomerDebtPayment({ quote: value.quote, amount: amount / 100, requestId: createRequestId(), currentAmount: 0, hasOperation: false }, token); setValue(null); }}>{t('customerDebt.confirmPayment')}</button>}
    </div>}
    {error && <div role="alert"><p>{t('customerDebt.' + error)}</p><button type="button" data-retry-debt-options onClick={() => choose(true)}>{t('customerDebt.retry')}</button></div>}
  </section>;
}
