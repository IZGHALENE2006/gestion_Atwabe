import { useTranslation } from 'react-i18next';
import { workerExpectedWageCents } from '../../../shared/workerPayroll.js';
import { aqadCompletedColors } from '../../../shared/workerAqad.js';
import './workerAqad.css';
export function WorkerAqadRate({ rate }) {
  const { t, i18n } = useTranslation();
  const number = value => Number(value).toLocaleString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { maximumFractionDigits: 2 });
  return <span data-aqad-saved-rate>{t('workers.work.aqad.rateLabel', { count: number(rate.rateQuantity), amount: number(rate.rateAmount) + ' ' + t('fesla.currency') })}</span>;
}
export default function WorkerAqadDetails({ work, showFinancials }) {
  const { t } = useTranslation(), completed = aqadCompletedColors(work);
  const cents = workerExpectedWageCents(work);
  return <section className="work-detail-section" data-aqad-details><h3>{t('workers.work.aqad.colors')}</h3><p className="work-field-hint" dir="auto">{work.aqad.fabricType}{work.aqad.fabricReference ? ' · ' + work.aqad.fabricReference : ''}</p>{showFinancials && <p className="aqad-rate-note"><WorkerAqadRate rate={work.aqad} /> · {t('workers.work.aqad.totalWage')}: <bdi>{(cents / 100).toFixed(2)} {t('fesla.currency')}</bdi></p>}<div className="worker-table-scroll"><table className="aqad-detail-table"><thead><tr>{['colors', 'assigned', 'completed', 'remaining'].map(key => <th scope="col" key={key}>{t('workers.work.aqad.' + key)}</th>)}</tr></thead><tbody>{work.aqad.colors.map(color => <tr key={color.colorId}><th scope="row" dir="auto">{color.name}{color.number ? ' · ' + color.number : ''}</th><td>{color.quantity}</td><td>{completed.get(String(color.colorId)) || 0}</td><td>{color.quantity - (completed.get(String(color.colorId)) || 0)}</td></tr>)}</tbody></table></div></section>;
}
