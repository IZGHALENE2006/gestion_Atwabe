import { useTranslation } from 'react-i18next';
import { aqadCompletedColors, aqadQuantity } from '../../../shared/workerAqad.js';
import './workerAqad.css';
export default function WorkerAqadCompletion({ work, value = [], onChange, disabled, fields = {} }) {
  const { t } = useTranslation(), completed = aqadCompletedColors(work);
  const patch = (colorId, quantity) => {
    const next = [...value.filter(row => row.colorId !== colorId), { colorId, quantity }].filter(row => row.quantity !== '' && row.quantity !== '0');
    onChange({ aqadColors: next, quantity: String(next.reduce((sum, row) => sum + (aqadQuantity(row.quantity, true) || 0), 0)) });
  };
  return <fieldset className="aqad-color-choices" disabled={disabled} id="worker-work-aqadColors" tabIndex={-1} data-aqad-completion><legend>{t('workers.work.aqad.complete')}</legend><p className="work-field-hint">{t('workers.work.aqad.completeHint')}</p>{work.aqad.colors.map(color => {
    const done = completed.get(String(color.colorId)) || 0, remaining = color.quantity - done;
    return <div key={color.colorId} className="aqad-color-row"><div><strong dir="auto">{color.name}{color.number ? ' · ' + color.number : ''}</strong><p className="work-field-hint">{t('workers.work.aqad.assigned')}: {color.quantity} · {t('workers.work.aqad.completed')}: {done} · {t('workers.work.aqad.remaining')}: {remaining}</p></div><div className="work-field"><label htmlFor={'aqad-complete-' + color.colorId}>{t('workers.work.aqad.quantity')}</label><input id={'aqad-complete-' + color.colorId} data-aqad-complete-color={color.colorId} className="work-input" inputMode="numeric" dir="ltr" maxLength={7} disabled={!remaining} value={value.find(row => row.colorId === color.colorId)?.quantity ?? ''} placeholder="0" aria-label={t('workers.work.aqad.completionQuantity', { name: color.name })} onChange={event => patch(color.colorId, event.target.value)} /></div></div>;
  })}{(fields.aqadColors || Object.keys(fields).some(key => key.startsWith('aqadColors.'))) && <p className="work-field-error" role="alert">{t('workers.work.errors.' + (fields.aqadColors || 'invalidAqadQuantity'))}</p>}</fieldset>;
}
