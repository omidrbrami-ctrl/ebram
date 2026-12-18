import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { EASE_OUT_EXPO, useBodyScrollLock, useEscapeKey } from './MotionPrimitives';
import { ProductVisual } from './ProductVisual';

export function QuickViewModal() {
  const { locale, money, num, t } = useI18n();
  const {
    quickViewProductId,
    setQuickViewProductId,
    products,
    inventoryBySku,
    addToCart,
    navigate,
  } = useStore();
  const [variantIdx, setVariantIdx] = useState(0);

  // Reset selected variant whenever a different product is opened
  useEffect(() => {
    setVariantIdx(0);
  }, [quickViewProductId]);

  useEscapeKey(Boolean(quickViewProductId), () => setQuickViewProductId(null));
  useBodyScrollLock(Boolean(quickViewProductId));

  const product = quickViewProductId
    ? products.find((p) => p.id === quickViewProductId) ?? null
    : null;
  const variant = product ? product.variants[variantIdx] ?? product.variants[0] : null;
  const stock = variant ? (inventoryBySku[variant.sku]?.availableStock ?? variant.defaultStock) : 0;
  const title = product ? (locale === 'fa' ? product.titleFa : product.titleEn) : '';

  return (
    <AnimatePresence>
      {product && variant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-[#0A0B0D]/60 backdrop-blur-[3px]"
            onClick={() => setQuickViewProductId(null)}
          />
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
            className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white border border-[#111214]/20 shadow-2xl grid grid-cols-1 md:grid-cols-2"
          >
            <button
              type="button"
              onClick={() => setQuickViewProductId(null)}
              aria-label={t('Close', 'بستن')}
              className="absolute top-3 end-3 z-20 w-9 h-9 bg-white/95 border border-[#E3E3DF] hover:border-[#111214] flex items-center justify-center text-[#111214] transition-colors"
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
                <p className="text-xs text-[#55585E]">
                  {product.brand} · <span className="font-mono-num">{variant.sku}</span>
                </p>
                <h2 className="font-display text-3xl font-bold text-[#111214] leading-tight">{title}</h2>
                <p className="font-mono-num text-lg font-medium text-[#111214]">{money(variant.priceCents)}</p>
                <p className="text-sm text-[#55585E] leading-relaxed">
                  {locale === 'fa' ? product.summaryFa : product.summaryEn}
                </p>

                <div className="pt-2 space-y-2">
                  <p className="text-xs text-[#55585E]">
                    {t('Size / Color', 'سایز / رنگ')}:{' '}
                    <span className="text-[#111214] font-medium">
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
                            ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                            : 'border-[#E3E3DF] text-[#111214] hover:border-[#111214]'
                        }`}
                      >
                        {product.category === 'accessories'
                          ? locale === 'fa'
                            ? v.labelFa
                            : v.labelEn
                          : v.size}
                      </button>
                    ))}
                  </div>
                  <p className={`text-xs ${stock > 0 ? 'text-[#135D3B]' : 'text-[#B42318]'}`}>
                    {stock > 0
                      ? t(`In stock (${num(stock)} available)`, `موجود (${num(stock)} عدد)`)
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
                  className="btn-sheen w-full py-3 text-xs font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:bg-[#C9CBC6] transition-colors"
                >
                  {t('Add to bag', 'افزودن به سبد خرید')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickViewProductId(null);
                    navigate(`/product/${product.slug}`);
                  }}
                  className="w-full py-2.5 text-xs font-medium border border-[#E3E3DF] text-[#111214] hover:border-[#111214] transition-colors"
                >
                  {t('View full specifications', 'مشاهده مشخصات کامل')}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
