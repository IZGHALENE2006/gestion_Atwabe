import { API_BASE_URL } from '../../config/api.js';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './customerDebtNotice.css';
import CustomerDebtPaymentChoice from './CustomerDebtPaymentChoice.jsx';

export default function CustomerDebtNotice({ kind = 'client', id, token = localStorage.getItem('token') }) {
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState(null), [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([kind, id, token, attempt]);
  const state = result?.key === key ? result : { loading: true };
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    axios.get((API_BASE_URL) + '/customer-debt', { params: { kind, id }, headers: { Authorization: 'Bearer ' + token }, signal: controller.signal }).then(({ data }) => {
      if (!Number.isFinite(data.remainingAmount) || data.remainingAmount < 0) throw Error('Invalid customer balance');
      if (!controller.signal.aborted) setResult({ key, data });
    }).catch(() => { if (!controller.signal.aborted) setResult({ key, error: true }); });
    return () => controller.abort();
  }, [kind, id, token, key]);
  useEffect(() => { const refresh = () => setAttempt(value => value + 1); window.addEventListener('atwabe:customer-debt-updated', refresh); return () => window.removeEventListener('atwabe:customer-debt-updated', refresh); }, []);
  if (!id || !state.loading && !state.error && !state.data.hasDebt) return null;
  const money = value => new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return <aside className={'customer-debt-notice' + (state.loading ? ' is-loading' : '')} role="status" aria-live="polite" data-customer-debt-state={state.loading ? 'loading' : state.error ? 'error' : 'owing'} data-customer-debt-target={kind + ':' + id} {...(!state.loading && !state.error ? { 'data-customer-debt': state.data.remainingAmount, 'data-client-existing-debt': state.data.remainingAmount } : {})}>
    {state.loading ? <><RefreshCw size={18} aria-hidden="true" className="animate-spin" /><p>{t('customerDebt.loading')}</p></> : state.error ? <><AlertTriangle size={20} aria-hidden="true" /><div><p>{t('customerDebt.failed')}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>{t('customerDebt.retry')}</button></div></> : <><AlertTriangle size={22} aria-hidden="true" /><div><strong>{t('customerDebt.title')}</strong><p className="customer-debt-amount">{t('customerDebt.amount', { amount: money(state.data.remainingAmount) })}</p><p className="customer-debt-hint">{t(state.data.ambiguous ? 'customerDebt.multiple' : 'customerDebt.hint')}</p><CustomerDebtPaymentChoice key={kind + ':' + id} kind={kind} id={id} token={token} /></div></>}
  </aside>;
}
