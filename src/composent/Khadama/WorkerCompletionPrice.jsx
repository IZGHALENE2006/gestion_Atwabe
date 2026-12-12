import { useTranslation } from 'react-i18next';
import { workerHasPieceWages } from '../../../shared/workerMaterials.js';
import { WorkerAqadRate } from './WorkerAqadDetails.jsx';

export function WorkerCompletionWageLabel({ work, wage }) {
  const { t, i18n } = useTranslation();
  const money = value => Number(value).toLocaleString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { style: 'currency', currency: 'MAD' });
  if (work.aqad) return <WorkerAqadRate rate={{ rateQuantity: work.aqad.rateQuantity, rateAmount: wage }} />;
  return <>{money(wage)} {t(work.category === 'sfifa' ? 'workers.payroll.perMeter' : 'workers.payroll.perPiece')}</>;
}

export default function WorkerCompletionPrice({ work, value, onChange, disabled, error }) {
  const { t } = useTranslation();
  const original = work.aqad ? <WorkerAqadRate rate={work.aqad} /> : workerHasPieceWages(work) ? t('workers.work.pieceCards.variableWages') : work.unitWage === undefined ? t('workers.payroll.unpriced') : <WorkerCompletionWageLabel work={work} wage={work.unitWage} />;
  return <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/30" data-completion-pricing>
    <p className="mb-3 text-sm text-blue-800 dark:text-blue-200">{t('workers.work.completionPricing.original')}: <strong data-completion-original-wage>{original}</strong></p>
    <div className="work-field"><label htmlFor="worker-work-completionWage">{t(work.aqad ? 'workers.work.completionPricing.aqadWage' : work.category === 'sfifa' ? 'workers.work.completionPricing.meterWage' : 'workers.work.completionPricing.pieceWage', { count: work.aqad?.rateQuantity })}</label>
      <input id="worker-work-completionWage" data-completion-wage className="work-input" inputMode="decimal" dir="ltr" maxLength={13} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} placeholder={t('workers.work.completionPricing.placeholder')} aria-invalid={Boolean(error)} aria-describedby={'completion-wage-hint' + (error ? ' worker-work-completionWage-error' : '')} />
      <p id="completion-wage-hint" className="work-field-hint">{t('workers.work.completionPricing.hint')}</p>
      {error && <p id="worker-work-completionWage-error" className="work-field-error" role="alert">{t('workers.work.errors.' + error)}</p>}
    </div>
  </section>;
}
