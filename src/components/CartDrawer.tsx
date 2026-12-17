import { useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { ProductVisual } from './ProductVisual';

export function CartDrawer() {
  const { locale, money, t } = useI18n();
  const {
    cartOpen,
    setCartOpen,
    quote,
    products,
    updateCartQty,
    removeFromCart,
    saveItemForLater,
    couponCode,
    setCouponCode,
    clearCoupon,
    giftWrap,
    setGiftWrap,
    addToCart,
    navigate,
  } = useStore();

  const [codeInput, setCodeInput] = useState(couponCode);

  if (!cartOpen) return null;

  const progressPct = Math.min(
    100,
    Math.round(
      ((quote.freeShippingThresholdCents - quote.freeShippingRemainingCents) /
        quote.freeShippingThresholdCents) *
        100,
    ),
  );

  const inCartIds = new Set(quote.lines.map((l) => l.productId));
  const crossSell = products.find((p) => !inCartIds.has(p.id) && p.basePriceCents <= 25000);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t('Shopping bag', 'سبد خرید')}
    >
      <div
        className="fixed inset-0 bg-[#141517]/40 transition-opacity"
        onClick={() => setCartOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-s border-[#E2E3E0]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E2E3E0]">
          <h2 className="font-display text-2xl text-[#141517]">
            {t('Your Bag', 'سبد خرید')}
            <span className="ms-2 text-sm font-sans text-[#585B60] font-mono-num">
              ({quote.lines.reduce((s, l) => s + l.quantity, 0)})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label={t('Close', 'بستن')}
            className="w-9 h-9 flex items-center justify-center text-[#585B60] hover:text-[#141517]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free shipping progress */}
        {quote.lines.length > 0 && (
          <div className="px-6 py-3 bg-[#F7F7F5] border-b border-[#E2E3E0] space-y-1.5">
            <p className="text-xs text-[#585B60]">
              {quote.freeShippingRemainingCents === 0
                ? t('Complimentary insured standard shipping unlocked.', 'ارسال استاندارد بیمه‌شده رایگان فعال شد.')
                : t(
                    `Add ${money(quote.freeShippingRemainingCents)} more for complimentary standard shipping.`,
                    `برای ارسال رایگان، ${money(quote.freeShippingRemainingCents)} دیگر به سبد اضافه کنید.`,
                  )}
            </p>
            <div className="w-full h-1 bg-[#E2E3E0] overflow-hidden">
              <div
                className="h-full bg-[#C8102E] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Line items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E2E3E0]">
          {quote.lines.length === 0 ? (
            <div className="py-20 text-center space-y-4">
              <p className="text-sm text-[#585B60]">
                {t('Your bag is currently empty.', 'سبد خرید شما در حال حاضر خالی است.')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="px-5 py-2.5 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] transition-colors"
              >
                {t('Browse catalog', 'مشاهده کاتالوگ')}
              </button>
            </div>
          ) : (
            quote.lines.map((line) => (
              <div key={line.sku} className="py-4 flex gap-4">
                <div className="w-20 shrink-0">
                  <ProductVisual
                    imageUrl={line.imageUrl}
                    plateKey={products.find((p) => p.id === line.productId)?.plateKey}
                    alt={locale === 'fa' ? line.titleFa : line.titleEn}
                    aspectClass="aspect-square"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[#141517] truncate">
                      {locale === 'fa' ? line.titleFa : line.titleEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeFromCart(line.sku)}
                      aria-label={t('Remove item', 'حذف')}
                      className="text-[#787C82] hover:text-[#B42318] p-0.5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[#585B60]">
                    {locale === 'fa' ? line.variantLabelFa : line.variantLabelEn}
                    {line.isSubscription && ` · ${t('Subscription', 'اشتراک دوره‌ای')}`}
                  </p>
                  {!line.inStock && (
                    <p className="text-xs text-[#B42318]">
                      {t(`Only ${line.availableStock} left in stock.`, `تنها ${line.availableStock} عدد موجود است.`)}
                    </p>
                  )}
                  <div className="pt-2 flex items-center justify-between gap-3">
                    <div className="inline-flex items-center border border-[#E2E3E0]">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.sku, line.quantity - 1)}
                        aria-label={t('Decrease quantity', 'کاهش تعداد')}
                        className="w-7 h-7 flex items-center justify-center text-[#141517] hover:bg-[#F7F7F5]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-mono-num">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.sku, line.quantity + 1)}
                        aria-label={t('Increase quantity', 'افزایش تعداد')}
                        className="w-7 h-7 flex items-center justify-center text-[#141517] hover:bg-[#F7F7F5]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => saveItemForLater(line.sku)}
                        className="text-xs text-[#585B60] underline underline-offset-2 hover:text-[#141517]"
                      >
                        {t('Save', 'ذخیره')}
                      </button>
                      <span className="text-sm font-mono-num text-[#141517]">
                        {money(line.lineTotalCents)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}

          {/* Cross-sell pairing */}
          {quote.lines.length > 0 && crossSell && (
            <div className="pt-5 mt-2">
              <p className="text-xs text-[#585B60] mb-3">{t('Frequently paired', 'پیشنهاد همراه')}</p>
              <div className="flex items-center gap-3 p-3 bg-[#F7F7F5] border border-[#E2E3E0]">
                <div className="w-14 shrink-0">
                  <ProductVisual
                    imageUrl={crossSell.imageUrl}
                    plateKey={crossSell.plateKey}
                    alt={locale === 'fa' ? crossSell.titleFa : crossSell.titleEn}
                    aspectClass="aspect-square"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-[#141517] truncate">
                    {locale === 'fa' ? crossSell.titleFa : crossSell.titleEn}
                  </p>
                  <p className="text-xs font-mono-num text-[#585B60]">{money(crossSell.basePriceCents)}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    addToCart(
                      {
                        productId: crossSell.id,
                        variantId: crossSell.variants[0].id,
                        sku: crossSell.variants[0].sku,
                        quantity: 1,
                      },
                      false,
                    )
                  }
                  className="px-3 py-1.5 text-xs border border-[#141517] text-[#141517] hover:bg-[#141517] hover:text-white transition-colors whitespace-nowrap"
                >
                  {t('Add', 'افزودن')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Summary & actions */}
        {quote.lines.length > 0 && (
          <div className="p-6 border-t border-[#E2E3E0] bg-[#F7F7F5] space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void setCouponCode(codeInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder={t('Promo code (e.g. ARSENAL10)', 'کد تخفیف (مثلاً ARSENAL10)')}
                className="flex-1 px-3 py-2 text-xs bg-white border border-[#C9CBC6] focus:border-[#141517]"
              />
              {couponCode ? (
                <button
                  type="button"
                  onClick={() => {
                    setCodeInput('');
                    clearCoupon();
                  }}
                  className="px-3 py-2 text-xs border border-[#C9CBC6] bg-white hover:bg-[#EFEFED]"
                >
                  {t('Clear', 'حذف')}
                </button>
              ) : (
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium border border-[#141517] text-[#141517] hover:bg-[#141517] hover:text-white transition-colors"
                >
                  {t('Apply', 'اعمال')}
                </button>
              )}
            </form>
            {quote.couponError && <p className="text-xs text-[#B42318]">{quote.couponError}</p>}

            <label className="flex items-center gap-2 text-xs text-[#585B60] cursor-pointer">
              <input
                type="checkbox"
                checked={giftWrap}
                onChange={(e) => setGiftWrap(e.target.checked)}
                className="accent-[#C8102E]"
              />
              <span>
                {t('Add architectural linen gift wrap', 'افزودن بسته‌بندی هدیه پارچه‌ای')} ({money(1500)})
              </span>
            </label>

            <div className="space-y-1.5 text-sm border-t border-[#E2E3E0] pt-3">
              <div className="flex justify-between text-[#585B60]">
                <span>{t('Subtotal', 'جمع جزء')}</span>
                <span className="font-mono-num">{money(quote.subtotalCents)}</span>
              </div>
              {quote.discountCents > 0 && (
                <div className="flex justify-between text-[#135D3B]">
                  <span>
                    {quote.couponApplied
                      ? `${t('Discount', 'تخفیف')} (${quote.couponApplied})`
                      : t('Volume privilege (5%)', 'تخفیف تعدادی (۵٪)')}
                  </span>
                  <span className="font-mono-num">−{money(quote.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#585B60]">
                <span>{t('Estimated shipping', 'ارسال تخمینی')}</span>
                <span className="font-mono-num">
                  {quote.shippingCents === 0 ? t('Free', 'رایگان') : money(quote.shippingCents)}
                </span>
              </div>
              <div className="flex justify-between font-medium text-[#141517] pt-1.5 border-t border-[#E2E3E0]">
                <span>{t('Estimated total', 'مجموع تخمینی')}</span>
                <span className="font-mono-num">{money(quote.totalCents)}</span>
              </div>
              <p className="text-[11px] text-[#787C82]">
                {t('Final tax and totals are verified on the server at checkout.', 'مالیات و مبلغ نهایی در مرحله تسویه توسط سرور تأیید می‌شود.')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/cart');
                }}
                className="py-3 text-xs font-medium border border-[#141517] text-[#141517] hover:bg-white transition-colors"
              >
                {t('Full bag', 'سبد کامل')}
              </button>
              <button
                type="button"
                disabled={quote.hasOutOfStock}
                onClick={() => {
                  setCartOpen(false);
                  navigate('/checkout');
                }}
                className="py-3 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors"
              >
                {t('Checkout', 'ادامه تسویه')}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
