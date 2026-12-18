import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { GIFT_WRAP_CENTS, SHIPPING_METHODS } from '../shared/catalog';
import { formatCouponError } from '../shared/commerce';
import { useStore } from '../store/useStore';
import type { ShippingMethod } from '../types/commerce';
import { ProductVisual } from '../components/ProductVisual';
import { SeoHead } from '../components/SeoHead';

export function CartPage() {
  const { locale, money, num, t } = useI18n();
  const {
    quote,
    products,
    savedForLater,
    updateCartQty,
    removeFromCart,
    saveItemForLater,
    moveSavedToCart,
    removeSavedItem,
    couponCode,
    setCouponCode,
    clearCoupon,
    giftWrap,
    setGiftWrap,
    orderNote,
    setOrderNote,
    shippingCountry,
    setShippingCountry,
    shippingMethod,
    setShippingMethod,
    navigate,
  } = useStore();

  const [codeInput, setCodeInput] = useState(couponCode);

  useEffect(() => {
    setCodeInput(couponCode);
  }, [couponCode]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 md:pt-14">
      <SeoHead title={t('Shopping Bag', 'سبد خرید')} />
      <h1 className="font-display text-4xl md:text-5xl text-[#141517] pb-8 border-b border-[#E2E3E0]">
        {t('Shopping Bag', 'سبد خرید')}
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-10 items-start">
        <div className="lg:col-span-8 space-y-10">
          {quote.lines.length === 0 ? (
            <div className="py-20 text-center bg-white border border-[#E2E3E0] space-y-4">
              <p className="text-sm text-[#585B60]">
                {t('Your shopping bag is empty.', 'سبد خرید شما خالی است.')}
              </p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-6 py-3 text-xs font-medium bg-[#141517] text-white"
              >
                {t('Explore catalog', 'مشاهده کاتالوگ')}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E3E0] border-b border-[#E2E3E0]">
              {quote.lines.map((line) => {
                const matched = products.find((p) => p.id === line.productId);
                const openProduct = () => navigate(`/product/${matched?.slug ?? line.productId}`);
                return (
                <div key={line.sku} className="py-6 grid grid-cols-[96px_1fr] sm:grid-cols-[120px_1fr_auto] gap-5 items-center">
                  <button
                    type="button"
                    onClick={openProduct}
                    aria-label={locale === 'fa' ? line.titleFa : line.titleEn}
                    className="block border border-[#E2E3E0] hover:border-[#141517] transition-colors overflow-hidden"
                  >
                    <ProductVisual
                      imageUrl={line.imageUrl}
                      plateKey={matched?.plateKey}
                      alt={locale === 'fa' ? line.titleFa : line.titleEn}
                      aspectClass="aspect-square"
                    />
                  </button>
                  <div className="space-y-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={openProduct}
                      className="text-base font-medium text-[#141517] hover:text-[#C8102E] transition-colors truncate block max-w-full text-start"
                    >
                      {locale === 'fa' ? line.titleFa : line.titleEn}
                    </button>
                    <p className="text-xs text-[#585B60]">
                      {locale === 'fa' ? line.variantLabelFa : line.variantLabelEn} ·{' '}
                      <span className="font-mono-num">{line.sku}</span>
                    </p>
                    <p className="text-xs font-mono-num text-[#141517]">{money(line.unitPriceCents)}</p>
                    {!line.inStock && (
                      <p className="text-xs text-[#B42318]">
                        {t(`Insufficient stock (${num(line.availableStock)} left).`, `موجودی کافی نیست (${num(line.availableStock)} عدد).`)}
                      </p>
                    )}
                    <div className="pt-2 flex items-center gap-4 text-xs text-[#585B60]">
                      <button type="button" onClick={() => saveItemForLater(line.sku)} className="underline underline-offset-2 hover:text-[#141517]">
                        {t('Save for later', 'ذخیره برای بعد')}
                      </button>
                      <button type="button" onClick={() => removeFromCart(line.sku)} className="inline-flex items-center gap-1 hover:text-[#B42318]">
                        <Trash2 className="w-3.5 h-3.5" />
                        {t('Remove', 'حذف')}
                      </button>
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex sm:flex-col items-center sm:items-end justify-between gap-3">
                    <div className="inline-flex items-center border border-[#C9CBC6] bg-white">
                      <button
                        type="button"
                        aria-label={t('Decrease quantity', 'کاهش تعداد')}
                        onClick={() => updateCartQty(line.sku, line.quantity - 1)}
                        className="w-8 h-8 flex items-center justify-center hover:bg-[#F8F8F6]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-xs font-mono-num">{num(line.quantity)}</span>
                      <button
                        type="button"
                        aria-label={t('Increase quantity', 'افزایش تعداد')}
                        onClick={() => updateCartQty(line.sku, line.quantity + 1)}
                        className="w-8 h-8 flex items-center justify-center hover:bg-[#F8F8F6]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-sm font-mono-num font-medium">{money(line.lineTotalCents)}</p>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {/* Order note */}
          {quote.lines.length > 0 && (
            <div className="space-y-2">
              <label htmlFor="order-note" className="block text-xs font-medium text-[#141517]">
                {t('Order or gift note', 'یادداشت سفارش یا هدیه')}
              </label>
              <textarea
                id="order-note"
                rows={3}
                maxLength={500}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder={t('Delivery instructions or gift card inscription...', 'توضیحات ارسال یا متن کارت هدیه...')}
                className="w-full px-4 py-3 text-sm bg-white border border-[#C9CBC6]"
              />
            </div>
          )}

          {/* Saved for later */}
          {savedForLater.length > 0 && (
            <div className="space-y-4 pt-6 border-t border-[#E2E3E0]">
              <h2 className="font-display text-2xl text-[#141517]">
                {t('Saved for later', 'ذخیره‌شده برای بعد')}
              </h2>
              <div className="divide-y divide-[#E2E3E0]">
                {savedForLater.map((item) => {
                  const p = products.find((x) => x.id === item.productId);
                  const v = p?.variants.find((x) => x.sku === item.sku);
                  if (!p || !v) return null;
                  return (
                    <div key={item.sku} className="py-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${p.slug}`)}
                          aria-label={locale === 'fa' ? p.titleFa : p.titleEn}
                          className="w-14 shrink-0 border border-[#E2E3E0] hover:border-[#141517] transition-colors overflow-hidden"
                        >
                          <ProductVisual
                            imageUrl={v.imageUrl ?? p.imageUrl}
                            plateKey={p.plateKey}
                            alt={locale === 'fa' ? p.titleFa : p.titleEn}
                            aspectClass="aspect-square"
                          />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/product/${p.slug}`)}
                            className="text-sm font-medium text-[#141517] hover:text-[#C8102E] transition-colors truncate block max-w-full text-start"
                          >
                            {locale === 'fa' ? p.titleFa : p.titleEn}
                          </button>
                          <p className="text-xs text-[#585B60]">
                            {locale === 'fa' ? v.labelFa : v.labelEn} · {money(v.priceCents)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs shrink-0">
                        <button type="button" onClick={() => moveSavedToCart(item.sku)} className="px-3.5 py-2 border border-[#141517] hover:bg-[#141517] hover:text-white transition-colors">
                          {t('Move to bag', 'انتقال به سبد')}
                        </button>
                        <button type="button" onClick={() => removeSavedItem(item.sku)} className="text-[#585B60] hover:text-[#B42318]">
                          {t('Remove', 'حذف')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Summary */}
        <aside className="lg:col-span-4 bg-white border border-[#E2E3E0] p-6 space-y-5">
          <h2 className="font-display text-2xl text-[#141517]">{t('Order Summary', 'خلاصه سفارش')}</h2>

          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="est-country" className="block text-[#585B60] mb-1">
                {t('Destination country', 'کشور مقصد')}
              </label>
              <select
                id="est-country"
                value={shippingCountry}
                onChange={(e) => setShippingCountry(e.target.value)}
                className="w-full px-3 py-2 border border-[#C9CBC6] bg-[#F7F7F5]"
              >
                <option value="US">{t('United States', 'ایالات متحده')}</option>
                <option value="IR">{t('Iran', 'ایران')}</option>
                <option value="AE">{t('United Arab Emirates', 'امارات متحده عربی')}</option>
                <option value="DE">{t('Germany', 'آلمان')}</option>
                <option value="GB">{t('United Kingdom', 'بریتانیا')}</option>
                <option value="FR">{t('France', 'فرانسه')}</option>
                <option value="CA">{t('Canada', 'کانادا')}</option>
                <option value="JP">{t('Japan', 'ژاپن')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="est-method" className="block text-[#585B60] mb-1">
                {t('Shipping method', 'روش ارسال')}
              </label>
              <select
                id="est-method"
                value={shippingMethod}
                onChange={(e) => setShippingMethod(e.target.value as ShippingMethod)}
                className="w-full px-3 py-2 border border-[#C9CBC6] bg-[#F7F7F5]"
              >
                {(Object.keys(SHIPPING_METHODS) as ShippingMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {locale === 'fa' ? SHIPPING_METHODS[m].labelFa : SHIPPING_METHODS[m].labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void setCouponCode(codeInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              dir="ltr"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={t('Promo code', 'کد تخفیف')}
              className="flex-1 px-3 py-2 text-xs border border-[#C9CBC6]"
            />
            {couponCode ? (
              <button
                type="button"
                onClick={() => {
                  setCodeInput('');
                  clearCoupon();
                }}
                className="px-3 py-2 text-xs border border-[#C9CBC6]"
              >
                {t('Clear', 'حذف')}
              </button>
            ) : (
              <button type="submit" className="px-4 py-2 text-xs border border-[#141517]">
                {t('Apply', 'اعمال')}
              </button>
            )}
          </form>
          {quote.couponError && (
            <p className="text-xs text-[#B42318]">{formatCouponError(quote.couponError, locale)}</p>
          )}
          {!quote.couponError && quote.couponApplied && (
            <p className="text-xs text-[#135D3B]">
              {t(
                `Promo code ${quote.couponApplied} applied.`,
                `کد تخفیف ${quote.couponApplied} با موفقیت اعمال شد.`,
              )}
            </p>
          )}

          <label className="flex items-center gap-2 text-xs text-[#585B60] cursor-pointer">
            <input
              type="checkbox"
              checked={giftWrap}
              onChange={(e) => setGiftWrap(e.target.checked)}
              className="accent-[#C8102E]"
            />
            <span>{t('Signature Arsenal gift box', 'جعبه هدیه اختصاصی آرسنال')} ({money(GIFT_WRAP_CENTS)})</span>
          </label>

          <dl className="space-y-2 text-sm border-t border-[#E2E3E0] pt-4">
            <div className="flex justify-between text-[#585B60]">
              <dt>{t('Subtotal', 'جمع جزء')}</dt>
              <dd className="font-mono-num">{money(quote.subtotalCents)}</dd>
            </div>
            {quote.discountCents > 0 && (
              <div className="flex justify-between text-[#135D3B]">
                <dt>{quote.couponApplied || t('Volume discount', 'تخفیف تعدادی')}</dt>
                <dd className="font-mono-num">−{money(quote.discountCents)}</dd>
              </div>
            )}
            {quote.giftWrapCents > 0 && (
              <div className="flex justify-between text-[#585B60]">
                <dt>{t('Gift box', 'جعبه هدیه')}</dt>
                <dd className="font-mono-num">{money(quote.giftWrapCents)}</dd>
              </div>
            )}
            <div className="flex justify-between text-[#585B60]">
              <dt>{t('Shipping', 'ارسال')}</dt>
              <dd className="font-mono-num">{quote.shippingCents === 0 ? t('Free', 'رایگان') : money(quote.shippingCents)}</dd>
            </div>
            <div className="flex justify-between text-[#585B60]">
              <dt>
                {(() => {
                  const pct = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(quote.taxRate * 100);
                  return t(`Tax (${pct}%)`, `مالیات (${pct}٪)`);
                })()}
              </dt>
              <dd className="font-mono-num">{money(quote.taxCents)}</dd>
            </div>
            <div className="flex justify-between font-medium text-base text-[#141517] pt-3 border-t border-[#E2E3E0]">
              <dt>{t('Total', 'مبلغ کل')}</dt>
              <dd className="font-mono-num">{money(quote.totalCents)}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={quote.lines.length === 0 || quote.hasOutOfStock}
            onClick={() => navigate('/checkout')}
            className="w-full py-3.5 text-sm font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors"
          >
            {t('Proceed to checkout', 'ادامه به تسویه حساب')}
          </button>
        </aside>
      </div>
    </div>
  );
}
