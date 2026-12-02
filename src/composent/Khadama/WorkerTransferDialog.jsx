import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IoArrowForwardOutline, IoCheckmarkCircleOutline, IoCloseOutline, IoPersonOutline, IoRefreshOutline } from 'react-icons/io5';
import { workerCategories } from '../../../shared/workers.js';
import { workerTransferCategory, workerTransferChoices, workerTransferInput } from '../../../shared/workerTransfer.js';
import { workerWorkGarmentType, workerWorkType, workerWageCents } from '../../../shared/workerWork.js';
import { createRequestId } from '../../../shared/requestId.js';
import { shopWorkBarcode } from '../../../shared/workerShopFlow.js';
import { loadTailoringWorkers, loadWorkerOrderOptions, loadWorkerShopOptions, assignWorkerWork } from './workersApi.js';
import WorkerBlockingNotice from './WorkerBlockingNotice.jsx';
import './workerTransfer.css';

export default function WorkerTransferDialog({ token, work, worker, onClose, onSaved }) {
  const { t, i18n } = useTranslation(), p = (key, values) => t('workers.transfer.' + key, values);
  const dialog = useRef(null), busyRef = useRef(false), submission = useRef(null);
  const category = workerTransferCategory(work), garmentType = workerWorkGarmentType(work), workType = workerWorkType(work);
  const [workersResult, setWorkersResult] = useState(null), [optionsResult, setOptionsResult] = useState(null);
  const [attempt, setAttempt] = useState(0), [workerId, setWorkerId] = useState(''), [selected, setSelected] = useState([]), [wage, setWage] = useState('');
  const [busy, setBusy] = useState(false), [fields, setFields] = useState({}), [error, setError] = useState('');
  const workerScope = JSON.stringify([token, work._id, attempt]), optionScope = JSON.stringify([workerScope, category, workerId]);
  const workersState = workersResult?.scope === workerScope ? workersResult : { workers: [], loading: true };
  const workers = workersState.workers.filter(row => !row.deletedAt && workerCategories(row).includes(category));
  const recipient = workers.find(row => String(row._id) === workerId);
  const optionsState = optionsResult?.scope === optionScope ? optionsResult : { choices: [], loading: Boolean(workerId) };
  const choices = optionsState.choices, available = choices.filter(row => row.available);
  const quantity = choices.filter(row => selected.includes(row.key)).reduce((sum, row) => sum + row.quantity, 0);
  const totalWage = workerWageCents(wage, quantity, category);
  const money = value => new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { style: 'currency', currency: 'MAD' }).format(value);
  const clearError = () => { setFields({}); setError(''); };
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    loadTailoringWorkers(token, controller.signal).then(data => {
      if (!Array.isArray(data.workers)) throw Error('Invalid workers');
      if (!controller.signal.aborted) setWorkersResult({ scope: workerScope, workers: data.workers, loading: false });
    }).catch(() => { if (!controller.signal.aborted) setWorkersResult({ scope: workerScope, workers: [], loading: false, error: true }); });
    return () => controller.abort();
  }, [token, workerScope]);
  useEffect(() => {
    if (!workerId) return;
    const controller = new AbortController();
    const request = workType === 'client' ? loadWorkerOrderOptions(token, workerId, category, controller.signal, garmentType) : loadWorkerShopOptions(token, workerId, category, garmentType, controller.signal);
    request.then(data => {
      if (!Array.isArray(workType === 'client' ? data.orders : data.works)) throw Error('Invalid transfer options');
      const next = workerTransferChoices(work, data);
      if (!controller.signal.aborted) { setOptionsResult({ scope: optionScope, choices: next, loading: false }); setSelected(next.filter(row => row.available).map(row => row.key)); }
    }).catch(() => { if (!controller.signal.aborted) setOptionsResult({ scope: optionScope, choices: [], loading: false, error: true }); });
    return () => controller.abort();
  }, [token, workerId, category, garmentType, workType, work, optionScope]);
  const close = () => { if (!busyRef.current) { dialog.current.close(); onClose(); } };
  const refresh = () => { if (!busyRef.current) { setSelected([]); setAttempt(value => value + 1); clearError(); } };
  const submit = async event => {
    event.preventDefault();
    if (busyRef.current || !recipient || optionsState.loading || optionsState.error) return;
    let input;
    try { input = workerTransferInput(work, choices, selected, wage); }
    catch (failure) { setFields(failure.fields || {}); setError('invalidWork'); return; }
    const fingerprint = JSON.stringify({ workerId, input });
    if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, requestId: createRequestId() };
    busyRef.current = true; setBusy(true); clearError();
    try {
      const saved = await assignWorkerWork(token, workerId, input, submission.current.requestId);
      if (dialog.current?.open) { dialog.current.close(); onSaved(saved, recipient, category); }
    } catch (failure) {
      if (dialog.current?.open) {
        const code = failure.response?.data?.message;
        setError(failure.response ? code || 'saveWorkFailed' : 'uncertain');
        setFields(failure.response?.data?.fields || {});
      }
    } finally { busyRef.current = false; if (dialog.current?.open) setBusy(false); }
  };
  const errorText = key => t('workers.work.errors.' + key, { defaultValue: p('loadFailed') });
  return <dialog ref={dialog} className="worker-transfer-dialog" dir={i18n.dir()} aria-labelledby="worker-transfer-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header><div><p className="worker-transfer-eyebrow">{p('action')}</p><h2 id="worker-transfer-title">{p('title')}</h2><p>{p('hint')}</p></div><button type="button" data-close-worker-transfer disabled={busy} onClick={close} aria-label={t('dialog.close')}><IoCloseOutline size={24} /></button></header>
    <form noValidate onSubmit={submit}>
      <div className="worker-transfer-body">
        <div className="worker-transfer-route"><div><small>{p('from')}</small><strong>{t('workers.categories.' + work.category)}</strong><span dir="auto">{worker.name}</span></div><IoArrowForwardOutline aria-hidden="true" className="rtl:rotate-180" /><div><small>{p('to')}</small><strong>{t('workers.categories.' + category)}</strong><span>{t('fesla.garmentTypes.' + garmentType)}</span></div></div>
        <div className="worker-transfer-source"><strong dir="auto">{work.tailoring?.clientName || work.productName}</strong><bdi dir="ltr">{work.tailoring?.barcode || shopWorkBarcode(work)}</bdi></div>
        {workersState.loading ? <p role="status">{t('common.loading')}</p> : workersState.error ? <div role="alert" className="worker-transfer-error"><p>{p('loadFailed')}</p><button type="button" onClick={refresh}>{t('workers.retry')}</button></div> : !workers.length ? <p role="status" className="worker-transfer-empty">{p('noWorkers')}</p> : <>
          <label className="worker-transfer-worker" htmlFor="worker-transfer-recipient"><span><IoPersonOutline aria-hidden="true" />{p('worker')}</span><select id="worker-transfer-recipient" data-transfer-worker value={workerId} disabled={busy} onChange={event => { setWorkerId(event.target.value); setSelected([]); clearError(); }}><option value="">{p('chooseWorker')}</option>{workers.map(row => <option key={row._id} value={row._id}>{row.name} · {row.phone}</option>)}</select></label>
          {recipient && (optionsState.loading ? <p role="status">{t('common.loading')}</p> : optionsState.error ? <div role="alert" className="worker-transfer-error"><p>{p('loadFailed')}</p><button type="button" onClick={refresh}>{t('workers.retry')}</button></div> : <>
            <fieldset disabled={busy} className="worker-transfer-pieces"><legend>{p('pieces')}</legend><div className="worker-transfer-tools"><strong aria-live="polite">{p('selected', { count: quantity })}</strong><button type="button" data-select-transfer-pieces onClick={() => { setSelected(selected.length === available.length ? [] : available.map(row => row.key)); clearError(); }} disabled={!available.length}>{p(selected.length === available.length ? 'clear' : 'selectAll')}</button></div>
              {choices.map(row => <label key={row.key} className={'worker-transfer-piece' + (row.available ? selected.includes(row.key) ? ' is-selected' : '' : ' is-unavailable')}><input type="checkbox" data-worker-transfer-piece={row.key} checked={selected.includes(row.key)} disabled={busy || !row.available} onChange={event => { setSelected(event.target.checked ? [...selected, row.key] : selected.filter(id => id !== row.key)); clearError(); }} /><span><strong>{row.number ? p('piece', { number: row.number }) : p('wholeWork', { count: row.quantity })}</strong><span dir="auto">{[row.fabricType, row.fabricColor, row.size].filter(Boolean).join(' · ')}</span>{row.barcode && <bdi dir="ltr">{row.barcode}</bdi>}<small>{row.available ? p('ready') : row.reason ? errorText(row.reason) : p('unavailable')}</small>{row.blockedBy?.length > 0 && <WorkerBlockingNotice blockers={row.blockedBy} />}</span>{selected.includes(row.key) && <IoCheckmarkCircleOutline className="worker-transfer-check" aria-hidden="true" />}</label>)}
              {!available.length && <p className="worker-transfer-empty" data-transfer-empty>{p('empty')}</p>}
              {fields.lineIds && <p role="alert" className="work-field-error">{errorText(fields.lineIds)}</p>}
            </fieldset>
            {available.length > 0 && <div className="worker-transfer-price"><label htmlFor="worker-transfer-wage">{p('wage')}<input id="worker-transfer-wage" data-transfer-wage inputMode="decimal" dir="ltr" value={wage} disabled={busy} maxLength={13} placeholder="0.00" onChange={event => { setWage(event.target.value); clearError(); }} aria-invalid={Boolean(fields.unitWage)} /></label>{fields.unitWage && <p role="alert" className="work-field-error">{errorText(fields.unitWage)}</p>}<p aria-live="polite">{p('totalWage')}<bdi>{totalWage === null ? '—' : money(totalWage / 100)}</bdi></p></div>}
          </>)}
        </>}
        {error && <div role="alert" className="worker-transfer-error" data-transfer-error><p>{error === 'uncertain' ? p('uncertain') : errorText(error)}</p><button type="button" disabled={busy} onClick={refresh}><IoRefreshOutline aria-hidden="true" />{p('refresh')}</button></div>}
      </div>
      <footer><button type="button" disabled={busy} onClick={close}>{t('common.cancel')}</button><button type="submit" data-confirm-worker-transfer disabled={busy || !recipient || optionsState.loading || optionsState.error || quantity === 0} className="work-button work-button-blue"><IoArrowForwardOutline aria-hidden="true" />{busy ? t('common.loading') : p('confirm')}</button></footer>
    </form>
  </dialog>;
}
