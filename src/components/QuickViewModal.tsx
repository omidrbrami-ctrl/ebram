import { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { ProductVisual } from './ProductVisual';

export function QuickViewModal() {
  const { locale, money, t } = useI18n();
  const {
    quickViewProductId,
    setQuickViewProductId,
    products,
    inventoryBySku,
    addToCart,
    navigate,
  } = useStore();
  const [variantIdx, setVariantIdx] = useState(0);

  if (!quickViewProductId) return null;
  const product = products.find((p) => p.id === quickViewProductId);
  if (!product) return null;

  const variant = product.variants[variantIdx] ?? product.variants[0];
  const stock = inventoryBySku[variant.sku]?.availableStock ?? variant.defaultStock;
  const title = locale === 'fa' ? product.titleFa : product.titleEn;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#141517]/50"
        onClick={() => setQuickViewProductId(null)}
      />
      <div className="relative z-10 w-full max-w-3xl bg-white border border-[#E2E3E0] grid grid-cols-1 md:grid-cols-2 overflow-hidden">
        <button
          type="button"
          onClick={() => setQuickViewProductId(null)}
          aria-label={t('Close', 'بستن')}
          className="absolute top-3 end-3 z-20 w-9 h-9 bg-white/95 border border-[#E2E3E0] flex items-center justify-center text-[#141517]"
        >
          <X className="w-4 h-4" />
        </button>

        <ProductVisual
          imageUrl={variant.imageUrl ?? product.imageUrl}
          plateKey={product.plateKey}
          alt={title}
          accentHex={variant.colorHex}
          aspectClass="aspect-[4/3] md:aspect-auto md:h-full"
        />

        <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs text-[#585B60]">
              {product.brand} · <span className="font-mono-num">{variant.sku}</span>
            </p>
            <h2 className="font-display text-3xl text-[#141517] leading-tight">{title}</h2>
            <p className="font-mono-num text-lg text-[#141517]">{money(variant.priceCents)}</p>
            <p className="text-sm text-[#585B60] leading-relaxed">
              {locale === 'fa' ? product.summaryFa : product.summaryEn}
            </p>

            <div className="pt-2 space-y-2">
              <p className="text-xs text-[#585B60]">
                {t('Edition', 'نسخه')}:{' '}
                <span className="text-[#141517] font-medium">
                  {locale === 'fa' ? variant.labelFa : variant.labelEn}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantIdx(idx)}
                    className={`px-3 py-1.5 text-xs border transition-colors ${
                      idx === variantIdx
                        ? 'border-[#141517] bg-[#141517] text-white'
                        : 'border-[#E2E3E0] text-[#141517] hover:border-[#141517]'
                    }`}
                  >
                    {locale === 'fa' ? v.labelFa : v.labelEn}
                  </button>
                ))}
              </div>
              <p className={`text-xs ${stock > 0 ? 'text-[#135D3B]' : 'text-[#B42318]'}`}>
                {stock > 0
                  ? t(`In stock (${stock} available)`, `موجود (${stock} عدد)`)
                  : t('Out of stock', 'ناموجود')}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={stock <= 0}
              onClick={() => {
                addToCart({
                  productId: product.id,
                  variantId: variant.id,
                  sku: variant.sku,
                  quantity: 1,
                });
                setQuickViewProductId(null);
              }}
              className="w-full py-3 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors"
            >
              {t('Add to bag', 'افزودن به سبد خرید')}
            </button>
            <button
              type="button"
              onClick={() => {
                setQuickViewProductId(null);
                navigate(`/product/${product.slug}`);
              }}
              className="w-full py-2.5 text-xs font-medium border border-[#E2E3E0] text-[#141517] hover:border-[#141517] transition-colors"
            >
              {t('View full specifications', 'مشاهده مشخصات کامل')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
