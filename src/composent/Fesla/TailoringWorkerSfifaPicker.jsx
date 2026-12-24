import { useTranslation } from 'react-i18next';
import { formatSfifaCode, sfifaFamilyLabel } from '../../../shared/sfifaStock.js';

export default function TailoringWorkerSfifaPicker({ sfifa, savedStock, state, index, onChange, disabled, fields, inputClass }) {
  const { t, i18n } = useTranslation();
  const selection = sfifa.worker;
  const number = value => Number(value).toLocaleString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { maximumFractionDigits: 3 });
  const items = (state.workerItems || []).filter(row => row.width === sfifa.width);
  const retained = savedStock?.workId === selection.workId && savedStock.workerId === selection.workerId ? savedStock : null;
  const selected = items.find(row => row.workId === selection.workId && row.workerId === selection.workerId);
  const workers = new Map(items.filter(row => row.availableMeters > 0 || row.workId === retained?.workId).map(row => [row.workerId, row.workerName]));
  if (retained && !workers.has(retained.workerId)) workers.set(retained.workerId, retained.workerName || selection.workerName || t('workerSfifa.saved'));
  const available = (selected?.availableMeters || 0) + (retained?.meters || 0);
  const label = row => t('workerSfifa.assignment', { family: `\u2066${sfifaFamilyLabel(row.family)}\u2069`, code: formatSfifaCode(row.code, row.family), meters: number(row.availableMeters ?? row.meters) });
  const patch = value => onChange({ ...sfifa, worker: { ...selection, ...value } });
  const id = key => `fesla-items-${index}-sfifa-worker-${key}`;
  const field = (key, title, child) => <div className="min-w-0"><label htmlFor={id(key)} className="mb-2 block text-sm font-semibold">{title}</label>{child}{fields['sfifa.worker.' + key] && <p className="mt-2 text-xs text-rose-600" role="alert">{t('fesla.errors.' + fields['sfifa.worker.' + key])}</p>}</div>;
  return <div className="space-y-4" data-tailoring-worker-sfifa>
    <p className="text-xs leading-6 text-blue-800 dark:text-blue-200">{t('workerSfifa.hint')}</p>
    {!items.some(row => row.availableMeters > 0) && !retained && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{t('workerSfifa.empty')}</p>}
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      {field('workerId', t('workerSfifa.worker'), <select id={id('workerId')} className={inputClass} value={selection.workerId} disabled={disabled} required onChange={event => patch({ workerId: event.target.value, workId: '', stockId: '' })}><option value="">{t('workerSfifa.chooseWorker')}</option>{[...workers].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>)}
      {field('workId', t('workerSfifa.chooseWork'), <select id={id('workId')} className={inputClass} value={selection.workId} disabled={disabled || !selection.workerId} required onChange={event => { const row = items.find(row => row.workId === event.target.value); patch({ workId: row?.workId || '', stockId: row?.stockId || '' }); }}><option value="">{t('workerSfifa.chooseWork')}</option>{retained && !selected && <option value={retained.workId}>{label(retained)}</option>}{items.filter(row => row.workerId === selection.workerId && (row.availableMeters > 0 || row.workId === retained?.workId)).map(row => <option key={row.workId} value={row.workId}>{label(row)}</option>)}</select>)}
    </div>
    {field('meters', t('fesla.stockSfifa.meters'), <input id={id('meters')} className={inputClass} inputMode="decimal" dir="ltr" maxLength={11} required disabled={disabled} value={selection.meters} aria-invalid={Boolean(fields['sfifa.worker.meters'])} onChange={event => patch({ meters: event.target.value })} />)}
    {(selected || retained) && <p className="rounded-lg bg-white p-3 text-sm font-semibold text-emerald-700 dark:bg-slate-800 dark:text-emerald-300" data-worker-sfifa-available>{t('fesla.stockSfifa.available', { meters: number(available) })}</p>}
  </div>;
}
