import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import toast from 'react-hot-toast';
import { IoCloseOutline, IoCheckmarkCircleOutline } from 'react-icons/io5';
import { API_BASE_URL } from '../../config/api.js';
import { GetAllProduct } from '../../slices/SliceProduct.jsx';
import { validateReadyImport } from '../../../shared/shopReadyProducts.js';
import { ReadyPieceDescription } from './ShopReadyDetails.jsx';
import './shopReadyProducts.css';

const headers = () => ({ Authorization: 'Bearer ' + localStorage.getItem('token') });
export default function ShopReadyImportDialog({ onClose }) {
  const { t, i18n } = useTranslation(), dispatch = useDispatch(), dialog = useRef(null), guard = useRef(false);
  const categories = useSelector(state => state.category.Category) || [];
  const userId = useSelector(state => state.LoginAdmin.id || state.LoginAdmin.user?._id || state.LoginAdmin.role);
  const storageKey = 'ready-products-pending:' + userId;
  const [pending, setPending] = useState(() => { try { return JSON.parse(sessionStorage.getItem(storageKey)) || null; } catch { return null; } });
  const [pieces, setPieces] = useState([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [categoryId, setCategoryId] = useState(pending?.categoryId || ''), [selected, setSelected] = useState(() => Object.fromEntries((pending?.items || []).map(item => [item.sourceKey, item])));
  const [type, setType] = useState('all'), [search, setSearch] = useState('');
  const locked = busy || Boolean(pending);
  const close = () => { if (!guard.current) onClose(); };
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(API_BASE_URL + '/Product/ready-shop', { headers: headers(), signal: controller.signal }).then(response => setPieces(response.data.pieces)).catch(failure => { if (!controller.signal.aborted) setError(failure.response?.data?.message || 'readyLoadFailed'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  function toggle(piece) {
    if (locked) return;
    if (!selected[piece.sourceKey] && Object.keys(selected).length >= 50) { setError('limit'); return; }
    if (piece.reservation && categoryId && categoryId !== piece.reservation.categoryId && Object.keys(selected).length) { setError('readyCategoryMissing'); return; }
    if (piece.reservation) setCategoryId(piece.reservation.categoryId);
    setSelected(previous => { const next = { ...previous }; if (next[piece.sourceKey]) delete next[piece.sourceKey]; else next[piece.sourceKey] = { sourceKey: piece.sourceKey, cost: '', salePrice: '', wholesalePrice: '', ...piece.reservation }; return next; });
    setError('');
  }
  function change(sourceKey, key, value) { setSelected(previous => ({ ...previous, [sourceKey]: { ...previous[sourceKey], [key]: value } })); }
  async function submit(event) {
    event.preventDefault(); if (guard.current) return;
    let input;
    try { input = pending || validateReadyImport({ categoryId, items: Object.values(selected) }); } catch { setError('readyInvalidInput'); return; }
    guard.current = true; setBusy(true); setError(''); setPending(input); sessionStorage.setItem(storageKey, JSON.stringify(input));
    try {
      await axios.post(API_BASE_URL + '/Product/ready-shop', input, { headers: headers() });
      sessionStorage.removeItem(storageKey); dispatch(GetAllProduct()); toast.success(t('shopReady.saved')); onClose();
    } catch (failure) {
      // Keep the same selection after an ambiguous failure; the server journals
      // each source piece so retries cannot duplicate its stock.
      if ([400,401,403,404,409].includes(failure.response?.status)) { setPending(null); sessionStorage.removeItem(storageKey); }
      setError(failure.response?.data?.message || 'readySaveFailed');
    } finally { guard.current = false; setBusy(false); }
  }
  const visible = pieces.filter(piece => (type === 'all' || piece.garmentType === type) && [piece.productName, piece.fabricType, piece.fabricColor, piece.fabricReference, piece.size, piece.modelNumber, piece.barcode].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
  const selectedPieces = Object.keys(selected).map(key => pieces.find(piece => piece.sourceKey === key) || { sourceKey: key, garmentType: 'djellaba', barcode: key });
  return <dialog ref={dialog} className="ready-products-dialog" dir={i18n.dir()} aria-labelledby="ready-products-title" onCancel={event => { event.preventDefault(); close(); }}>
    <header><div><h2 id="ready-products-title">{t('shopReady.title')}</h2><p>{t('shopReady.hint')}</p></div><button type="button" onClick={close} disabled={busy} aria-label={t('dialog.close')}><IoCloseOutline size={25} /></button></header>
    <div className="ready-dialog-body"><form id="ready-products-form" onSubmit={submit}>
      <div className="ready-import-filters"><label>{t('shopReady.category')}<select required value={categoryId} disabled={locked || selectedPieces.some(piece => piece.reservation)} onChange={event => setCategoryId(event.target.value)}><option value="">{t('shopReady.chooseCategory')}</option>{categories.map(category => <option value={category._id} key={category._id}>{category.name}</option>)}</select></label>
        <label>{t('shopReady.shop')}<select value={type} onChange={event => setType(event.target.value)}>{['all','djellaba','trousers'].map(value => <option value={value} key={value}>{t('shopReady.' + value)}</option>)}</select></label>
        <label className="ready-search">{t('shopReady.search')}<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      {!categories.length && <p className="ready-notice">{t('shopReady.noCategory')}</p>}
      <div className="ready-piece-picker" aria-busy={loading}>{loading ? <p role="status">{t('shopReady.loading')}</p> : !visible.length ? <p className="ready-empty">{t('shopReady.empty')}</p> : visible.map(piece => <label className={'ready-piece-choice' + (selected[piece.sourceKey] ? ' is-selected' : '')} key={piece.sourceKey}><input type="checkbox" disabled={locked} checked={Boolean(selected[piece.sourceKey])} onChange={() => toggle(piece)} data-ready-piece={piece.sourceKey} /><ReadyPieceDescription piece={piece} />{selected[piece.sourceKey] && <IoCheckmarkCircleOutline className="ready-check" size={23} />}</label>)}</div>
      <h3 className="ready-selected-title">{t('shopReady.selected', { count: selectedPieces.length })}</h3><p className="ready-cost-hint">{t('shopReady.costHint')}</p>
      <div className="ready-selected-list">{selectedPieces.map(piece => { const values = selected[piece.sourceKey], profit = values.cost !== '' && values.salePrice !== '' ? Math.round((Number(values.salePrice) - Number(values.cost)) * 100) / 100 : null; return <section key={piece.sourceKey} className="ready-price-card"><ReadyPieceDescription piece={piece} />{piece.reservation && <p className="ready-notice">{t('shopReady.reserved')}</p>}<fieldset disabled={locked || Boolean(piece.reservation)}>{['cost','salePrice','wholesalePrice'].map(key => <label key={key}>{t('shopReady.' + ({ salePrice: 'sale', wholesalePrice: 'wholesale' }[key] || key))}<input data-ready-price={key} data-source-key={piece.sourceKey} type="number" min="0" max="1000000000" step="0.01" inputMode="decimal" required={key !== 'wholesalePrice'} value={values[key] ?? ''} onChange={event => change(piece.sourceKey, key, event.target.value)} /></label>)}</fieldset>{profit !== null && Number.isFinite(profit) && <p className={'ready-profit' + (profit < 0 ? ' is-loss' : '')}>{t('shopReady.profit')}: <bdi>{profit.toLocaleString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA')} DH</bdi></p>}</section>; })}</div>
      {pending && !busy && <p className="ready-notice" role="status">{t('shopReady.pending')}</p>}{error && <p className="ready-error" role="alert">{t('shopReady.errors.' + error, { defaultValue: t('shopReady.' + error, { defaultValue: t('shopReady.errors.readySaveFailed') }) })}</p>}
    </form></div><footer><span>{t('shopReady.selected', { count: selectedPieces.length })}</span><button type="button" onClick={close} disabled={busy}>{t('dialog.close')}</button><button type="submit" form="ready-products-form" data-save-ready-products disabled={busy || loading || !selectedPieces.length || !categories.length}>{t(busy ? 'shopReady.saving' : pending ? 'shopReady.retry' : 'shopReady.save')}</button></footer>
  </dialog>;
}
