import { API_BASE_URL } from '../../config/api.js';
import { useEffect, useId, useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import CustomerDebtNotice from './CustomerDebtNotice.jsx';
import './customerLinks.css';

export default function CustomerLinkPicker({ source = 'client', context, value, onChange, allowCreate = true, showDebt = false, token = localStorage.getItem('token') }) {
  const { t } = useTranslation(), id = useId();
  const [result, setResult] = useState(null), [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([source, context, token, attempt]);
  const state = result?.key === key ? result : { loading: true, rows: [] };
  useEffect(() => {
    const controller = new AbortController();
    axios.get((API_BASE_URL) + '/customer-links', { params: { source, context }, headers: { Authorization: 'Bearer ' + token }, signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data.rows)) throw Error('Invalid customer options');
      if (!controller.signal.aborted) setResult({ key, rows: data.rows });
    }).catch(() => { if (!controller.signal.aborted) setResult({ key, rows: [], error: true }); });
    return () => controller.abort();
  }, [source, context, token, key]);
  return <div className="customer-link-picker" data-customer-link-picker={source}>
    <label htmlFor={id}>{t('customerLinks.' + (source === 'client' ? 'selectClient' : 'selectCredit'))}</label>
    <select id={id} value={value} disabled={state.loading || state.error} onChange={event => onChange(state.rows.find(row => String(row._id) === event.target.value) || null)}>
      <option value="">{t(state.loading ? 'common.loading' : context === 'credit' || source === 'credit' ? 'customerLinks.manual' : 'customerLinks.choose')}</option>
      {value && !state.rows.some(row => String(row._id) === value) && <option value={value}>{t('customerLinks.selected')}</option>}
      {state.rows.map(row => <option key={row._id} value={row._id} disabled={row.ambiguous || source === 'client' && !row.creditUserId && !allowCreate}>
        {row.name}{row.phone ? ' · ' + row.phone : ''}{row.clientId || row.creditUserId ? ' — ' + t('customerLinks.linked') : ''}{row.ambiguous ? ' — ' + t('customerLinks.ambiguous') : ''}
      </option>)}
    </select>
    {state.error ? <p role="alert">{t('customerLinks.loadFailed')} <button type="button" onClick={() => setAttempt(number => number + 1)}>{t('customerLinks.retry')}</button></p> : <p>{t('customerLinks.' + (source === 'client' && context !== 'credit' ? 'saleHint' : value ? 'reuseHint' : 'optionalHint'))}</p>}
    {!state.loading && !state.error && !state.rows.length && <p>{t('customerLinks.empty')}</p>}
    {!allowCreate && source === 'client' && <p>{t('customerLinks.existingOnly')}</p>}
    {showDebt && value && <CustomerDebtNotice kind={source} id={value} token={token} />}
  </div>;
}
