import CustomerDebtPaymentScope from '../Clients/CustomerDebtPaymentScope.jsx';
import useCustomerDebtPayment from '../Clients/useCustomerDebtPayment.js';
import { expensesWithFourFille } from '../../../shared/tailoringFourFilleCosts.js';
import { createRequestId } from '../../../shared/requestId.js';
import TailoringClientPicker from "./TailoringClientPicker.jsx";
import TailoringCreditChoice from "./TailoringCreditChoice.jsx";
import { creditDeliveryDepositValid } from "../../../shared/tailoringCredit.js";
import "./tailoringCredit.css";
import "../Clients/clientTailoring.css";
import { quoteTailoringAdjustments, tailoringSuggestedDeposit } from "../../../shared/tailoringAdjustments.js";
import TailoringDiscountField from "./TailoringDiscountField.jsx";
import TailoringPricingSummary from "./TailoringPricingSummary.jsx";
import "./tailoringAdjustments.css";
import { useSelector } from "react-redux";
import useEmployeeOperations from "../../hooks/useEmployeeOperations.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { IoAddOutline, IoCloseOutline } from "react-icons/io5";
import { MAX_TAILORING_ITEMS, todayTailoringDate, tailoringMoneyCents, validateTailoringOrder, tailoringRemainingAmount, tailoringOrderItems, tailoringGarmentType, tailoringProfitAmount, tailoringHasExpenses, tailoringUsesSfifa } from "../../../shared/tailoring.js";
import { loadFabrics } from "../Atwabe/fabricsApi.js";
import { djellabaItemCosts, djellabaItemSalePrice, djellabaCostsTotal, tailoringFabricCost, tailoringFabricCostsTotal, trouserLaborRates, trouserLaborCostsTotal, trouserOrderCostsTotal } from "../../../shared/tailoringCosts.js";
import DjellabaSettingsDialog from "./DjellabaSettingsDialog.jsx";
import { saveTailoringOrder, loadDjellabaCostSettings } from "./feslaApi.js";
import TailoringOrderItemForm from "./TailoringOrderItemForm.jsx";

const newItem = garmentType => ({ lineId: createRequestId().replaceAll("-", "").slice(0, 24), price: "", fourFille: false, discount: { type: "amount", value: "" }, fabricSource: "client", fabricType: "", fabricColor: "", fabricId: "", colorId: "", fabricPieceId: "", ...(garmentType === "shirts" ? { shirtType: "" } : garmentType === "trousers" ? { trouserType: "regular", fabricMeters: "" } : { fabricMeters: "", sfifa: { width: "thin", style: "fabric", color1: "", color2: "" } }), selection: null, removeImage: false });
const fieldId = name => `fesla-${name.replaceAll(".", "-")}`;
function Field({ name, label, error, children }) {
  const { t } = useTranslation();
  return <div className="min-w-0"><label htmlFor={fieldId(name)} className="mb-2 block text-sm font-semibold">{label}</label>{children}{error && <p id={`${fieldId(name)}-error`} className="mt-2 text-xs text-rose-600 dark:text-rose-400">{t(`fesla.errors.${error}`)}</p>}</div>;
}
export default function TailoringOrderForm({ order, garmentType: sectionType = "djellaba", token, onClose, onSaved }) {
  const operations = useEmployeeOperations("tailoring");
  const clientOperations = useEmployeeOperations("clients");
  const showProfit = useSelector(state => state.LoginAdmin.role === "admin");
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null), savingRef = useRef(false), submissionRef = useRef(null);
  const garmentType = order ? tailoringGarmentType(order) : sectionType;
  const costText = key => garmentType === "shirts" && key === "settingsTitle" ? t("fesla.adjustments.shirtsSettingsTitle") : t(["fesla." + garmentType + ".costs." + key, "fesla.costs." + key]);
  const withExpenses = tailoringHasExpenses({ garmentType });
  const automaticCosts = tailoringUsesSfifa({ garmentType });
  const salePricingVersion = order ? order.costing?.pricingVersion || 1 : 3;
  const automaticSalePricing = automaticCosts && salePricingVersion >= 2;
  const trousers = garmentType === "trousers";
  const deductFabricStock = (automaticCosts || trousers) && (!order || Boolean(order.fabricStock));
  const [manualExpenses, setManualExpenses] = useState(() => Boolean(order) && trouserOrderCostsTotal(tailoringOrderItems(order), order.trouserCosting) !== order.expenseAmount);
  const [costResult, setCostResult] = useState(null), [costAttempt, setCostAttempt] = useState(0), [settingsEditor, setSettingsEditor] = useState(false);
  const costState = costResult?.token === token && costResult.attempt === costAttempt ? costResult : { loading: true };
  const garmentText = (key, options) => t(garmentType === "djellaba" ? `fesla.${key}` : `fesla.${garmentType}.${key}`, options);
  const savedItems = tailoringOrderItems(order);
  const [data, setData] = useState(() => ({ garmentType, clientId: order?.clientId || "", deliverOnCredit: false, registerClient: false, discount: order?.adjustments?.discount || { type: "amount", value: "" }, ...(withExpenses ? { expenseAmount: String(order?.adjustments?.baseExpenseAmount ?? order?.expenseAmount ?? "") } : {}), clientName: order?.clientName || "", phone: order?.phone || "", orderDate: order?.orderDate || todayTailoringDate(), readyDate: order?.readyDate || "", paidAmount: String(order?.paidAmount ?? 0), items: order ? tailoringOrderItems(order).map(item => ({ ...item, price: String(item.pricing?.basePrice ?? item.price), fourFille: item.pricing?.fourFille || false, discount: item.pricing?.discount || { type: "amount", value: "" }, fabricId: item.fabricId || "", colorId: item.colorId || "", ...(garmentType !== "shirts" ? { fabricMeters: String(item.fabricMeters ?? "") } : {}), ...(!withExpenses ? { sfifa: { ...item.sfifa } } : {}), selection: null, removeImage: false })) : [newItem(garmentType)] }));
  const [inventory, setInventory] = useState({ loading: true, fabrics: [], error: false });
  const [attempt, setAttempt] = useState(0), [fields, setFields] = useState({}), [error, setError] = useState("");
  const [saving, setSaving] = useState(false), [cameras, setCameras] = useState({});
  const cameraBusy = Object.values(cameras).some(Boolean);
  const cameraChanged = useCallback((lineId, busy) => setCameras(current => ({ ...current, [lineId]: busy })), []);

  const costRates = order?.costing?.rates || (costState.value?.configured ? costState.value.rates : null);
  const costSettingsVersion = order?.costing?.settingsVersion ?? costState.value?.version;
  const trouserRates = order ? trouserLaborRates(order.trouserCosting) : costState.value ? trouserLaborRates(costState.value.rates) : null;
  const trouserSettingsVersion = order ? order.trouserCosting?.settingsVersion ?? null : costState.value?.version;
  const quotedItems = data.items.map(item => {
    if (!automaticCosts && !trousers) return item;
    const previous = savedItems.find(saved => saved.lineId === item.lineId);
    const snapshot = trousers ? previous?.fabricCost : previous?.costs;
    const savedPrice = snapshot && previous.fabricSource === "shop" && previous.fabricId === item.fabricId;
    const fabricUnitPrice = item.fabricSource === "client" ? 0 : savedPrice ? snapshot.fabricUnitPrice : inventory.fabrics.find(fabric => fabric._id === item.fabricId)?.salePricePerMeter;
    return { ...item, fabricUnitPrice: fabricUnitPrice ?? "" };
  });
  const garmentCosts = automaticCosts ? quotedItems.map(item => djellabaItemCosts(item, costRates, salePricingVersion)) : [];
  const baseItems = automaticSalePricing ? quotedItems.map((item, index) => ({ ...item, price: djellabaItemSalePrice(garmentCosts[index]) ?? "" })) : quotedItems;
  const fourFilleUnitPrice = trousers ? 0 : order?.adjustments ? order.adjustments.fourFilleUnitPrice : costState.value?.fourFillePrice ?? 0;
  const fourFilleUnitCost = trousers ? 0 : order?.adjustments ? order.adjustments.fourFilleUnitCost ?? 0 : costState.value?.fourFilleCostPrice ?? 0;
  const adjustmentSettingsVersion = order?.adjustments ? order.adjustments.settingsVersion : costState.value?.version ?? null;
  const adjustmentInput = { version: 1, fourFilleUnitPrice, settingsVersion: adjustmentSettingsVersion, discount: data.discount };
  let quote = null;
  try { quote = quoteTailoringAdjustments(baseItems, fourFilleUnitPrice, data.discount); } catch { /* Validation explains invalid values on save. */ }
  const pricedItems = baseItems.map(item => { try { return quoteTailoringAdjustments([item], fourFilleUnitPrice).items[0]; } catch { return { ...item, pricing: undefined }; } });
  const totalPrice = quote?.totalPrice ?? null;
  const suggestedDeposit = data.deliverOnCredit && totalPrice !== null ? Math.ceil(Math.round(totalPrice * 100) / 2) / 100 : tailoringSuggestedDeposit(totalPrice);
  const fabricCosts = trousers ? pricedItems.map(tailoringFabricCost) : [];
  const fabricTotal = trousers ? tailoringFabricCostsTotal(fabricCosts) : null;
  const trouserLaborTotal = trousers && trouserRates ? trouserLaborCostsTotal(pricedItems, trouserRates) : null;
  const suggestedExpenses = trousers && trouserRates ? trouserOrderCostsTotal(pricedItems.map((item, index) => ({ ...item, fabricCost: fabricCosts[index] })), trouserRates) : null;
  const baseExpenseAmount = automaticCosts ? djellabaCostsTotal(garmentCosts) : trousers && !manualExpenses ? suggestedExpenses : data.expenseAmount;
  const expenseAmount = expensesWithFourFille(baseExpenseAmount, baseItems, fourFilleUnitCost);
  const profit = totalPrice !== null && expenseAmount !== null ? tailoringProfitAmount(totalPrice, expenseAmount) : null;
  const remaining = totalPrice === null ? null : tailoringRemainingAmount(totalPrice, data.paidAmount);
  const money = value => value === null ? "—" : new Intl.NumberFormat(i18n.language === "ar" ? "ar-MA" : "fr-MA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const inputClass = "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-primary-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800";
  const props = name => ({ id: fieldId(name), className: inputClass, "aria-invalid": Boolean(fields[name]), "aria-describedby": fields[name] ? `${fieldId(name)}-error` : undefined });
  const patch = value => { setData(current => ({ ...current, ...value })); setFields({}); setError(""); };
  const patchItem = (lineId, value) => { setData(current => ({ ...current, items: current.items.map(item => item.lineId === lineId ? { ...item, ...value } : item) })); setFields({}); setError(""); };
  const removeItem = lineId => { if (!cameraBusy && !savingRef.current) { setData(current => ({ ...current, items: current.items.length > 1 ? current.items.filter(item => item.lineId !== lineId) : current.items })); setFields({}); setError(""); } };
  const reloadFabrics = () => { setInventory(current => ({ ...current, loading: true, error: false })); setAttempt(value => value + 1); };
  useEffect(() => {
    const dialog = dialogRef.current; dialog.showModal(); dialog.querySelector("#fesla-clientName")?.focus();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    loadFabrics(token, controller.signal).then(value => {
      if (!Array.isArray(value.fabrics)) throw new Error("Invalid fabrics response");
      if (!controller.signal.aborted) setInventory({ fabrics: value.fabrics, loading: false, error: false });
    }).catch(() => { if (!controller.signal.aborted) setInventory({ fabrics: [], loading: false, error: true }); });
    return () => controller.abort();
  }, [token, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    loadDjellabaCostSettings(token, controller.signal, garmentType, salePricingVersion).then(value => {
      if (!controller.signal.aborted) setCostResult({ token, attempt: costAttempt, value, loading: false });
    }).catch(() => { if (!controller.signal.aborted) setCostResult({ token, attempt: costAttempt, loading: false, error: true }); });
    return () => controller.abort();
  }, [token, costAttempt, garmentType, salePricingVersion]);
  const debtPayment = useCustomerDebtPayment({ id: data.clientId, currentAmount: Math.max(0, (tailoringMoneyCents(data.paidAmount) || 0) - (tailoringMoneyCents(order?.paidAmount || 0) || 0)) / 100, token });
  const close = () => { if (!savingRef.current) { dialogRef.current.close(); onClose(); } };
  const submit = async event => {
    event.preventDefault();
    if (savingRef.current || cameraBusy) return;
    if (!order?.adjustments && !costState.value) { setError("costSettingsFailed"); return; }
    if (automaticCosts && !order?.costing && !costRates) { setError(costState.error ? "costSettingsFailed" : "costSettingsRequired"); return; }
    if (data.deliverOnCredit && !creditDeliveryDepositValid(totalPrice, data.paidAmount)) { setError("creditDepositRequired"); return; }
    let input;
    const draft = { ...data, adjustments: adjustmentInput, items: baseItems };
    delete draft.discount;
    try { input = validateTailoringOrder(automaticCosts ? { ...draft, deductFabricStock, automaticCosting: true, ...(automaticSalePricing ? { salePricingVersion } : {}), costSettingsVersion, items: baseItems } : trousers ? { ...draft, expenseAmount, deductFabricStock, fabricCosting: true, ...(!order || order.fabricSalesVersion === 1 ? { recordFabricSales: true } : {}), laborCosting: true, costSettingsVersion: trouserSettingsVersion, items: baseItems } : draft); }
    catch (failure) { setFields(failure.fields || {}); setError("invalidOrder"); const first = Object.keys(failure.fields || {})[0] || "clientName"; const target = first === "adjustments.discount" ? "fesla-order-discount-value" : fieldId(first) + (first.endsWith(".discount") ? "-value" : ""); dialogRef.current.querySelector(`#${target}`)?.focus(); return; }
    const files = data.items.map(item => item.selection?.file);
    if (files.reduce((sum, file) => sum + (file?.size || 0), 0) > 25 * 1024 * 1024) { setError("imagesTotalTooLarge"); return; }
    const fingerprint = JSON.stringify(input);
    if (!order && (submissionRef.current?.fingerprint !== fingerprint || files.some((file, index) => file !== submissionRef.current?.files[index]))) submissionRef.current = { fingerprint, files, requestId: createRequestId() };
    savingRef.current = true; setSaving(true); setError(""); setFields({});
    try {
      const saved = await debtPayment.run(() => saveTailoringOrder(input, data.items, false, token, order, submissionRef.current?.requestId));
      if (dialogRef.current?.open) { dialogRef.current.close(); onSaved(saved); }
    } catch (failure) {
      if (dialogRef.current?.open) {
        const code = failure.response?.data?.message || failure.message;
        setError(["customerDebtOptionsLoading", "customerDebtOptionsFailed", "customerDebtInvalidAmount", "sfifaWorkerUnavailable", "insufficientWorkerSfifa", "clientRegistrationAmbiguous", "invalidClientRegistration", "clientRegistrationNewOrderOnly", "creditDepositRequired", "chooseCreditClient", "creditCustomerAmbiguous", "creditAccountUnavailable", "creditOrderLocked", "sfifaStockUnavailable", "insufficientSfifaStock", "sfifaStockReturnLimit", "fabricStockRequired", "fabricStockUnavailable", "insufficientFabricStock", "fabricStockReturnLimit", "invalidOrder", "invalidRequest", "requestConflict", "fabricNotFound", "notFound", "forbidden", "conflict", "imageTooLarge", "imagesTotalTooLarge", "imageTypeInvalid", "imageUploadInvalid", "itemsRequired", "costSettingsRequired", "costSettingsChanged", "fabricPriceMissing", "fabricPriceChanged"].includes(code) ? code : "saveFailed");
        setFields(failure.response?.data?.fields || {});
      }
    } finally { savingRef.current = false; if (dialogRef.current?.open) setSaving(false); }
  };
  return <CustomerDebtPaymentScope value={debtPayment}><dialog ref={dialogRef} dir={i18n.dir()} aria-labelledby="fesla-form-title" onCancel={event => { event.preventDefault(); close(); }} className="fixed top-4 right-4 bottom-auto left-auto m-auto max-h-[90dvh] w-[calc(100dvw-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:inset-0">
    <header className="mb-5 flex items-center justify-between gap-3"><h2 id="fesla-form-title" className="text-xl font-bold">{garmentText(order ? "edit" : "add")}</h2><button type="button" disabled={saving} onClick={close} aria-label={t("dialog.close")} className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><IoCloseOutline size={24} /></button></header>
    <form noValidate onSubmit={submit} className="space-y-5">
      <TailoringClientPicker token={token} value={data.clientId} disabled={saving} error={fields.clientId} onChange={client => patch(client ? { clientId: client._id, clientName: client.name, phone: client.phone, registerClient: false } : { clientId: "", deliverOnCredit: false, registerClient: false })} />
      {!order && !data.clientId && clientOperations.add && <div className="tailoring-client-registration"><label><input type="checkbox" data-register-tailoring-client checked={data.registerClient} disabled={saving} onChange={event => patch({ registerClient: event.target.checked, ...(!event.target.checked ? { deliverOnCredit: false } : {}) })} /><span>{t('clientTailoring.register')}</span></label><p>{t('clientTailoring.registerHint')}</p>{fields.registerClient && <p role="alert">{t('fesla.errors.' + fields.registerClient)}</p>}</div>}
      <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Field name="clientName" label={t("fesla.clientName")} error={fields.clientName}><input {...props("clientName")} value={data.clientName} readOnly={Boolean(data.clientId)} onChange={event => patch({ clientName: event.target.value })} maxLength={160} autoComplete="name" required /></Field>
        <Field name="phone" label={t("fesla.phone")} error={fields.phone}><input {...props("phone")} type="tel" dir="ltr" value={data.phone} readOnly={Boolean(data.clientId)} onChange={event => patch({ phone: event.target.value })} maxLength={40} autoComplete="tel" required /></Field>
        <Field name="orderDate" label={t("fesla.orderDate")} error={fields.orderDate}><input {...props("orderDate")} type="date" dir="ltr" value={data.orderDate} onChange={event => patch({ orderDate: event.target.value })} required /></Field>
        <Field name="readyDate" label={t("fesla.readyDate")} error={fields.readyDate}><input {...props("readyDate")} type="date" dir="ltr" min={data.orderDate} value={data.readyDate} onChange={event => patch({ readyDate: event.target.value })} required /></Field>
      </fieldset>
      <section className="fesla-costs-notice"><p>{automaticSalePricing ? t("fesla.salePricing." + (order ? "savedHint" : "automaticHint")) : garmentType === "shirts" ? t("fesla.adjustments.fourFilleSettingsHint") : costText(order && trousers || order?.costing ? "savedPricesHint" : "automaticHint")}</p>{!(order && trousers) && !order?.costing && (costState.loading ? <p role="status">{t("common.loading")}</p> : costState.error ? <p role="alert">{t("fesla.errors.costSettingsFailed")}</p> : !costRates && automaticCosts && <p role="alert">{t("fesla.errors.costSettingsRequired")}</p>)}<div>{costState.value?.canEdit && <button type="button" data-edit-cost-settings disabled={saving} onClick={() => setSettingsEditor(true)}>{costText("settingsTitle")}</button>}{!(order && trousers) && !order?.costing && <button type="button" disabled={saving} onClick={() => { setCostAttempt(value => value + 1); reloadFabrics(); }}>{costText("reloadPrices")}</button>}</div></section>
      <div className="fesla-items-heading"><div><h3>{garmentText("orderGarments")}</h3><p>{garmentText("garmentsHint")}</p></div><span>{garmentText("garmentsCount", { count: data.items.length })}</span></div>
      <div className="space-y-5">{pricedItems.map((item, index) => <TailoringOrderItemForm basePrice={baseItems[index].price} canDiscount={operations.discount} fourFilleUnitPrice={fourFilleUnitPrice} fourFilleUnitCost={fourFilleUnitCost} showProfit={showProfit} deductFabricStock={deductFabricStock} pricingVersion={salePricingVersion} automaticSalePricing={automaticSalePricing} costPreview={trousers ? fabricCosts[index] : garmentCosts[index]} garmentType={garmentType} key={item.lineId} item={item} index={index} savedItem={savedItems.find(saved => saved.lineId === item.lineId)} order={order} token={token} inventory={inventory} reloadFabrics={reloadFabrics} errors={fields} onChange={patchItem} onRemove={removeItem} onCameraBusy={cameraChanged} disabled={saving} canRemove={data.items.length > 1 && !cameraBusy} />)}</div>
      <button type="button" data-add-tailoring-item className="fesla-add-item" disabled={saving || cameraBusy || data.items.length >= MAX_TAILORING_ITEMS} onClick={() => patch({ items: [...data.items, newItem(garmentType)] })}><IoAddOutline size={21} aria-hidden="true" />{garmentText("addGarment")}</button>
      <fieldset disabled={saving} className="grid min-w-0 gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-700">
        <legend className="px-2 text-sm font-bold">{t("fesla.payment")}</legend>
        <div className="sm:col-span-2"><TailoringDiscountField id="fesla-order-discount" label={t("fesla.adjustments.orderDiscount")} value={data.discount} disabled={saving || !operations.discount} error={fields["adjustments.discount"]} onChange={discount => patch({ discount })} /><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("fesla.adjustments.orderDiscountHint")}</p>{quote && <TailoringPricingSummary pricing={quote.adjustments} />}{fields.adjustments && <p role="alert" className="fesla-action-error">{t("fesla.errors." + fields.adjustments)}</p>}</div>
        <div className="fesla-form-total"><label htmlFor="fesla-totalPrice">{t("fesla.totalPrice")}</label><output id="fesla-totalPrice" aria-live="polite"><bdi>{money(totalPrice)} {t("fesla.currency")}</bdi></output>{fields.totalPrice && <p role="alert">{t(`fesla.errors.${fields.totalPrice}`)}</p>}</div>
        <Field name="paidAmount" label={`${t("fesla.paidAmount")} (${t("fesla.currency")})`} error={fields.paidAmount}><input {...props("paidAmount")} disabled={!operations.payment} type="text" inputMode="decimal" dir="ltr" value={data.paidAmount} onChange={event => patch({ paidAmount: event.target.value })} maxLength={12} required /><div className="fesla-deposit-hint"><span>{t(data.deliverOnCredit ? "tailoringCredit.depositTitle" : "fesla.adjustments.depositTitle")}</span><strong><bdi data-suggested-deposit={suggestedDeposit ?? ""}>{money(suggestedDeposit)} {t("fesla.currency")}</bdi></strong><small>{t("fesla.adjustments.depositOptional")}</small>{operations.payment && <button type="button" data-use-suggested-deposit disabled={suggestedDeposit === null} onClick={() => patch({ paidAmount: String(suggestedDeposit) })}>{t("fesla.adjustments.useDeposit")}</button>}</div></Field>
        {withExpenses && <Field name="expenseAmount" label={t("fesla.expenseAmount") + " (" + t("fesla.currency") + ")"} error={fields.expenseAmount}><input {...props("expenseAmount")} type="text" inputMode="decimal" dir="ltr" value={baseExpenseAmount ?? ""} onChange={event => { setManualExpenses(true); patch({ expenseAmount: event.target.value }); }} placeholder="0.00" maxLength={12} required /><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t(trousers ? "fesla.trousers.editableExpenseHint" : "fesla.adjustments.otherExpensesHint")}</p>{trousers && <div className="mt-2 space-y-2 text-xs text-slate-600 dark:text-slate-300"><p>{t("fesla.trousers.suggestedFabricCost")}: <bdi data-fabric-expenses={fabricTotal ?? ""}>{money(fabricTotal)} {t("fesla.currency")}</bdi></p><p>{t("fesla.trousers.suggestedLaborCost")}: <bdi data-labor-expenses={trouserLaborTotal ?? ""}>{money(trouserLaborTotal)} {t("fesla.currency")}</bdi></p><p>{t("fesla.trousers.suggestedExpenses")}: <bdi data-suggested-expenses={suggestedExpenses ?? ""}>{money(suggestedExpenses)} {t("fesla.currency")}</bdi></p>{manualExpenses && <button type="button" data-use-fabric-cost disabled={suggestedExpenses === null} className="rounded-lg border border-blue-200 px-3 py-2 font-bold text-blue-700 disabled:opacity-50 dark:border-blue-800 dark:text-blue-300" onClick={() => { setManualExpenses(false); setFields({}); setError(""); }}>{t("fesla.trousers.useSuggestedExpenses")}</button>}</div>}</Field>}
        {automaticCosts && <div className="fesla-form-total"><label htmlFor="fesla-expenseAmount">{t("fesla.expenseAmount")}</label><output id="fesla-expenseAmount" aria-live="polite" data-order-expenses={expenseAmount ?? ""}><bdi>{money(expenseAmount)} {t("fesla.currency")}</bdi></output><p>{automaticSalePricing ? t("fesla.salePricing." + (salePricingVersion === 3 ? "expenseHint" : "legacyExpenseHint")) : costText("expenseHint")}</p></div>}
        {showProfit && (automaticCosts || withExpenses) && <div className={"fesla-form-profit" + (profit < 0 ? " is-loss" : "")}><label htmlFor="fesla-profitAmount">{t("fesla.profitAmount")}</label><output id="fesla-profitAmount" aria-live="polite" data-order-profit={profit ?? ""}><bdi>{money(profit)} {t("fesla.currency")}</bdi></output><p>{t("fesla.profitHint")}</p></div>}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 p-3 text-sm font-bold text-blue-800 sm:col-span-2 dark:bg-blue-950/40 dark:text-blue-200"><label htmlFor="fesla-remainingAmount">{t("fesla.remainingAmount")}</label><output id="fesla-remainingAmount" aria-live="polite"><bdi>{money(remaining)} {t("fesla.currency")}</bdi></output></div>
      </fieldset>
      {!order && operations.creditDelivery && operations.deliver && <TailoringCreditChoice checked={data.deliverOnCredit} onChange={deliverOnCredit => patch({ deliverOnCredit })} disabled={saving} clientId={data.clientId || data.registerClient} total={totalPrice} onUseMinimum={operations.payment ? paidAmount => patch({ paidAmount: String(paidAmount) }) : undefined} />}
      {error && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">{t(`fesla.errors.${error}`)}{["fabricNotFound", "fabricPriceMissing", "fabricPriceChanged", "fabricStockUnavailable", "insufficientFabricStock"].includes(error) && <button type="button" disabled={saving} onClick={reloadFabrics} className="ms-2 font-bold underline">{t("fabrics.reloadStock")}</button>}</div>}
      <footer className="flex flex-wrap justify-end gap-3"><button type="button" disabled={saving} onClick={close} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold dark:border-slate-700">{t("common.cancel")}</button><button type="submit" disabled={saving || cameraBusy || trousers && !order && (costState.loading || costState.error)} className="rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-50">{t(saving ? "common.loading" : "fesla.save")}</button></footer>
    </form>
  </dialog>{settingsEditor && <DjellabaSettingsDialog garmentType={garmentType} token={token} onClose={() => setSettingsEditor(false)} onSaved={() => { setSettingsEditor(false); setCostAttempt(value => value + 1); setFields({}); setError(""); }} />}</CustomerDebtPaymentScope>;
}
