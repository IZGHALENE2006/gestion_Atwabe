import { useTranslation } from 'react-i18next';
import { workerSfifaUsage } from '../../../shared/workerSfifaUsage.js';

export function WorkerSfifaBalance({ work, compact = false }) {
  const { t, i18n } = useTranslation();
  const number = value => Number(value).toLocaleString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { maximumFractionDigits: 3 });
  if (!work.tailoringUses?.some(use => use.meters > 0) && !work.sfifaUsageHistory?.length) return null;
  const usage = workerSfifaUsage(work);
  const orders = new Map();
  for (const [index, use] of (work.tailoringUses || []).entries()) {
    if (!(use.meters > 0)) continue;
    const id = String(use.orderId || use.lineId || index);
    const order = orders.get(id) || { id, clientName: '', millimeters: 0 };
    order.clientName = use.clientName || order.clientName;
    order.millimeters += Math.round(use.meters * 1000);
    orders.set(id, order);
  }
  const orderNames = orders.size > 0 && <span className="mt-2 block space-y-1 text-xs leading-6" data-worker-sfifa-order-uses>{[...orders.values()].map(order => <span key={order.id} className="block break-words" data-worker-sfifa-order-use={order.id}>{t('workerSfifa.orderUsage', { meters: number(order.millimeters / 1000) })} (<bdi data-worker-sfifa-order-name>{order.clientName || t('workerSfifa.unnamedClient')}</bdi>)</span>)}</span>;
  if (compact) return <small className="mt-2 block rounded-lg bg-blue-50 p-2 text-blue-800 dark:bg-blue-950 dark:text-blue-200" data-worker-sfifa-balance>{t('workerSfifa.balance', { original: number(work.quantity), used: number(usage.usedMeters), remaining: number(usage.stockExpectedMeters) })}{orderNames}</small>;
  return <section className="work-detail-section" data-worker-sfifa-summary><h3 className="mb-4 font-bold">{t('workerSfifa.source')}</h3><dl className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">{[['original', work.quantity], ['used', usage.usedMeters], ['expected', usage.stockExpectedMeters], ['available', usage.availableMeters], ['received', usage.stockReceivedMeters]].map(([key, value]) => <div key={key} className="min-w-0 rounded-xl bg-blue-50 p-3 dark:bg-blue-950/40"><dt className="text-xs leading-6 text-slate-600 dark:text-slate-300">{t('workerSfifa.' + key)}</dt><dd className="mt-1 text-lg font-bold text-blue-800 dark:text-blue-200"><bdi>{number(value)}</bdi> {t('sfifaStock.unit')}</dd>{key === 'used' && orderNames}</div>)}</dl></section>;
}
export function WorkerSfifaHistory({ work }) {
  const { t, i18n } = useTranslation();
  if (!work.sfifaUsageHistory?.length) return null;
  const locale = i18n.language === 'ar' ? 'ar-MA' : 'fr-MA';
  const number = value => Number(value).toLocaleString(locale, { maximumFractionDigits: 3 });
  return <section className="work-detail-section" data-worker-sfifa-history><h3 className="mb-4 font-bold">{t('workerSfifa.history')}</h3><ol className="space-y-3">{[...work.sfifaUsageHistory].reverse().map((event, index) => <li key={event._id || index} className="min-w-0 rounded-xl border border-blue-100 p-3 dark:border-blue-900"><div className="flex flex-wrap justify-between gap-2"><strong>{t('workerSfifa.' + event.kind)}</strong><time className="text-xs text-slate-500" dateTime={event.date}>{new Date(event.date).toLocaleString(locale)}</time></div><p className="mt-2 break-words" dir="auto">{event.clientName}</p><p className="mt-2 text-sm text-blue-700 dark:text-blue-300">{t('workerSfifa.entry', { before: number(event.before), after: number(event.after) })}</p>{event.stockDelta > 0 && <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">{t('workerSfifa.stockReturn', { meters: number(event.stockDelta) })}</p>}{event.actorName && <p className="mt-2 text-xs text-slate-500" dir="auto">{event.actorName}</p>}</li>)}</ol></section>;
}
