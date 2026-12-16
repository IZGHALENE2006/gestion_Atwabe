import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api.js';
import CreditDocumentDialog from '../Usercridit/CreditDocumentDialog.jsx';
import './customerDebtPayments.css';
const actorKey = token => { try { return JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).id || ''; } catch { return ''; } };
const storageKey = token => 'atwabe-customer-debt-payments:' + actorKey(token);
const pending = token => { try { const rows = JSON.parse(localStorage.getItem(storageKey(token)) || '[]'); return Array.isArray(rows) ? rows : []; } catch { return []; } };
function savePending(token, plan) {
  const rows = pending(token).filter(row => row.requestId !== plan.requestId);
  if (plan) rows.push(plan);
  localStorage.setItem(storageKey(token), JSON.stringify(rows));
}
function removePending(token, id) { localStorage.setItem(storageKey(token), JSON.stringify(pending(token).filter(row => row.requestId !== id))); }
function SettlementDialog({ operation, onClose }) {
  const { t, i18n } = useTranslation(), dialog = useRef(null), running = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [result, setResult] = useState(null), [document, setDocument] = useState(null);
  const { plan, token } = operation;
  const money = value => new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);
  const run = async () => {
    if (running.current) return;
    running.current = true; setBusy(true); setError('');
    try {
      savePending(token, plan);
      const { data } = await axios.post(API_BASE_URL + '/customer-debt/payments', { quote: plan.quote, amount: plan.amount, requestId: plan.requestId }, { headers: { Authorization: 'Bearer ' + token } });
      setResult(data);
      try { removePending(token, plan.requestId); } catch { /* Safe replay will return the same receipts. */ }
      window.dispatchEvent(new CustomEvent('atwabe:customer-debt-updated'));
    } catch (failure) { setError(failure.response?.data?.message === 'customerDebtBalanceChanged' ? 'balanceChanged' : failure.response?.status === 403 ? 'paymentForbidden' : 'settlementFailed'); }
    finally { running.current = false; setBusy(false); }
  };
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { if (!running.current && !document) { dialog.current.close(); onClose(); } };
  return createPortal(<><dialog ref={dialog} className="customer-debt-payment-dialog" dir={i18n.dir()} data-customer-debt-payment-dialog aria-labelledby="debt-settlement-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header><h2 id="debt-settlement-title">{t('customerDebt.settlementTitle')}</h2></header>
    <div className="customer-debt-payment-body">
      {plan.hasOperation && <p className="customer-debt-operation-saved">{t('customerDebt.operationSaved')}</p>}
      <dl className="customer-debt-combined-total"><div><dt>{t('customerDebt.operationAmount')}</dt><dd>{money(plan.currentAmount)}</dd></div><div><dt>{t('customerDebt.debtPayment')}</dt><dd>{money(plan.amount)}</dd></div><div><dt>{t('customerDebt.combinedTotal')}</dt><dd>{money((Math.round(plan.currentAmount * 100) + Math.round(plan.amount * 100)) / 100)} {t('fesla.currency')}</dd></div></dl>
      {busy && <p role="status">{t('customerDebt.settling')}</p>}
      {error && <div role="alert" className="customer-debt-payment-error"><p>{t('customerDebt.' + error)}</p><p>{t('customerDebt.retryPaymentOnly')}</p></div>}
      {result && <><p className="customer-debt-operation-saved" data-debt-payment-saved>{t('customerDebt.paymentSaved')}</p><ul>{result.documents.map(row => <li key={row.accountId}><span dir="auto">{row.document.customer.name}</span><bdi>{money(row.document.amount)} {t('fesla.currency')}</bdi><button type="button" data-debt-payment-receipt onClick={() => setDocument(row.document)}>{t('creditDocuments.receipt')}</button></li>)}</ul></>}
    </div><footer>{error === 'balanceChanged' && <button type="button" data-dismiss-debt-payment onClick={() => { removePending(token, plan.requestId); close(); }}>{t('customerDebt.reviewed')}</button>}{error && <button type="button" data-retry-debt-payment onClick={run}>{t('customerDebt.retryPayment')}</button>}<button type="button" data-close-debt-payment disabled={busy} onClick={close}>{t(error ? 'customerDebt.resumeLater' : 'dialog.close')}</button></footer>
  </dialog>{document && <CreditDocumentDialog document={document} onClose={() => setDocument(null)} />}</>, window.document.body);
}
export default function CustomerDebtPaymentManager() {
  const token = useSelector(state => state.LoginAdmin.token), [active, setActive] = useState(null), [revision, setRevision] = useState(0), activeRef = useRef(null);
  const { t } = useTranslation();
  useEffect(() => {
    const open = event => {
      if (activeRef.current) { event.detail.resolve(); return; }
      activeRef.current = event.detail; setActive(event.detail);
    };
    window.addEventListener('atwabe:customer-debt-pay', open);
    return () => window.removeEventListener('atwabe:customer-debt-pay', open);
  }, []);
  const close = () => { activeRef.current?.resolve?.(); activeRef.current = null; setActive(null); setRevision(value => value + 1); };
  const saved = token ? pending(token) : [];
  return <>{active && <SettlementDialog key={active.plan.requestId} operation={active} onClose={close} />}{!active && saved.length > 0 && <button type="button" className="customer-debt-recovery" data-debt-payment-recovery data-revision={revision} onClick={() => { const operation = { plan: saved[0], token }; activeRef.current = operation; setActive(operation); }}>{t('customerDebt.pendingPayments', { count: saved.length })}</button>}</>;
}
