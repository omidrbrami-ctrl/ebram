import { X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { getProductTotalStock } from '../shared/commerce';
import { ProductVisual } from '../components/ProductVisual';
import { SeoHead } from '../components/SeoHead';

export function ComparePage() {
  const { locale, money, num, t } = useI18n();
  const { compareIds, products, inventoryBySku, toggleCompare, clearCompare, addToCart, navigate } = useStore();

  const items = compareIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const specLabels = Array.from(
    new Set(items.flatMap((p) => p.specs.map((s) => (locale === 'fa' ? s.labelFa : s.labelEn)))),
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 md:pt-14">
      <SeoHead title={t('Compare Styles', 'مقایسه محصولات')} />
      <div className="flex items-end justify-between gap-4 pb-8 border-b border-[#E3E3DF]">
        <h1 className="font-display text-4xl font-bold text-[#111214]">{t('Compare Styles', 'مقایسه محصولات')}</h1>
        {items.length > 0 && (
          <button type="button" onClick={clearCompare} className="text-xs text-[#585B60] underline underline-offset-4">
            {t('Clear all', 'پاک کردن همه')}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <p className="text-sm text-[#585B60]">
            {t(
              'Select up to 4 items from the catalog to compare fit, materials, and warranty side by side.',
              'تا ۴ محصول را از کاتالوگ انتخاب کنید تا تن‌خور، متریال و گارانتی آن‌ها را کنار هم مقایسه کنید.',
            )}
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 text-xs font-medium bg-[#141517] text-white"
          >
            {t('Browse catalog', 'مشاهده کاتالوگ')}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto pt-8">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E3E0] align-top">
                <th className="w-48 p-4 text-start text-xs font-medium text-[#585B60]">
                  {t('Product', 'محصول')}
                </th>
                {items.map((p) => (
                  <th key={p.id} className="p-4 text-start font-normal space-y-3">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${p.slug}`)}
                        aria-label={locale === 'fa' ? p.titleFa : p.titleEn}
                        className="block w-full border border-transparent hover:border-[#111214] transition-colors overflow-hidden"
                      >
                        <ProductVisual
                          imageUrl={p.imageUrl}
                          plateKey={p.plateKey}
                          alt={locale === 'fa' ? p.titleFa : p.titleEn}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(p.id)}
                        aria-label={t('Remove', 'حذف')}
                        className="absolute top-2 end-2 w-7 h-7 bg-white border border-[#E2E3E0] flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${p.slug}`)}
                      className="text-start font-medium text-[#141517] hover:text-[#C8102E] block"
                    >
                      {locale === 'fa' ? p.titleFa : p.titleEn}
                    </button>
                    <p className="font-mono-num text-sm">{money(p.basePriceCents)}</p>
                    {(() => {
                      const availableVariant =
                        p.variants.find((v) => (inventoryBySku[v.sku]?.availableStock ?? v.defaultStock) > 0) ??
                        p.variants[0];
                      const inStock = availableVariant
                        ? (inventoryBySku[availableVariant.sku]?.availableStock ?? availableVariant.defaultStock) > 0
                        : false;
                      return (
                        <button
                          type="button"
                          disabled={!availableVariant || !inStock}
                          onClick={() => {
                            if (!availableVariant || !inStock) return;
                            addToCart({
                              productId: p.id,
                              variantId: availableVariant.id,
                              sku: availableVariant.sku,
                              quantity: 1,
                            });
                          }}
                          className="w-full py-2 text-xs bg-[#141517] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors"
                        >
                          {inStock ? t('Add to bag', 'افزودن به سبد') : t('Sold out', 'ناموجود')}
                        </button>
                      );
                    })()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E3E0] text-xs">
              <tr>
                <td className="p-4 text-[#585B60]">{t('Brand', 'برند')}</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">{p.brand}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 text-[#585B60]">{t('Availability', 'موجودی')}</td>
                {items.map((p) => {
                  const s = getProductTotalStock(p, inventoryBySku);
                  return (
                    <td key={p.id} className={`p-4 font-mono-num ${s > 0 ? 'text-[#135D3B]' : 'text-[#B42318]'}`}>
                      {s > 0 ? t(`${num(s)} in stock`, `${num(s)} عدد`) : t('Sold out', 'ناموجود')}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="p-4 text-[#585B60]">{t('Materials', 'متریال')}</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">{p.materials.join(', ')}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 text-[#585B60]">{t('Warranty', 'گارانتی')}</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 font-mono-num">{num(p.warrantyMonths)} {t('mo', 'ماه')}</td>
                ))}
              </tr>
              {specLabels.map((label) => (
                <tr key={label}>
                  <td className="p-4 text-[#585B60]">{label}</td>
                  {items.map((p) => {
                    const match = p.specs.find((s) => (locale === 'fa' ? s.labelFa : s.labelEn) === label);
                    return (
                      <td key={p.id} className="p-4 font-mono-num">
                        {match ? (locale === 'fa' ? match.valueFa : match.valueEn) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
