import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../i18n';
import { GIFT_WRAP_CENTS } from '../shared/catalog';
import { formatCouponError } from '../shared/commerce';
import { useStore } from '../store/useStore';
import { EASE_OUT_EXPO, useBodyScrollLock, useEscapeKey } from './MotionPrimitives';
import { ProductVisual } from './ProductVisual';

export function CartDrawer() {
  const { locale, isRtl, money, num, t } = useI18n();
  const {
    cartOpen,
    setCartOpen,
    quote,
    products,
    inventoryBySku,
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

  // Keep promo input synced when coupon is updated/cleared from CartPage or CheckoutPage
  useEffect(() => {
    setCodeInput(couponCode);
  }, [couponCode]);

  useEscapeKey(cartOpen, () => setCartOpen(false));
  useBodyScrollLock(cartOpen);

  const progressRatio =
    quote.freeShippingThresholdCents > 0
      ? Math.min(
          1,
          Math.max(
            0,
            (quote.freeShippingThresholdCents - quote.freeShippingRemainingCents) /
              quote.freeShippingThresholdCents,
          ),
        )
      : 1;

  const inCartIds = new Set(quote.lines.map((l) => l.productId));
  const hasStock = (p: (typeof products)[number]) =>
    p.variants.some((v) => (inventoryBySku[v.sku]?.availableStock ?? v.defaultStock) > 0);
  const crossSell =
    products.find((p) => p.id === 'ars-a01-sneaker-care-kit' && !inCartIds.has(p.id) && hasStock(p)) ??
    products.find((p) => p.category === 'accessories' && !inCartIds.has(p.id) && hasStock(p)) ??
    products.find((p) => p.id === 'ars-s02-tapered-trouser' && !inCartIds.has(p.id) && hasStock(p)) ??
    products.find((p) => !inCartIds.has(p.id) && p.basePriceCents <= 25000 && hasStock(p));
  const crossSellVariant = crossSell
    ? crossSell.variants.find((v) => (inventoryBySku[v.sku]?.availableStock ?? v.defaultStock) > 0) ??
      null
    : null;
  const totalCount = quote.lines.reduce((s, l) => s + l.quantity, 0);

  return (
    <AnimatePresence>
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t('Shopping bag', 'سبد خرید')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-[#0A0B0D]/55 backdrop-blur-[2px]"
            onClick={() => setCartOpen(false)}
          />
          <motion.aside
            initial={{ x: isRtl ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? '-100%' : '100%' }}
            transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
            className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-s border-[#E3E3DF] shadow-2xl"
          >
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 bg-[#0A0B0D] text-white">
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                {t('Your Bag', 'سبد خرید')}
                <span className="ms-2 text-sm font-sans text-[#A9ADB6] font-mono-num font-normal">
                  ({num(totalCount)})
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label={t('Close', 'بستن')}
                className="w-9 h-9 flex items-center justify-center text-[#A9ADB6] hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Free shipping progress (compositor-only scaleX) */}
            {quote.lines.length > 0 && (
              <div className="px-6 py-3 bg-[#F8F8F6] border-b border-[#E3E3DF] space-y-1.5">
                <p className={`text-xs ${quote.freeShippingRemainingCents === 0 ? 'text-[#135D3B] font-medium' : 'text-[#55585E]'}`}>
                  {quote.freeShippingRemainingCents === 0
                    ? t('Complimentary insured standard shipping unlocked.', 'ارسال استاندارد بیمه‌شده رایگان فعال شد.')
                    : t(
                        `Add ${money(quote.freeShippingRemainingCents)} more for complimentary standard shipping.`,
                        `برای ارسال رایگان، ${money(quote.freeShippingRemainingCents)} دیگر به سبد اضافه کنید.`,
                      )}
                </p>
                <div className="w-full h-1 bg-[#E3E3DF] overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: progressRatio }}
                    transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                    className={`h-full w-full origin-left rtl:origin-right transition-colors ${
                      quote.freeShippingRemainingCents === 0 ? 'bg-[#135D3B]' : 'bg-[#C8102E]'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Line items */}
            <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E3E3DF]">
              {quote.lines.length === 0 ? (
                <div className="py-20 text-center space-y-4">
                  <p className="text-sm text-[#55585E]">
                    {t('Your bag is currently empty.', 'سبد خرید شما در حال حاضر خالی است.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate('/shop');
                    }}
                    className="px-5 py-2.5 text-xs font-medium bg-[#0A0B0D] text-white hover:bg-[#C8102E] transition-colors"
                  >
                    {t('Browse catalog', 'مشاهده کاتالوگ')}
                  </button>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {quote.lines.map((line) => {
                    const matched = products.find((p) => p.id === line.productId);
                    const targetSlug = matched?.slug ?? line.productId;
                    const openProduct = () => {
                      setCartOpen(false);
                      navigate(`/product/${targetSlug}`);
                    };
                    return (
                    <motion.div
                      key={line.sku}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: isRtl ? 20 : -20 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="py-4 flex gap-4"
                    >
                      <button
                        type="button"
                        onClick={openProduct}
                        className="w-20 shrink-0 border border-[#E3E3DF] hover:border-[#111214] transition-colors overflow-hidden text-start"
                        aria-label={locale === 'fa' ? line.titleFa : line.titleEn}
                      >
                        <ProductVisual
                          imageUrl={line.imageUrl}
                          plateKey={matched?.plateKey}
                          alt={locale === 'fa' ? line.titleFa : line.titleEn}
                          aspectClass="aspect-square"
                        />
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={openProduct}
                            className="text-sm font-medium text-[#111214] hover:text-[#C8102E] transition-colors truncate text-start"
                          >
                            {locale === 'fa' ? line.titleFa : line.titleEn}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(line.sku)}
                            aria-label={t('Remove item', 'حذف')}
                            className="text-[#787C82] hover:text-[#B42318] p-0.5 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#55585E]">
                          {locale === 'fa' ? line.variantLabelFa : line.variantLabelEn}
                          {line.isSubscription && ` · ${t('Subscription', 'اشتراک دوره‌ای')}`}
                        </p>
                        {!line.inStock && (
                          <p className="text-xs text-[#B42318]">
                            {t(
                              `Only ${num(line.availableStock)} left in stock.`,
                              `تنها ${num(line.availableStock)} عدد موجود است.`,
                            )}
                          </p>
                        )}
                        <div className="pt-2 flex items-center justify-between gap-3">
                          <div className="inline-flex items-center border border-[#E3E3DF]">
                            <button
                              type="button"
                              onClick={() => updateCartQty(line.sku, line.quantity - 1)}
                              aria-label={t('Decrease quantity', 'کاهش تعداد')}
                              className="w-7 h-7 flex items-center justify-center text-[#111214] hover:bg-[#F8F8F6]"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono-num">
                              {num(line.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(line.sku, line.quantity + 1)}
                              aria-label={t('Increase quantity', 'افزایش تعداد')}
                              className="w-7 h-7 flex items-center justify-center text-[#111214] hover:bg-[#F8F8F6]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => saveItemForLater(line.sku)}
                              className="text-xs text-[#55585E] underline underline-offset-2 hover:text-[#111214]"
                            >
                              {t('Save', 'ذخیره')}
                            </button>
                            <span className="text-sm font-mono-num text-[#111214]">
                              {money(line.lineTotalCents)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}

              {/* Cross-sell pairing */}
              {quote.lines.length > 0 && crossSell && (
                <div className="pt-5 mt-2">
                  <p className="text-xs text-[#55585E] mb-3">{t('Frequently paired', 'پیشنهاد همراه')}</p>
                  <div className="flex items-center gap-3 p-3 bg-[#F8F8F6] border border-[#E3E3DF]">
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        navigate(`/product/${crossSell.slug}`);
                      }}
                      className="w-14 shrink-0 border border-[#E3E3DF] hover:border-[#111214] transition-colors overflow-hidden"
                      aria-label={locale === 'fa' ? crossSell.titleFa : crossSell.titleEn}
                    >
                      <ProductVisual
                        imageUrl={crossSell.imageUrl}
                        plateKey={crossSell.plateKey}
                        alt={locale === 'fa' ? crossSell.titleFa : crossSell.titleEn}
                        aspectClass="aspect-square"
                      />
                    </button>
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          navigate(`/product/${crossSell.slug}`);
                        }}
                        className="text-xs font-medium text-[#111214] hover:text-[#C8102E] transition-colors truncate block max-w-full text-start"
                      >
                        {locale === 'fa' ? crossSell.titleFa : crossSell.titleEn}
                      </button>
                      <p className="text-xs font-mono-num text-[#55585E]">{money(crossSell.basePriceCents)}</p>
                    </div>
                    {crossSellVariant && (
                      <button
                        type="button"
                        onClick={() =>
                          addToCart(
                            {
                              productId: crossSell.id,
                              variantId: crossSellVariant.id,
                              sku: crossSellVariant.sku,
                              quantity: 1,
                            },
                            false,
                          )
                        }
                        className="px-3 py-1.5 text-xs border border-[#111214] text-[#111214] hover:bg-[#111214] hover:text-white transition-colors whitespace-nowrap"
                      >
                        {t('Add', 'افزودن')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Summary & actions */}
            {quote.lines.length > 0 && (
              <div className="p-6 border-t border-[#E3E3DF] bg-[#F8F8F6] space-y-4">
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
                    className="flex-1 px-3 py-2 text-xs bg-white border border-[#C9CBC6] focus:border-[#111214]"
                  />
                  {couponCode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCodeInput('');
                        clearCoupon();
                      }}
                      className="px-3 py-2 text-xs border border-[#C9CBC6] bg-white hover:bg-[#EFEFEE]"
                    >
                      {t('Clear', 'حذف')}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium border border-[#111214] text-[#111214] hover:bg-[#111214] hover:text-white transition-colors"
                    >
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

                <label className="flex items-center gap-2 text-xs text-[#55585E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={giftWrap}
                    onChange={(e) => setGiftWrap(e.target.checked)}
                    className="accent-[#C8102E]"
                  />
                  <span>
                    {t('Signature Arsenal gift box', 'جعبه هدیه اختصاصی آرسنال')} ({money(GIFT_WRAP_CENTS)})
                  </span>
                </label>

                <div className="space-y-1.5 text-sm border-t border-[#E3E3DF] pt-3">
                  <div className="flex justify-between text-[#55585E]">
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
                  {quote.giftWrapCents > 0 && (
                    <div className="flex justify-between text-[#55585E]">
                      <span>{t('Gift box', 'جعبه هدیه')}</span>
                      <span className="font-mono-num">{money(quote.giftWrapCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#55585E]">
                    <span>{t('Estimated shipping', 'ارسال تخمینی')}</span>
                    <span className="font-mono-num">
                      {quote.shippingCents === 0 ? t('Free', 'رایگان') : money(quote.shippingCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#55585E]">
                    <span>{t('Estimated tax', 'مالیات تخمینی')}</span>
                    <span className="font-mono-num">{money(quote.taxCents)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#111214] pt-1.5 border-t border-[#E3E3DF]">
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
                    className="py-3 text-xs font-medium border border-[#111214] text-[#111214] hover:bg-white transition-colors"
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
                    className="btn-sheen py-3 text-xs font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:bg-[#C9CBC6] transition-colors"
                  >
                    {t('Checkout', 'ادامه تسویه')}
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
