import { useTranslation } from 'react-i18next';
import './shopReadyProducts.css';

export function ReadyPieceDescription({ piece }) {
  const { t } = useTranslation();
  return <div className="ready-piece-description"><strong>{t('shopReady.' + piece.garmentType)}{piece.productName ? ' · ' + piece.productName : ''}</strong>
    <span>{[piece.fabricType, piece.fabricReference, piece.fabricColor, piece.colorNumber].filter(Boolean).join(' · ')}</span>
    <span>{[piece.trouserType && t('shopReady.' + (piece.trouserType === 'qandrissi' ? 'kandrissi' : 'regular')), piece.size && `${t('shopReady.size')}: ${piece.size}`, piece.length && `${t('shopReady.length')}: ${piece.length}`, piece.modelNumber && `${t('shopReady.model')}: ${piece.modelNumber}`].filter(Boolean).join(' · ')}</span>
    <bdi dir="ltr">{piece.barcode}</bdi></div>;
}
export default function ShopReadyDetails({ product }) {
  const { t, i18n } = useTranslation(), piece = product.shopReady;
  if (!piece) return null;
  const entries = [['fabric', [piece.fabricType, piece.fabricReference].filter(Boolean).join(' · ')], ['color', [piece.fabricColor, piece.colorNumber].filter(Boolean).join(' · ')], ['size', piece.size], ['model', piece.modelNumber], ['length', piece.length], ['meters', piece.meters], ['sfifa', [piece.sfifaWidth && t('sfifaStock.widths.' + piece.sfifaWidth, { defaultValue: piece.sfifaWidth }), piece.sfifaCode, piece.sfifaStyle && t('sfifaStock.meterTypes.' + piece.sfifaStyle)].filter(Boolean).join(' · ')], ['addedBy', piece.addedByName], ['addedAt', piece.addedAt && new Date(piece.addedAt).toLocaleDateString(i18n.language === 'ar' ? 'ar-MA' : 'fr-MA')]];
  return <section className="ready-source-details"><h3>{t('shopReady.source')} · {t('shopReady.' + piece.garmentType)}</h3><dl>{entries.filter(([,value]) => value !== '' && value != null).map(([label,value]) => <div key={label}><dt>{t('shopReady.' + label)}</dt><dd dir="auto">{value}</dd></div>)}</dl></section>;
}
