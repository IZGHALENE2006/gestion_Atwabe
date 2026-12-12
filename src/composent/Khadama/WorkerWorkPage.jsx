import WorkerTransferDialog from './WorkerTransferDialog.jsx';
import { WORKER_DJELLABA_NUMBERS, workerMaterialRows } from '../../../shared/workerMaterials.js';
import useSearchTarget from "../../hooks/useSearchTarget.js";
import { shopPieceNumber } from '../../../shared/workerShopFlow.js';
import { workerSfifaNumberLabel } from './workerSfifaLabels.js';
import { workerSfifaCreditsStock } from '../../../shared/workerSfifa.js';
import EmployeeOperation from "../permissions/EmployeeOperation.jsx";
import WorkerPayroll from "./WorkerPayroll.jsx";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { IoAddOutline, IoArrowBackOutline, IoBriefcaseOutline, IoBusinessOutline, IoCallOutline, IoCheckmarkCircleOutline, IoCheckmarkDoneOutline, IoCubeOutline, IoPeopleOutline, IoPersonOutline, IoSearchOutline, IoTimeOutline } from "react-icons/io5";
import { WORKER_CATEGORIES } from "../../../shared/workers.js";
import { WORK_TRACKING_CATEGORIES, WORK_TYPES, workerWorkTotals, workerWorkType, workerWorkGarmentType } from "../../../shared/workerWork.js";
import { loadWorkerWork } from "./workersApi.js";
import WorkerWorkTable from "./WorkerWorkTable.jsx";
import WorkerWorkForm from "./WorkerWorkForm.jsx";
import WorkerWorkActionDialog from "./WorkerWorkActionDialog.jsx";
import { TAILORING_SFIFA_GARMENT_TYPES } from "../../../shared/tailoring.js";
import WorkerGarmentChoices from "./WorkerGarmentChoices.jsx";
import TrouserSummary from "./TrouserSummary.jsx";
import "./workerWork.css";

const searchable = value => String(value || "").normalize("NFKC").toLocaleLowerCase();
const colorLabel = value => String(value || "").trim().replace(/\s+/g, " ");
const workColors = work => work.category === "trousers" ? (work.shopTrouser?.colors || []).map(color => color.name) : workerMaterialRows(work).map(row => row.fabricColor);
const workModelNumber = work => work.shopDjellaba?.modelNumber ?? workerMaterialRows(work)[0]?.modelNumber;
export default function WorkerWorkPage() {
  const { category, workerId } = useParams();
  const [params, setParams] = useSearchParams();
  const workType = WORK_TYPES.includes(params.get("type")) ? params.get("type") : "";
  const splitGarments = category === 'machine' || workType === 'shop' && ['finishing', 'mesbanto'].includes(category);
  const garmentType = splitGarments && [...TAILORING_SFIFA_GARMENT_TYPES, "legacy"].includes(params.get("garment")) ? params.get("garment") : "";
  const needsGarment = splitGarments && Boolean(workType) && !garmentType;
  const matchesSearchTarget = useSearchTarget();
  const { t, i18n } = useTranslation();
  const token = useSelector(state => state.LoginAdmin.token);
  const [transfer, setTransfer] = useState(null);
  const [result, setResult] = useState(null), [attempt, setAttempt] = useState(0), [editor, setEditor] = useState(null), [status, setStatus] = useState(null), [view, setView] = useState(null), [payrollRevision, setPayrollRevision] = useState(0);
  const scope = `${workerId}:${category}`, workScope = `${scope}:${workType}:${garmentType}`;
  const validCategory = WORK_TRACKING_CATEGORIES.includes(category), isSfifa = category === "sfifa", isTrousers = category === "trousers";
  const state = result?.token === token && result.scope === scope && result.attempt === attempt ? result : { worker: null, works: [], permissions: {}, loading: true, error: "" };
  const filterShopGarments = workType === 'shop' && TAILORING_SFIFA_GARMENT_TYPES.includes(garmentType);
  const filterShopColors = filterShopGarments || workType === 'shop' && isTrousers;
  const filters = view?.scope === workScope ? view : { status: "all", query: "" };
  useEffect(() => {
    if (!token || !validCategory) return;
    const controller = new AbortController();
    loadWorkerWork(token, workerId, category, controller.signal).then(data => {
      if (!data.worker || !Array.isArray(data.works)) throw new Error("Invalid worker work response");
      if (!controller.signal.aborted) setResult({ ...data, token, scope, attempt, loading: false, error: "" });
    }).catch(error => { if (!controller.signal.aborted) setResult({ worker: null, works: [], permissions: {}, token, scope, attempt, loading: false, error: error.response?.status === 403 ? "forbidden" : error.response?.status === 404 ? "notFound" : "loadWorkFailed" }); });
    return () => controller.abort();
  }, [token, workerId, category, scope, attempt, validCategory]);
  const reload = () => { setTransfer(null); setEditor(null); setStatus(null); setAttempt(value => value + 1); };
  const edit = (work = null, mode = work ? "complete" : "new") => { setEditor({ token, scope: workScope, work, mode }); setStatus(null); };
  const transferred = (work, recipient, nextCategory) => {
    setTransfer(null); setAttempt(value => value + 1);
    setStatus({ token, scope: workScope, key: 'transfer', name: recipient.name, category: nextCategory,
      link: '/Home/Khadama/' + nextCategory + '/workers/' + recipient._id + '?type=' + workerWorkType(work) + (workerWorkType(work) === 'shop' ? '&garment=' + workerWorkGarmentType(work) : '') });
  };
  const saved = work => {
    if (Array.isArray(work)) {
      setPayrollRevision(value => value + 1); setAttempt(value => value + 1);
      setResult(current => current?.token === token && current.scope === scope ? { ...current, works: [...work, ...current.works.filter(row => !work.some(saved => saved._id === row._id))].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b._id.localeCompare(a._id)) } : current);
      setStatus({ token, scope: workScope, key: "batchSaved", count: work.length }); setEditor(null); setView(null); return;
    }
    setPayrollRevision(value => value + 1);
    if (work.shopBarcode) setAttempt(value => value + 1);
    setResult(current => current?.token === token && current.scope === scope ? { ...current, works: work.deleted ? current.works.filter(entry => entry._id !== work._id) : [work, ...current.works.filter(entry => entry._id !== work._id)].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b._id.localeCompare(a._id)) } : current);
    const key = editor.mode === 'edit' ? 'editing.saved' : work.cancelled ? 'cancelledSaved' : editor.mode === 'resume' ? 'resumedSaved' : editor.mode === "delete" ? "deletedSaved" : editor.mode === "increase" ? "increasedSaved" : `${isSfifa ? "sfifa." : ""}${editor.work ? isSfifa && !workerSfifaCreditsStock(work) ? "clientCompletedSaved" : "completedSaved" : "assignedSaved"}`;
    setStatus({ token, scope: workScope, key }); setEditor(null); setView(null);
  };
  if (!token) return <Navigate to="/LoginChoise" replace />;
  if (!validCategory) return <Navigate to={WORKER_CATEGORIES.includes(category) ? `/Home/Khadama/${category}` : "/Home/Khadama"} replace />;
  const typeWorks = state.works.filter(work => workerWorkType(work) === workType);
  const works = splitGarments && garmentType ? typeWorks.filter(work => (workerWorkGarmentType(work) || "legacy") === garmentType) : typeWorks;
  const typeLabel = type => t(`workers.work.${isTrousers || category === "shirts" ? category + "." : ""}types.${type}`);
  const totals = workerWorkTotals(works, category);
  const number = value => new Intl.NumberFormat(i18n.language === "ar" ? "ar-MA" : "fr-MA", { maximumFractionDigits: 3 }).format(value);
  const counts = { all: works.length, inProgress: works.filter(work => work.remainingQuantity > 0).length, done: works.filter(work => work.remainingQuantity === 0).length };
  const matchesModelNumber = work => !filterShopGarments || !filters.modelNumber || String(workModelNumber(work)) === filters.modelNumber;
  const colors = new Map();
  if (filterShopColors) works.filter(matchesModelNumber).forEach(work => workColors(work).forEach(color => {
    const label = colorLabel(color);
    if (label && !colors.has(searchable(label))) colors.set(searchable(label), label);
  }));
  const colorOptions = [...colors].sort(([, a], [, b]) => a.localeCompare(b, i18n.language, { numeric: true }));
  const selectedColor = colors.has(filters.color) ? filters.color : "";
  const visible = works.filter(matchesSearchTarget).filter(matchesModelNumber).filter(work => {
    const statusMatches = filters.status === "all" || (filters.status === "done" ? work.remainingQuantity === 0 : work.remainingQuantity > 0);
    const title = work.category === "sfifa" ? `${t(`sfifaStock.widths.${work.sfifa.width}`)} ${workerSfifaNumberLabel(work.sfifa, t)} ${work.sfifa.code ?? ""}` : [work.productName, work.trouserType ? t(`workers.work.trousers.styles.${work.trouserType}`) : "", work.shopTrouser?.fabricType, ...(work.aqad?.colors || []).flatMap(color => [color.name, color.number]), work.shopTrouser?.fabricReference, work.shopTrouser?.size, work.shopTrouser?.length, ...(work.shopTrouser?.colors || []).flatMap(color => [color.name, color.number]), work.shopBarcode, work.tailoring?.barcode, work.tailoring?.phone, ...(work.tailoring?.items || []).flatMap(item => [item.fabricType, item.fabricColor])].join(" ");
    const colorMatches = !filterShopColors || !selectedColor || workColors(work).some(color => searchable(colorLabel(color)) === selectedColor);
    return statusMatches && colorMatches && (searchable(title).includes(searchable(filters.query.trim())) || shopPieceNumber(work, filters.query) !== null);
  });
  const patchView = value => setView({ ...filters, ...value, scope: workScope });
  return <main dir={i18n.dir()} className="work-page"><div className="work-container">
    <Link to={`/Home/Khadama/${category}`} className="work-back"><IoArrowBackOutline className="rtl:rotate-180" />{t("workers.work.back")}</Link>
    {workType && <button type="button" data-choose-work-type onClick={() => { setParams({}); setEditor(null); }} className="work-back worker-type-back"><IoArrowBackOutline className="rtl:rotate-180" />{t("workers.work.changeWorkType")}</button>}
    {splitGarments && garmentType && <button type="button" data-choose-work-garment onClick={() => { setParams({ type: workType }); setEditor(null); }} className="work-back worker-type-back"><IoArrowBackOutline className="rtl:rotate-180" />{t("workers.work.chooseGarmentType")} · {t(garmentType === "legacy" ? "workers.work.legacyGarments" : "fesla.garmentTypes." + garmentType)}</button>}
    <header className="work-hero"><div className="work-person"><span className="work-avatar" aria-hidden="true"><IoPersonOutline /></span><div className="work-person-copy"><p className="work-eyebrow">{t("workers.work.title")} · {t(`workers.categories.${category}`)}</p><h1 dir="auto">{state.worker?.name || t("workers.work.title")}</h1>{state.worker && <a className="work-phone" href={`tel:${state.worker.phone.replace(/[^\d+]/g, "")}`}><IoCallOutline /><bdi dir="ltr">{state.worker.phone}</bdi></a>}</div></div><div className="work-hero-actions">{workType && !needsGarment && garmentType !== "legacy" && state.canAssign && state.permissions.assign && <button type="button" data-add-work onClick={() => edit()} className="work-button work-button-blue"><IoAddOutline />{t("workers.work.add")}</button>}{isSfifa && <Link to="/Home/SfifaStock" data-open-sfifa-stock className="work-button work-button-quiet"><IoCubeOutline />{t("sfifaStock.title")}</Link>}</div></header>
    {state.loading && <p role="status" className="work-empty">{t("common.loading")}</p>}
    {state.error && <div role="alert" className="work-feedback work-feedback-error"><p>{t(`workers.work.errors.${state.error}`)}</p><button type="button" onClick={reload} className="work-text-button">{t("workers.retry")}</button></div>}
    {!state.loading && !state.error && state.worker && <EmployeeOperation module="workers" anyOf={["payroll","pay","advance","download"]}><WorkerPayroll key={`${token}:${workerId}`} token={token} worker={state.worker} revision={`${attempt}:${payrollRevision}`} /></EmployeeOperation>}
    {!state.loading && !state.error && isTrousers && workType !== "shop" && <TrouserSummary works={state.works} />}
    {!state.loading && !state.error && (!workType ? <section className="worker-type-section" aria-labelledby="worker-type-title"><h2 id="worker-type-title">{t("workers.work.chooseWorkType")}</h2><div className="worker-type-grid">{WORK_TYPES.map(type => <button type="button" key={type} data-work-type={type} onClick={() => setParams({ type })} className={`worker-type-card worker-type-${type}`}><span className="worker-type-icon" aria-hidden="true">{type === "shop" ? <IoBusinessOutline /> : <IoPeopleOutline />}</span><h3>{typeLabel(type)}</h3><p>{t(`workers.work.${isTrousers || category === "shirts" ? category + "." : ""}typeHints.${type}`)}</p><strong>{t("workers.work.workCount", { count: state.works.filter(work => workerWorkType(work) === type).length })}</strong></button>)}</div></section> : needsGarment ? <WorkerGarmentChoices works={typeWorks} onChoose={kind => { setParams({ type: workType, garment: kind }); setEditor(null); }} /> : <>
      <nav className="worker-type-tabs" aria-label={t("workers.work.chooseWorkType")}>{WORK_TYPES.map(type => <button type="button" key={type} data-work-type={type} aria-pressed={workType === type} onClick={() => { setParams({ type }); setEditor(null); }}>{type === "shop" ? <IoBusinessOutline aria-hidden="true" /> : <IoPeopleOutline aria-hidden="true" />}{typeLabel(type)}</button>)}</nav>
      {state.worker?.deletedAt && <p role="status" className="worker-removal-note" data-deleted-worker-note>{t("workers.removal.accountHint")}</p>}{isSfifa && <p className="work-stock-note"><IoCheckmarkCircleOutline aria-hidden="true" />{t(`workers.work.sfifa.${workType === "client" ? "clientSubtitle" : "subtitle"}`)}</p>}
      {status?.token === token && status.scope === workScope && <p role="status" className="work-feedback work-feedback-success"><IoCheckmarkCircleOutline aria-hidden="true" />{status.key === "transfer" ? <span>{t("workers.transfer.saved", { name: status.name, section: t("workers.categories." + status.category) })}<Link to={status.link} className="worker-transfer-open-link">{t("workers.transfer.openWorker")}</Link></span> : status.key === "batchSaved" ? t(workType === "shop" ? "workerShopBatch.done" : "workerClientBatch.done", { count: status.count }) : t(`workers.work.${status.key}`)}</p>}
      {!isTrousers || workType === "shop" ? <dl className="worker-summary">{["quantity", "completedQuantity", "remainingQuantity"].map(key => <div key={key}><dt>{t(`workers.work.design.${key}`)}</dt><dd data-work-total={key} data-value={totals[key]} className={`worker-amount-${key}`}><bdi>{number(totals[key])}</bdi>{isSfifa && <small>{t("sfifaStock.unit")}</small>}</dd></div>)}</dl> : null}
      <section className="work-list-section" aria-labelledby="work-list-title"><div className="work-list-heading"><div><p className="work-eyebrow">{typeLabel(workType)}</p><h2 id="work-list-title">{t("workers.work.design.workList")} <span>{number(counts.all)}</span></h2></div><div className="work-list-controls">
        {filterShopGarments &&
          <label className="work-number-filter"><span>{t('workers.work.shopDjellaba.modelNumber')}</span><select className="work-input" data-filter-djellaba-number value={filters.modelNumber || ''} onChange={event => patchView({ modelNumber: event.target.value, color: "" })}><option value="">{t('workers.work.shopDjellaba.allNumbers')}</option>{WORKER_DJELLABA_NUMBERS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        }
        {filterShopColors && <label className="work-number-filter work-color-filter"><span>{t('workers.work.shopDjellaba.color')}</span><select className="work-input" data-filter-work-color data-filter-djellaba-color={filterShopGarments ? '' : undefined} value={selectedColor} onChange={event => patchView({ color: event.target.value })}><option value="">{t('workers.work.shopDjellaba.allColors')}</option>{colorOptions.map(([value, label]) => <option key={value} value={value} dir="auto">{label}</option>)}</select></label>}
        <label className="work-search"><IoSearchOutline aria-hidden="true" /><span className="sr-only">{t("workers.work.design.search")}</span><input type="search" data-search-work value={filters.query} onChange={event => patchView({ query: event.target.value })} placeholder={t("workers.work.design.search")} /></label></div></div>
        <div className="work-filter-tabs" aria-label={t("workers.work.design.statusFilter")}>{["all", "inProgress", "done"].map(key => <button key={key} type="button" data-work-filter={key} aria-pressed={filters.status === key} onClick={() => patchView({ status: key })}>{key === "all" ? <IoBriefcaseOutline aria-hidden="true" /> : key === "done" ? <IoCheckmarkDoneOutline aria-hidden="true" /> : <IoTimeOutline aria-hidden="true" />}{t(key === "all" ? "workers.work.design.allWorks" : `workers.work.${key}`)}<span>{number(counts[key])}</span></button>)}</div>
        {visible.length ? <WorkerWorkTable canTransfer={state.permissions.assign} onTransfer={work => { setTransfer({ token, scope: workScope, work }); setStatus(null); }} works={visible} worker={state.worker} category={category} canEditWork={state.permissions.editWork && state.canAssign} onEditWork={work => edit(work, 'edit')} canComplete={state.permissions.complete} canIncrease={state.permissions.increase && state.canAssign} canDelete={state.permissions.deleteWork || state.permissions.cancelWork} canResume={state.permissions.resume} onComplete={edit} onIncrease={work => edit(work, "increase")} onDelete={work => edit(work, "delete")} onCancel={work => edit(work, 'cancel')} onResume={work => edit(work, 'resume')} /> : <div className="work-empty"><IoBriefcaseOutline aria-hidden="true" /><h3>{t(works.length ? "workers.work.design.noResults" : "workers.work.empty")}</h3>{works.length ? <button type="button" className="work-text-button" onClick={() => setView(null)}>{t("workers.work.design.clearFilters")}</button> : state.permissions.assign && state.canAssign && <p>{t(isSfifa ? "workers.work.sfifa.emptyHint" : isTrousers && workType === "client" ? "workers.work.trousers.emptyHint" : category === "brim" ? "workers.work.brimEmptyHint" : workType === "client" ? "workers.work.clientEmptyHint" : "workers.work.emptyHint")}</p>}</div>}
      </section>
    </>)}
  </div>{transfer?.token === token && transfer.scope === workScope && state.worker && <WorkerTransferDialog key={token + transfer.work._id} token={token} worker={state.worker} work={transfer.work} onClose={() => setTransfer(null)} onSaved={transferred} />}{editor?.token === token && editor.scope === workScope && state.worker && (["increase", "delete", 'cancel', 'resume'].includes(editor.mode) ? <WorkerWorkActionDialog key={`${editor.mode}-${editor.work._id}`} token={token} worker={state.worker} work={editor.work} mode={editor.mode} onClose={() => setEditor(null)} onSaved={saved} onReload={reload} /> : <WorkerWorkForm key={editor.work?._id || `new-${workType}`} token={token} worker={state.worker} category={category} workType={workType} garmentType={garmentType && garmentType !== "legacy" ? garmentType : undefined} work={editor.mode === 'edit' ? undefined : editor.work} editWork={editor.mode === 'edit' ? editor.work : undefined} onClose={() => setEditor(null)} onSaved={saved} onReload={reload} />)}</main>;
}
