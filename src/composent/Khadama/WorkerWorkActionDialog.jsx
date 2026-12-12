import WorkerAqadFields from './WorkerAqadFields.jsx';
import { createRequestId } from '../../../shared/requestId.js';
import { workerSfifaNumberLabel } from './workerSfifaLabels.js';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IoAddCircleOutline, IoCloseOutline, IoTrashOutline } from 'react-icons/io5';
import { validateWorkerIncrease, hasShopTrouserColors, workerWorkCompleted, workerWorkGarmentType, workQuantityUnits } from '../../../shared/workerWork.js';
import { SFIFA_STOCK_SCALE } from '../../../shared/sfifaStock.js';
import { deleteWorkerWork, increaseWorkerWork, cancelWorkerWork, resumeWorkerWorkMaterials } from './workersApi.js';
import { usesWorkerMaterials, workerHasPieceWages, resizeWorkerMaterialLines } from '../../../shared/workerMaterials.js';
import WorkerMaterialPicker from './WorkerMaterialPicker.jsx';
import WorkerOrderPicker from './WorkerOrderPicker.jsx';
import WorkerBlockingNotice from './WorkerBlockingNotice.jsx';
import { isShopDjellabaBatch } from '../../../shared/workerShopDjellaba.js';
import WorkerShopDjellabaFields from './WorkerShopDjellabaFields.jsx';
import WorkerShopTrouserFields from './WorkerShopTrouserFields.jsx';

export default function WorkerWorkActionDialog({ token, worker, work, mode, onClose, onSaved, onReload }) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null), savingRef = useRef(false), submissionRef = useRef(null);
  const deleting = mode === 'delete', cancelling = mode === 'cancel', resuming = mode === 'resume', confirming = mode !== 'increase', isSfifa = work.category === 'sfifa';
  const completed = (deleting || cancelling) && workerWorkCompleted(work) && work.materialStatus !== "returning";
  const garmentType = workerWorkGarmentType(work);
  const djellabaBatch = isShopDjellabaBatch(work);
  const withMaterials = !djellabaBatch && !confirming && usesWorkerMaterials(work.category, work.workType, garmentType);
  const titleKey = cancelling ? 'cancelWork' : resuming ? 'resumeMaterials' : deleting ? 'remove' : 'increase';
  const linked = Boolean(work.tailoring) && !isSfifa;
  const coloredTrousers = hasShopTrouserColors(work);
  const [data, setData] = useState(() => ({ aqadColors: [], materials: {}, ...(djellabaBatch ? { shopDjellaba: { ...work.shopDjellaba, colorIds: [], unitWage: work.shopDjellaba.unitWage ?? '' } } : {}), ...(coloredTrousers ? { shopTrouser: { colorIds: [] } } : {}), quantity: withMaterials && !linked ? '1' : '', orderId: String(work.tailoring?.orderId || ''), lineIds: withMaterials && !linked ? [createRequestId().replaceAll('-', '').slice(0, 24)] : [] }));
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [fields, setFields] = useState({}), [blockers, setBlockers] = useState([]);
  useEffect(() => {
    const dialog = dialogRef.current; dialog.showModal();
    dialog.querySelector(confirming ? '[data-cancel-work-action]' : linked ? '#worker-work-lineIds' : '#work-increase-quantity')?.focus();
    return () => dialog.close();
  }, [confirming, linked]);
  const close = () => { if (!savingRef.current) { dialogRef.current.close(); onClose(); } };
  const patch = input => { setData(current => ({ ...current, ...input, ...(withMaterials && !linked && input.quantity !== undefined ? { lineIds: resizeWorkerMaterialLines(current.lineIds, input.quantity, () => createRequestId().replaceAll('-', '').slice(0, 24)) } : {}) })); setError(''); setFields({}); setBlockers([]); };
  let increase;
  const values = () => { const { materials, ...rest } = data; return { ...rest, ...(withMaterials ? { materials: data.lineIds.map(lineId => ({ lineId, ...materials[lineId] })) } : {}) }; };
  try { if (!confirming) increase = validateWorkerIncrease(values(), work); } catch { /* The form displays field validation on submit. */ }
  const number = value => new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA', { maximumFractionDigits: 3 }).format(value);
  const amount = value => <><bdi>{number(value)}</bdi>{isSfifa && <small className="work-unit"> {t('sfifaStock.unit')}</small>}</>;
  const next = increase ? (workQuantityUnits(work.remainingQuantity, work.category) + workQuantityUnits(increase.quantity, work.category)) / (isSfifa ? SFIFA_STOCK_SCALE : 1) : work.remainingQuantity;
  const submit = async event => {
    event.preventDefault(); if (savingRef.current || completed) return;
    let input;
    if (!confirming) {
      try { input = validateWorkerIncrease(values(), work); }
      catch (failure) { setFields(failure.fields || {}); setError('invalidWork'); return; }
      const fingerprint = JSON.stringify(input);
      if (submissionRef.current?.fingerprint !== fingerprint) submissionRef.current = { fingerprint, requestId: createRequestId() };
    }
    if (!submissionRef.current) submissionRef.current = { requestId: createRequestId() };
    savingRef.current = true; setSaving(true); setError(''); setFields({}); setBlockers([]);
    try {
      const requestId = submissionRef.current.requestId;
      const result = cancelling ? await cancelWorkerWork(token, worker._id, work, requestId) : resuming ? await resumeWorkerWorkMaterials(token, worker._id, work) : deleting ? await deleteWorkerWork(token, worker._id, work, requestId) : await increaseWorkerWork(token, worker._id, work, input, requestId);
      if (dialogRef.current?.open) { dialogRef.current.close(); onSaved(result); }
    } catch (failure) {
      if (dialogRef.current?.open) {
        const code = failure.response?.data?.message;
        setError(['shopHasLaterStage', 'shopFlowFixedQuantity', 'materialsPending', 'materialsReturnLimit', 'cannotCancelCompleted', 'materialStockUnavailable', 'insufficientFabric', 'insufficientSfifa', 'invalidMaterialSection', 'invalidWork', 'invalidRequest', 'workRequestConflict', 'workerSectionChanged', 'workNotFound', 'sfifaWorkUsedInOrder', 'workConflict', 'workDeleted', 'workerDeleted', 'forbidden', 'notFound', 'orderNotFound', 'orderAlreadyDelivered', 'orderGarmentsChanged', 'garmentAlreadyAssigned', 'garmentInProgress', 'clientMachineRequired', 'clientFinishingRequired', 'clientShirtsRequired'].includes(code) ? code : withMaterials || cancelling || resuming ? 'materialsPending' : 'saveWorkFailed');
        if (['materialStockUnavailable', 'insufficientFabric', 'insufficientSfifa'].includes(code)) submissionRef.current = null;
        setFields(failure.response?.data?.fields || {}); setBlockers(failure.response?.data?.blockers || []);
      }
    } finally { savingRef.current = false; if (dialogRef.current?.open) setSaving(false); }
  };
  return <dialog ref={dialogRef} dir={i18n.dir()} className={`work-dialog ${withMaterials || djellabaBatch && !confirming ? 'work-material-dialog' : ''}`} aria-labelledby="work-action-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header className="work-dialog-header"><span className="work-dialog-icon" aria-hidden="true">{deleting || cancelling ? <IoTrashOutline /> : <IoAddCircleOutline />}</span><div><p className="work-eyebrow">{worker.name} · {t(`workers.categories.${work.category}`)}</p><h2 id="work-action-title">{t('workers.work.' + titleKey)}</h2></div><button type="button" disabled={saving} onClick={close} className="work-close" aria-label={t('dialog.close')}><IoCloseOutline /></button></header>
    <form noValidate onSubmit={submit}><div className="work-dialog-body">
      <p className="work-completion-identity">{isSfifa ? <>{t(`sfifaStock.widths.${work.sfifa.width}`)} · <bdi dir="ltr">{workerSfifaNumberLabel(work.sfifa, t)}</bdi></> : work.productName}</p>
      {confirming ? <><p className="work-action-delete-copy">{t('workers.work.' + (cancelling || deleting && (work.materials?.length || work.shopTrouser?.metersPerPiece !== undefined) && work.completedQuantity === 0 ? (djellabaBatch ? 'cancelDjellabaWorkConfirm' : work.shopTrouser?.metersPerPiece !== undefined ? 'cancelTrouserWorkConfirm' : 'cancelWorkConfirm') : resuming ? 'resumeMaterialsHint' : 'deleteConfirm'))}</p>{isSfifa && work.completions.some(event => event.stockCredited !== false) && <p className="work-field-hint">{t('workers.work.deleteSfifaHint')}</p>}{cancelling && <p className="work-field-hint">{t('workers.work.cancelMaterialsHint')}</p>}</> : <>
        <fieldset disabled={saving || error === 'materialsPending'} className="work-form-fields">
          {work.aqad ? <WorkerAqadFields token={token} workerId={worker._id} fixedWork={work} value={{ aqad: { ...work.aqad, colors: data.aqadColors } }} onChange={({ aqad, quantity }) => patch({ aqadColors: aqad.colors, quantity })} disabled={saving} fields={fields} /> : djellabaBatch ? <WorkerShopDjellabaFields garmentType={garmentType} token={token} workerId={worker._id} fixedWork={work} value={data} onChange={patch} disabled={saving} fields={fields} /> : coloredTrousers ? <WorkerShopTrouserFields token={token} workerId={worker._id} fixedWork={work} value={data} onChange={patch} disabled={saving} fields={fields} /> : linked ? <WorkerOrderPicker token={token} workerId={worker._id} category={work.category} garmentType={work.tailoring?.garmentType} trouserType={work.category === "trousers" ? work.trouserType : undefined} orderId={data.orderId} lineIds={data.lineIds} onChange={patch} disabled={saving} fields={fields} fixedOrder /> : <div className="work-field"><label htmlFor="work-increase-quantity">{t(isSfifa ? 'workers.work.increaseMeters' : 'workers.work.increaseQuantity')}</label><input id="work-increase-quantity" className="work-input work-number-input" type="text" dir="ltr" inputMode={isSfifa ? 'decimal' : 'numeric'} value={data.quantity} onChange={event => patch({ quantity: event.target.value })} maxLength={isSfifa ? 11 : 7} required aria-invalid={Boolean(fields.quantity)} aria-describedby={fields.quantity ? 'work-increase-error' : undefined} />{fields.quantity && <p id="work-increase-error" className="work-field-error">{t(`workers.work.errors.${fields.quantity}`)}</p>}</div>}
          {withMaterials && <WorkerMaterialPicker token={token} workerId={worker._id} workType={work.workType} garmentType={garmentType} lineIds={data.lineIds} value={data.materials} onChange={materials => patch({ materials })} wages={workerHasPieceWages(work)} disabled={saving || error === 'materialsPending'} fields={fields} />}
        </fieldset>
        <dl className="work-completion-preview work-increase-preview"><div className="work-tone-blue"><dt>{t('workers.work.design.remainingBefore')}</dt><dd>{amount(work.remainingQuantity)}</dd></div><div className="work-tone-green"><dt>{t('workers.work.remainingAfterIncrease')}</dt><dd data-work-increase-preview data-value={next}>{amount(next)}</dd></div></dl>
      </>}
      {completed && <p role="alert" className="work-feedback work-feedback-error">{t("workers.work.errors.cannotCancelCompleted")}</p>}
      {error && <div role="alert" className="work-feedback work-feedback-error"><p>{t(`workers.work.errors.${error}`)}</p>{error === 'garmentInProgress' && <WorkerBlockingNotice blockers={blockers} />}{['insufficientFabric', 'insufficientSfifa', 'materialStockUnavailable', 'materialsPending', 'cannotCancelCompleted', 'workConflict', 'workDeleted', 'workNotFound', 'workerSectionChanged', 'garmentAlreadyAssigned', 'garmentInProgress', 'clientMachineRequired', 'clientFinishingRequired', 'clientShirtsRequired', 'orderNotFound', 'orderAlreadyDelivered', 'orderGarmentsChanged'].includes(error) && <button type="button" disabled={saving} onClick={onReload} className="work-text-button">{t('workers.work.reload')}</button>}</div>}
    </div><footer className="work-dialog-footer"><button data-cancel-work-action type="button" disabled={saving} className="work-button work-button-quiet" onClick={close}>{t('common.cancel')}</button><button type="submit" disabled={saving || completed} className={`work-button ${deleting || cancelling ? 'work-button-red' : 'work-button-blue'}`}>{t(saving ? 'common.loading' : cancelling ? 'workers.work.confirmCancelWork' : resuming ? 'workers.work.resumeMaterials' : deleting ? 'workers.work.confirmDelete' : 'workers.work.saveIncrease')}</button></footer></form>
  </dialog>;
}
