import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IoRefreshOutline } from 'react-icons/io5';
import { aqadQuantity, aqadWageCents } from '../../../shared/workerAqad.js';
import { loadWorkerFabricOptions } from './workersApi.js';
import './workerAqad.css';

export default function WorkerAqadFields({ token, workerId, value, onChange, disabled, fields = {}, fixedWork }) {
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState(null), [attempt, setAttempt] = useState(0);
  const scope = `${token}:${workerId}:${attempt}`, state = result?.scope === scope ? result : { loading: true, fabrics: [] };
  useEffect(() => {
    const controller = new AbortController();
    loadWorkerFabricOptions(token, workerId, controller.signal).then(data => {
      if (!Array.isArray(data.fabrics)) throw new Error('Invalid fabrics');
      if (!controller.signal.aborted) setResult({ ...data, scope, loading: false });
    }).catch(() => { if (!controller.signal.aborted) setResult({ scope, fabrics: [], error: true, loading: false }); });
    return () => controller.abort();
  }, [token, workerId, scope]);
  const aqad = value.aqad, fabricId = fixedWork?.aqad.fabricId || aqad.fabricId;
  const fabric = state.fabrics.find(fabric => fabric._id === fabricId), colors = fabric?.colors || [];
  const rows = aqad.colors || [], total = rows.reduce((sum, row) => sum + (aqadQuantity(row.quantity, true) || 0), 0);
  const rate = fixedWork?.aqad || aqad, cents = aqadWageCents(rate, total), unitValid = aqadWageCents(rate, 1) !== null;
  const locale = i18n.language === 'ar' ? 'ar-MA' : 'fr-MA';
  const number = (value, decimals = 0) => Number(value).toLocaleString(locale, { maximumFractionDigits: decimals });
  const patch = change => { const next = { ...aqad, ...change }; onChange({ aqad: next, quantity: String((next.colors || []).reduce((sum, row) => sum + (aqadQuantity(row.quantity, true) || 0), 0)) }); };
  const error = key => fields[key] && <p className="work-field-error" role="alert">{t('workers.work.errors.' + fields[key])}</p>;
  const changeColor = (colorId, quantity) => patch({ colors: rows.map(row => row.colorId === colorId ? { colorId, quantity } : row) });
  return <section className="aqad-fields" data-aqad-fields aria-label={t('workers.work.aqad.title')}>
    <div className="work-field"><label htmlFor="worker-work-aqad.fabricId">{t('workers.work.aqad.fabric')}</label>{fixedWork ? <strong dir="auto">{fixedWork.aqad.fabricType}</strong> : <select id="worker-work-aqad.fabricId" data-aqad-fabric className="work-input" disabled={disabled || state.loading} value={aqad.fabricId} required onChange={event => patch({ fabricId: event.target.value, colors: [] })}><option value="">{t('workers.work.aqad.chooseFabric')}</option>{state.fabrics.map(fabric => <option key={fabric._id} value={fabric._id}>{fabric.type}{fabric.reference ? ' · ' + fabric.reference : ''}</option>)}</select>}{error('aqad.fabricId')}</div>
    <button type="button" className="work-text-button" disabled={disabled || state.loading} onClick={() => setAttempt(n => n + 1)}><IoRefreshOutline aria-hidden="true" />{t('workerSfifa.refresh')}</button>
    {state.loading ? <p role="status">{t('common.loading')}</p> : state.error ? <p role="alert" className="work-feedback work-feedback-error">{t('workers.work.aqad.loadFailed')}</p> : fabricId && <fieldset className="aqad-color-choices" id="worker-work-aqad.colors" tabIndex={-1} disabled={disabled}><legend>{t('workers.work.aqad.colors')}</legend><p className="work-field-hint">{t('workers.work.aqad.colorHint')}</p>{!colors.length && <p role="status">{t('workers.work.aqad.emptyColors')}</p>}{colors.map(color => {
      const index = rows.findIndex(row => row.colorId === color._id), selected = index >= 0;
      return <div key={color._id} className={'aqad-color-row' + (selected ? ' is-selected' : '')}><label className="aqad-color-name"><input type="checkbox" data-aqad-color={color._id} checked={selected} onChange={() => patch({ colors: selected ? rows.filter(row => row.colorId !== color._id) : [...rows, { colorId: color._id, quantity: '' }] })} /><span dir="auto">{color.name}{color.number ? ' · ' + color.number : ''}</span></label><div className="work-field"><label htmlFor={'aqad-color-' + color._id}>{t('workers.work.aqad.quantity')}</label><input id={'aqad-color-' + color._id} data-aqad-color-quantity={color._id} className="work-input" inputMode="numeric" dir="ltr" maxLength={7} value={selected ? rows[index].quantity : ''} disabled={!selected} required={selected} onChange={event => changeColor(color._id, event.target.value)} />{selected && error((fixedWork ? 'aqadColors.' : 'aqad.colors.') + index + '.quantity')}</div></div>;
    })}{error(fixedWork ? 'aqadColors' : 'aqad.colors')}</fieldset>}
    {!fixedWork && <fieldset className="aqad-rate-fields" disabled={disabled}><legend>{t('workers.work.aqad.rateTitle')}</legend><div className="aqad-rate-grid">{[['rateQuantity', 'numeric', 7], ['rateAmount', 'decimal', 13]].map(([key, inputMode, maxLength]) => <div className="work-field" key={key}><label htmlFor={'worker-work-aqad.' + key}>{t('workers.work.aqad.' + key)}</label><input id={'worker-work-aqad.' + key} data-aqad-rate={key} className="work-input" inputMode={inputMode} dir="ltr" maxLength={maxLength} value={aqad[key]} required onChange={event => patch({ [key]: event.target.value })} />{error('aqad.' + key)}</div>)}</div><p className="work-field-hint">{t('workers.work.aqad.rateHint')}</p></fieldset>}
    <dl className="aqad-preview" aria-live="polite"><div><dt>{t('workers.work.aqad.totalQuantity')}</dt><dd data-aqad-total-quantity>{number(total)}</dd></div>{!fixedWork && <><div><dt>{t('workers.work.aqad.perPiece')}</dt><dd data-aqad-unit-wage>{unitValid ? number(Number(String(rate.rateAmount).replace(',', '.')) / Number(rate.rateQuantity), 6) : '—'} {t('fesla.currency')}</dd></div><div><dt>{t('workers.work.aqad.totalWage')}</dt><dd data-aqad-total-wage>{cents === null ? '—' : number(cents / 100, 2)} {t('fesla.currency')}</dd></div></>}</dl>
  </section>;
}
