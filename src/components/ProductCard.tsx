import { useState } from 'react';
import { ArrowLeftRight, Eye, Heart, Plus } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { getProductTotalStock } from '../shared/commerce';
import type { Product } from '../types/commerce';
import { ProductVisual } from './ProductVisual';

interface ProductCardProps {
  product: Product;
  layout?: 'grid' | 'list';
}

export function ProductCard({ product, layout = 'grid' }: ProductCardProps) {
  const { locale, money, t } = useI18n();
  const {
    inventoryBySku,
    navigate,
    addToCart,
    wishlist,
    toggleWishlist,
    compareIds,
    toggleCompare,
    setQuickViewProductId,
  } = useStore();

  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const variant = product.variants[selectedVariantIdx] ?? product.variants[0];
  const totalStock = getProductTotalStock(product, inventoryBySku);
  const variantStock = inventoryBySku[variant.sku]?.availableStock ?? variant.defaultStock;
  const isWished = wishlist.includes(product.id);
  const isCompared = compareIds.includes(product.id);

  const uniqueColors = new Set(product.variants.map((v) => v.colorHex.toLowerCase()));
  const isSizeRun = product.variants.length > 1 && uniqueColors.size === 1;
  const shortSize = (raw: string) => raw.replace(/^EU\s+/i, '');

  const title = locale === 'fa' ? product.titleFa : product.titleEn;
  const summary = locale === 'fa' ? product.summaryFa : product.summaryEn;
  const tagText =
    totalStock <= 0
      ? t('Sold out', 'ناموجود')
      : totalStock <= 4
      ? t('Limited', 'محدود')
      : product.isNew
      ? t('New', 'جدید')
      : null;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (variantStock <= 0) return;
    addToCart({
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      quantity: 1,
    });
  };

  if (layout === 'list') {
    return (
      <article className="group grid grid-cols-1 sm:grid-cols-[260px_1fr] gap-6 py-6 border-b border-[#E3E3DF] items-center">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="block w-full text-start overflow-hidden"
        >
          <ProductVisual
            imageUrl={variant.imageUrl ?? product.imageUrl}
            plateKey={product.plateKey}
            alt={title}
            accentHex={variant.colorHex}
            className="group-hover:[&_img]:scale-[1.03]"
          />
        </button>
        <div className="flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#55585E]">
              <span>{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{variant.sku}</span>
              {tagText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#C8102E] font-medium">{tagText}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate(`/product/${product.slug}`)}
              className="text-start text-lg font-medium text-[#111214] hover:text-[#C8102E] transition-colors"
            >
              {title}
            </button>
            <p className="text-sm text-[#55585E] max-w-2xl leading-relaxed">{summary}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-baseline gap-2 font-mono-num">
                <span className="text-base font-medium text-[#111214]">{money(variant.priceCents)}</span>
                {product.compareAtPriceCents && product.compareAtPriceCents > variant.priceCents && (
                  <span className="text-xs text-[#787C82] line-through">
                    {money(product.compareAtPriceCents)}
                  </span>
                )}
              </div>
              {isSizeRun ? (
                <div className="flex items-center gap-1 font-mono-num text-[11px]">
                  {product.variants.map((v, idx) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`px-1.5 py-0.5 border transition-colors ${
                        idx === selectedVariantIdx
                          ? 'border-[#111214] bg-[#111214] text-white'
                          : 'border-[#E3E3DF] text-[#55585E] hover:border-[#111214]'
                      }`}
                    >
                      {shortSize(v.size)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  {product.variants.map((v, idx) => (
                    <button
                      key={v.id}
                      type="button"
                      aria-label={locale === 'fa' ? v.labelFa : v.labelEn}
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`w-4 h-4 rounded-full border transition-transform ${
                        idx === selectedVariantIdx ? 'border-[#111214] scale-110' : 'border-[#C9CBC6]'
                      }`}
                      style={{ backgroundColor: v.colorHex }}
                    />
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuickViewProductId(product.id)}
                className="px-3 py-2 text-xs font-medium text-[#111214] border border-[#E3E3DF] hover:border-[#111214] transition-colors whitespace-nowrap"
              >
                {t('Quick view', 'نمای سریع')}
              </button>
              <button
                type="button"
                disabled={variantStock <= 0}
                onClick={handleQuickAdd}
                className="px-4 py-2 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors whitespace-nowrap"
              >
                {variantStock <= 0 ? t('Out of stock', 'ناموجود') : t('Add to bag', 'افزودن به سبد')}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col transition-transform duration-200 hover:-translate-y-0.5">
      <div className="relative overflow-hidden bg-[#EFEFEE]">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="block w-full text-start"
          aria-label={title}
        >
          <ProductVisual
            imageUrl={variant.imageUrl ?? product.imageUrl}
            plateKey={product.plateKey}
            alt={title}
            accentHex={variant.colorHex}
            className="group-hover:[&_img]:scale-[1.03]"
          />
        </button>

        {/* Subtle functional actions on hover / focus-within */}
        <div className="absolute top-3 end-3 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={t('Save item', 'ذخیره')}
            aria-pressed={isWished}
            className={`w-9 h-9 flex items-center justify-center bg-white/95 border border-[#E3E3DF] transition-colors ${
              isWished ? 'text-[#C8102E]' : 'text-[#111214] hover:text-[#C8102E]'
            }`}
          >
            <Heart className="w-4 h-4" fill={isWished ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            aria-label={t('Compare item', 'مقایسه')}
            aria-pressed={isCompared}
            className={`w-9 h-9 flex items-center justify-center bg-white/95 border border-[#E3E3DF] transition-colors ${
              isCompared ? 'text-[#C8102E] border-[#C8102E]' : 'text-[#111214] hover:text-[#C8102E]'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setQuickViewProductId(product.id)}
            aria-label={t('Quick view', 'نمای سریع')}
            className="w-9 h-9 flex items-center justify-center bg-white/95 border border-[#E3E3DF] text-[#111214] hover:text-[#C8102E] transition-colors"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom quick-add bar */}
        <button
          type="button"
          disabled={variantStock <= 0}
          onClick={handleQuickAdd}
          className="absolute inset-x-3 bottom-3 py-2.5 px-4 bg-[#111214]/95 hover:bg-[#C8102E] text-white text-xs font-medium flex items-center justify-center gap-1.5 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 disabled:bg-[#787C82] transition-all duration-200 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {variantStock <= 0
            ? t('Sold out', 'ناموجود')
            : isSizeRun
            ? t(`Quick add · ${shortSize(variant.size)}`, `افزودن سریع · ${shortSize(variant.size)}`)
            : t('Quick add', 'افزودن سریع')}
        </button>
      </div>

      {/* Uniform editorial metadata (no pills, no badge sandwich) */}
      <div className="pt-3.5 flex flex-col gap-1 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs text-[#55585E]">
          <span className="truncate">{product.brand}</span>
          {tagText && <span className="shrink-0 text-[#C8102E] font-medium">{tagText}</span>}
        </div>
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="text-start text-[15px] font-medium text-[#111214] hover:text-[#C8102E] transition-colors line-clamp-1"
        >
          {title}
        </button>
        <div className="mt-auto pt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 font-mono-num">
            <span className="text-[14px] text-[#111214]">{money(variant.priceCents)}</span>
            {product.compareAtPriceCents && product.compareAtPriceCents > variant.priceCents && (
              <span className="text-xs text-[#787C82] line-through">
                {money(product.compareAtPriceCents)}
              </span>
            )}
          </div>
          {isSizeRun ? (
            <div className="flex items-center gap-1 font-mono-num text-[11px]" dir="ltr">
              {product.variants.slice(0, 5).map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  aria-label={`${title} ${v.size}`}
                  className={`px-1 py-0.5 transition-colors ${
                    idx === selectedVariantIdx
                      ? 'text-[#111214] font-semibold border-b border-[#C8102E]'
                      : 'text-[#787C82] hover:text-[#111214]'
                  }`}
                >
                  {shortSize(v.size)}
                </button>
              ))}
            </div>
          ) : product.variants.length > 1 ? (
            <div className="flex items-center gap-1.5">
              {product.variants.slice(0, 4).map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  aria-label={locale === 'fa' ? v.labelFa : v.labelEn}
                  onClick={() => setSelectedVariantIdx(idx)}
                  className={`w-3.5 h-3.5 rounded-full border transition-transform ${
                    idx === selectedVariantIdx ? 'border-[#111214] scale-110' : 'border-[#C9CBC6]'
                  }`}
                  style={{ backgroundColor: v.colorHex }}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
