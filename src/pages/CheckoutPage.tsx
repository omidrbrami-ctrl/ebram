import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { db, formatFriendlyFirestoreError } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { SHIPPING_METHODS } from '../shared/catalog';
import {
  formatCouponError,
  formatPaymentMethodLabel,
  formatStatusLabel,
  generateOrderNumber,
} from '../shared/commerce';
import type {
  CartQuote,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingAddress,
  ShippingMethod,
} from '../types/commerce';
import { SeoHead } from '../components/SeoHead';

const STEPS = [
  { id: 1, en: 'Contact & Identity', fa: 'اطلاعات تماس' },
  { id: 2, en: 'Shipping Address', fa: 'نشانی ارسال' },
  { id: 3, en: 'Delivery Method', fa: 'روش ارسال' },
  { id: 4, en: 'Payment Method', fa: 'روش پرداخت' },
  { id: 5, en: 'Review & Confirm', fa: 'بازبینی و ثبت' },
  { id: 6, en: 'Confirmation', fa: 'تأییدیه' },
];

export function CheckoutPage() {
  const { user, profile, signInWithGoogle, getIdToken } = useAuth();
  const { locale, currency, money, num, t } = useI18n();
  const {
    cart,
    quote: localQuote,
    vendors,
    couponCode,
    giftWrap,
    orderNote,
    shippingCountry,
    setShippingCountry,
    shippingMethod,
    setShippingMethod,
    clearCart,
    refreshCatalog,
    navigate,
  } = useStore();

  const [step, setStep] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<ShippingAddress[]>([]);
  const [address, setAddress] = useState<ShippingAddress>({
    label: 'Primary',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    region: '',
    postalCode: '',
    country: shippingCountry || 'IR',
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card_test');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [serverQuote, setServerQuote] = useState<CartQuote | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    isTestMode: boolean;
    totalCents: number;
    intentId?: string;
    providerMessage?: string;
  } | null>(null);

  const idempotencyKeyRef = useRef(`idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

  // Rotate idempotency key whenever the cart or checkout parameters change so retries never replay stale intents
  const cartFingerprint = useMemo(
    () => cart.map((i) => `${i.sku}:${i.quantity}:${i.isSubscription ? 1 : 0}`).join('|'),
    [cart],
  );
  useEffect(() => {
    idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }, [cartFingerprint, paymentMethod, couponCode, shippingMethod, giftWrap, address.country]);

  const appliedAddrUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerEmail(user.email || '');
      setCustomerName((prev) => prev || profile?.displayName || user.displayName || '');
      setPhone((prev) => prev || profile?.phone || '');
      setAddress((prev) => ({
        ...prev,
        fullName: prev.fullName || profile?.displayName || user.displayName || '',
        phone: prev.phone || profile?.phone || '',
      }));
      if (appliedAddrUidRef.current !== user.uid) {
        appliedAddrUidRef.current = user.uid;
        void (async () => {
          try {
            const snap = await getDocs(query(collection(db, 'users', user.uid, 'addresses'), limit(15)));
            if (appliedAddrUidRef.current !== user.uid) return;
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as ShippingAddress) }));
            setSavedAddresses(list);
            const def = list.find((a) => a.isDefault) ?? list[0];
            if (def) {
              setAddress(def);
              setShippingCountry(def.country);
            }
          } catch {
            // ignore
          }
        })();
      }
    } else {
      appliedAddrUidRef.current = null;
      setCustomerEmail('');
      setCustomerName('');
      setPhone('');
      setSavedAddresses([]);
    }
  }, [user, profile, setShippingCountry]);

  // Fetch authoritative server quote whenever entering Review step
  useEffect(() => {
    if (step !== 5 || cart.length === 0) return;
    let active = true;
    setServerQuote(null);
    void (async () => {
      try {
        const token = await getIdToken();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const resp = await fetch('/api/v1/cart/quote', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            items: cart,
            couponCode: couponCode || undefined,
            country: address.country,
            shippingMethod,
            giftWrap,
            currency,
          }),
        });
        if (active && resp.ok) {
          const data = (await resp.json()) as { quote: CartQuote };
          setServerQuote(data.quote);
        }
      } catch {
        if (active) setServerQuote(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [step, cart, couponCode, address.country, shippingMethod, giftWrap, currency, getIdToken]);

  const quote = serverQuote ?? localQuote;

  const canAdvanceAddress = useMemo(
    () =>
      address.fullName.trim().length >= 2 &&
      address.phone.trim().length >= 4 &&
      address.line1.trim().length >= 2 &&
      address.city.trim().length >= 1 &&
      address.postalCode.trim().length >= 2 &&
      /^[A-Z]{2}$/.test(address.country),
    [address],
  );

  const handlePlaceOrder = async () => {
    if (!user || !user.emailVerified) {
      setError(t('Please sign in with Google before placing an order.', 'لطفاً پیش از ثبت سفارش با حساب گوگل وارد شوید.'));
      return;
    }
    setError(null);
    setPlacing(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Unable to acquire auth token.');

      const safeReadJson = async <T,>(resp: Response): Promise<T | null> => {
        try {
          const text = await resp.text();
          return text ? (JSON.parse(text) as T) : null;
        } catch {
          return null;
        }
      };

      // 1. Server-side payment intent with authoritative recalculation + idempotency
      const intentResp = await fetch('/api/v1/payments/intents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          items: cart,
          couponCode: couponCode || undefined,
          country: address.country,
          shippingMethod,
          giftWrap,
          currency,
          paymentMethod,
        }),
      });
      const intentData = await safeReadJson<{
        intent?: {
          id: string;
          status: PaymentStatus | 'requires_confirmation';
          isTestMode: boolean;
          providerMessage: string;
        };
        quote?: CartQuote;
        error?: string;
      }>(intentResp);
      if (!intentResp.ok || !intentData?.intent) {
        setError(intentData?.error || t('Could not initialize payment intent.', 'ایجاد درخواست پرداخت ناموفق بود.'));
        return;
      }

      const finalQuote = intentData.quote ?? quote;
      let intent = intentData.intent;

      // 2. Confirm intent if test mode gateway
      if (intent.status === 'requires_confirmation') {
        const confirmResp = await fetch(`/api/v1/payments/intents/${intent.id}/confirm`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ outcome: simulateFailure ? 'fail' : 'succeed' }),
        });
        const confirmData = await safeReadJson<{ intent?: typeof intent; error?: string }>(confirmResp);
        if (!confirmResp.ok || !confirmData?.intent) {
          idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          setError(confirmData?.error || t('Payment confirmation failed.', 'تأیید پرداخت انجام نشد.'));
          return;
        }
        intent = confirmData.intent;
      }

      if (intent.status === 'failed') {
        idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        setError(
          t(
            'Test payment declined. You can switch payment methods or uncheck simulated failure and retry safely — no stock was deducted.',
            'پرداخت آزمایشی رد شد. می‌توانید روش پرداخت را تغییر دهید یا دوباره تلاش کنید — موجودی کسر نشده است.',
          ),
        );
        return;
      }

      if (intent.status === 'integration_pending') {
        idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        setError(intent.providerMessage);
        return;
      }

      // 3. Atomic transactional inventory reservation + Order + scoped VendorOrder allocations
      const orderRef = doc(collection(db, 'orders'));
      const orderNumber = generateOrderNumber();
      const orderStatus: OrderStatus =
        intent.status === 'test_succeeded' ? 'confirmed' : 'pending_payment';
      const paymentStatus: PaymentStatus = intent.status as PaymentStatus;

      const cleanAddress = {
        label: address.label.slice(0, 60),
        fullName: address.fullName.trim().slice(0, 120),
        phone: address.phone.trim().slice(0, 32),
        line1: address.line1.trim().slice(0, 200),
        ...(address.line2?.trim() ? { line2: address.line2.trim().slice(0, 200) } : {}),
        city: address.city.trim().slice(0, 100),
        ...(address.region?.trim() ? { region: address.region.trim().slice(0, 100) } : {}),
        postalCode: address.postalCode.trim().slice(0, 24),
        country: address.country,
      };

      const orderItems = finalQuote.lines.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        sku: l.sku,
        vendorId: l.vendorId,
        titleEn: l.titleEn,
        titleFa: l.titleFa,
        variantLabelEn: l.variantLabelEn,
        variantLabelFa: l.variantLabelFa,
        unitPriceCents: l.unitPriceCents,
        quantity: l.quantity,
        lineTotalCents: l.lineTotalCents,
        ...(l.imageUrl ? { imageUrl: l.imageUrl } : {}),
      }));

      // Group items by vendorId for strict vendor isolation
      const byVendor = new Map<string, typeof orderItems>();
      for (const item of orderItems) {
        const list = byVendor.get(item.vendorId) ?? [];
        list.push(item);
        byVendor.set(item.vendorId, list);
      }
      const vendorOrderWrites = Array.from(byVendor.entries()).map(([vendorId, vItems]) => {
        const vendor = vendors.find((v) => v.id === vendorId);
        const gross = vItems.reduce((s, i) => s + i.lineTotalCents, 0);
        const rate = vendor?.commissionRatePct ?? 12;
        const commission = Math.round((gross * rate) / 100);
        return {
          ref: doc(collection(db, 'vendorOrders')),
          data: {
            orderId: orderRef.id,
            orderNumber,
            vendorId,
            vendorOwnerUid: vendor?.ownerUid || 'platform',
            buyerUid: user.uid,
            items: vItems,
            grossCents: gross,
            commissionCents: commission,
            netPayoutCents: Math.max(0, gross - commission),
            status: 'allocated' as const,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        };
      });

      await runTransaction(db, async (tx) => {
        const qtyBySku = new Map<string, number>();
        for (const line of finalQuote.lines) {
          qtyBySku.set(line.sku, (qtyBySku.get(line.sku) ?? 0) + line.quantity);
        }
        const entries = Array.from(qtyBySku.entries());
        const appliedCouponCode = finalQuote.couponApplied?.trim().toUpperCase() || null;
        const couponRef = appliedCouponCode ? doc(db, 'coupons', appliedCouponCode) : null;
        const [snapshots, couponSnap] = await Promise.all([
          Promise.all(entries.map(([sku]) => tx.get(doc(db, 'inventory', sku)))),
          couponRef ? tx.get(couponRef) : Promise.resolve(null),
        ]);

        const pendingUpdates: Array<{ sku: string; availableStock: number; reservedStock: number }> = [];
        for (let i = 0; i < entries.length; i++) {
          const [sku, needed] = entries[i];
          const snap = snapshots[i];
          if (snap.exists()) {
            const avail = Number(snap.data().availableStock ?? 0);
            const reserved = Number(snap.data().reservedStock ?? 0);
            if (avail < needed) {
              throw new Error(`Insufficient live stock for ${sku}.`);
            }
            pendingUpdates.push({
              sku,
              availableStock: avail - needed,
              reservedStock: reserved + needed,
            });
          }
        }

        let couponUsedNext: number | null = null;
        if (couponRef && couponSnap && couponSnap.exists()) {
          const cp = couponSnap.data() as {
            active?: boolean;
            maxUses?: number;
            usedCount?: number;
            allowedEmail?: string;
            startsAt?: string;
            expiresAt?: string;
          };
          const nowMs = Date.now();
          const startMs = cp.startsAt
            ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(cp.startsAt.trim()) ? `${cp.startsAt.trim()}T00:00:00.000Z` : cp.startsAt).getTime()
            : NaN;
          const endMs = cp.expiresAt
            ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(cp.expiresAt.trim()) ? `${cp.expiresAt.trim()}T23:59:59.999Z` : cp.expiresAt).getTime()
            : NaN;
          const usedNow = Number(cp.usedCount ?? 0);
          const maxUses = Number(cp.maxUses ?? 0);
          const allowed = (cp.allowedEmail ?? '').trim().toLowerCase();
          const buyer = (user.email ?? '').trim().toLowerCase();
          if (
            cp.active === false ||
            (!Number.isNaN(startMs) && startMs > nowMs) ||
            (!Number.isNaN(endMs) && endMs < nowMs) ||
            (maxUses > 0 && usedNow >= maxUses) ||
            (allowed && allowed !== buyer)
          ) {
            throw new Error(`Coupon unavailable: ${appliedCouponCode}`);
          }
          couponUsedNext = usedNow + 1;
        }

        for (const u of pendingUpdates) {
          tx.update(doc(db, 'inventory', u.sku), {
            availableStock: u.availableStock,
            reservedStock: u.reservedStock,
            updatedAt: serverTimestamp(),
          });
        }

        if (couponRef && couponUsedNext !== null) {
          tx.update(couponRef, {
            usedCount: couponUsedNext,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(orderRef, {
          orderNumber,
          userId: user.uid,
          customerEmail: user.email || customerEmail.trim(),
          customerName: (customerName.trim() || address.fullName.trim()).slice(0, 120),
          items: orderItems,
          currency,
          subtotalCents: finalQuote.subtotalCents,
          discountCents: finalQuote.discountCents,
          shippingCents: finalQuote.shippingCents,
          taxCents: finalQuote.taxCents,
          giftWrapCents: finalQuote.giftWrapCents,
          totalCents: finalQuote.totalCents,
          ...(finalQuote.couponApplied ? { couponCode: finalQuote.couponApplied } : {}),
          shippingMethod,
          shippingAddress: cleanAddress,
          paymentMethod,
          paymentIntentId: intent.id,
          paymentStatus,
          isTestMode: intent.isTestMode,
          status: orderStatus,
          ...(orderNote.trim() ? { orderNote: orderNote.trim().slice(0, 500) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const vo of vendorOrderWrites) {
          tx.set(vo.ref, vo.data);
        }
      });
      setConfirmedOrder({
        orderNumber,
        status: orderStatus,
        paymentStatus,
        isTestMode: intent.isTestMode,
        totalCents: finalQuote.totalCents,
        intentId: intent.id,
        providerMessage: intent.providerMessage,
      });
      clearCart();
      void refreshCatalog();
      setStep(6);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.startsWith('Insufficient live stock for ')) {
        const sku = rawMsg.replace('Insufficient live stock for ', '').replace(/\.$/, '');
        setError(
          t(
            `Insufficient live stock for ${sku}. Please adjust your bag quantity.`,
            `موجودی لحظه‌ای برای کد کالا ${sku} کافی نیست. لطفاً تعداد آن را در سبد خرید کاهش دهید.`,
          ),
        );
      } else if (rawMsg.startsWith('Coupon unavailable: ')) {
        const code = rawMsg.replace('Coupon unavailable: ', '');
        setError(
          t(
            `Coupon ${code} is no longer eligible (expired, paused, or limit reached). Remove it and retry.`,
            `کد تخفیف ${code} دیگر معتبر نیست (منقضی، متوقف یا تکمیل ظرفیت شده). لطفاً آن را حذف کنید و دوباره تلاش کنید.`,
          ),
        );
      } else {
        setError(formatFriendlyFirestoreError(err, locale));
      }
    } finally {
      setPlacing(false);
    }
  };

  if (cart.length === 0 && step !== 6) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">{t('Your bag is empty', 'سبد خرید خالی است')}</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 text-xs font-medium bg-[#141517] text-white"
        >
          {t('Return to catalog', 'بازگشت به کاتالوگ')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-8 pt-10 pb-20">
      <SeoHead title={t('Checkout', 'تسویه حساب')} />

      <div className="pb-8 border-b border-[#E2E3E0] space-y-6">
        <h1 className="font-display text-4xl text-[#141517]">{t('Checkout', 'تسویه حساب')}</h1>
        <ol className="flex items-center gap-6 overflow-x-auto text-xs pb-1">
          {STEPS.map((s) => (
            <li
              key={s.id}
              className={`whitespace-nowrap flex items-center gap-2 ${
                step === s.id
                  ? 'text-[#141517] font-semibold'
                  : step > s.id
                  ? 'text-[#135D3B]'
                  : 'text-[#787C82]'
              }`}
            >
              <span className="font-mono-num">
                {step > s.id ? <Check className="w-3.5 h-3.5" /> : `0${s.id}.`}
              </span>
              <span>{locale === 'fa' ? s.fa : s.en}</span>
            </li>
          ))}
        </ol>
      </div>

      {step === 6 && confirmedOrder ? (
        <div className="max-w-2xl mx-auto mt-12 bg-white border border-[#E2E3E0] p-8 md:p-12 space-y-6">
          <div className="w-11 h-11 bg-[#135D3B] text-white flex items-center justify-center">
            <Check className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-mono-num text-[#585B60]">{confirmedOrder.orderNumber}</p>
            <h2 className="font-display text-3xl text-[#141517]">
              {confirmedOrder.isTestMode
                ? t('Test Order Recorded', 'سفارش آزمایشی ثبت شد')
                : t('Order Received', 'سفارش شما ثبت شد')}
            </h2>
            <p className="text-sm text-[#585B60] leading-relaxed">
              {confirmedOrder.providerMessage ||
                t('Your order has been stored and allocated to fulfillment.', 'سفارش شما ثبت و به انبار تخصیص داده شد.')}
            </p>
          </div>
          <dl className="divide-y divide-[#E2E3E0] border-y border-[#E2E3E0] text-sm">
            <div className="py-3 flex justify-between">
              <dt className="text-[#585B60]">{t('Order status', 'وضعیت سفارش')}</dt>
              <dd className="font-medium">{formatStatusLabel(confirmedOrder.status, locale)}</dd>
            </div>
            <div className="py-3 flex justify-between">
              <dt className="text-[#585B60]">{t('Payment status', 'وضعیت پرداخت')}</dt>
              <dd className="text-xs font-medium">{formatStatusLabel(confirmedOrder.paymentStatus, locale)}</dd>
            </div>
            {confirmedOrder.intentId && (
              <div className="py-3 flex justify-between">
                <dt className="text-[#585B60]">{t('Intent reference', 'شناسه پرداخت')}</dt>
                <dd className="font-mono-num text-xs">{confirmedOrder.intentId}</dd>
              </div>
            )}
            <div className="py-3 flex justify-between">
              <dt className="text-[#585B60]">{t('Total', 'مبلغ کل')}</dt>
              <dd className="font-mono-num font-medium">{money(confirmedOrder.totalCents)}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/account/orders')}
              className="px-6 py-3 text-xs font-medium bg-[#141517] text-white"
            >
              {t('View & track order', 'مشاهده و پیگیری سفارش')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 text-xs font-medium border border-[#C9CBC6]"
            >
              {t('Continue browsing', 'ادامه خرید')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-10 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E2E3E0] p-6 md:p-8 space-y-6">
            {step === 1 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl">{t('Contact & Customer Identification', 'اطلاعات تماس و احراز هویت')}</h2>
                {!user ? (
                  <div className="p-5 bg-[#F7F7F5] border border-[#E2E3E0] space-y-3">
                    <p className="text-sm text-[#585B60]">
                      {t(
                        'Sign in with a verified Google account to protect your order history, reserve inventory atomically, and receive an authenticated payment intent.',
                        'برای حفظ امنیت سفارش، رزرو دقیق موجودی و صدور شناسه پرداخت معتبر، با حساب گوگل وارد شوید.',
                      )}
                    </p>
                    <AuthErrorNotice />
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="px-5 py-2.5 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E]"
                    >
                      {t('Sign in with Google', 'ورود با گوگل')}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs text-[#585B60] mb-1">{t('Full name', 'نام و نام خانوادگی')}</label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#585B60] mb-1">{t('Verified email', 'ایمیل تأییدشده')}</label>
                      <input
                        type="email"
                        disabled
                        value={customerEmail}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#E2E3E0] bg-[#F7F7F5] text-[#585B60]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#585B60] mb-1">{t('Phone number', 'شماره تماس')}</label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setAddress((a) => ({ ...a, phone: e.target.value }));
                        }}
                        placeholder="+1 / +98 ..."
                        className="w-full px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={customerName.trim().length < 2 || phone.trim().length < 4}
                      onClick={() => setStep(2)}
                      className="px-6 py-3 text-xs font-medium bg-[#141517] text-white disabled:bg-[#C9CBC6]"
                    >
                      {t('Continue to shipping', 'ادامه به نشانی ارسال')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl">{t('Shipping Address', 'نشانی ارسال')}</h2>
                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-[#585B60]">{t('Saved addresses', 'نشانی‌های ذخیره‌شده')}</p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setAddress(a);
                            setShippingCountry(a.country);
                          }}
                          className="px-3 py-2 text-xs border border-[#C9CBC6] hover:border-[#141517]"
                        >
                          {a.label} — {a.city}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    placeholder={t('Recipient full name', 'نام گیرنده')}
                    value={address.fullName}
                    onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('Phone', 'تلفن')}
                    value={address.phone}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('Street address', 'نشانی کامل')}
                    value={address.line1}
                    onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                    className="sm:col-span-2 px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('Apartment / suite (optional)', 'واحد / پلاک (اختیاری)')}
                    value={address.line2 ?? ''}
                    onChange={(e) => setAddress({ ...address, line2: e.target.value })}
                    className="sm:col-span-2 px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('City', 'شهر')}
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('State / Province', 'استان')}
                    value={address.region ?? ''}
                    onChange={(e) => setAddress({ ...address, region: e.target.value })}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <input
                    placeholder={t('Postal code', 'کد پستی')}
                    value={address.postalCode}
                    onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6]"
                  />
                  <select
                    value={address.country}
                    onChange={(e) => {
                      setAddress({ ...address, country: e.target.value });
                      setShippingCountry(e.target.value);
                    }}
                    className="px-3.5 py-2.5 text-sm border border-[#C9CBC6] bg-white"
                  >
                    <option value="US">{t('United States (US)', 'ایالات متحده (US)')}</option>
                    <option value="IR">{t('Iran (IR)', 'ایران (IR)')}</option>
                    <option value="AE">{t('United Arab Emirates (AE)', 'امارات متحده عربی (AE)')}</option>
                    <option value="DE">{t('Germany (DE)', 'آلمان (DE)')}</option>
                    <option value="GB">{t('United Kingdom (GB)', 'بریتانیا (GB)')}</option>
                    <option value="FR">{t('France (FR)', 'فرانسه (FR)')}</option>
                    <option value="CA">{t('Canada (CA)', 'کانادا (CA)')}</option>
                    <option value="JP">{t('Japan (JP)', 'ژاپن (JP)')}</option>
                  </select>
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setStep(1)} className="px-5 py-2.5 text-xs border border-[#C9CBC6]">
                    {t('Back', 'بازگشت')}
                  </button>
                  <button
                    type="button"
                    disabled={!canAdvanceAddress}
                    onClick={() => setStep(3)}
                    className="px-6 py-2.5 text-xs font-medium bg-[#141517] text-white disabled:bg-[#C9CBC6]"
                  >
                    {t('Continue to delivery', 'ادامه به روش ارسال')}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl">{t('Delivery Method', 'روش ارسال')}</h2>
                <div className="divide-y divide-[#E2E3E0] border border-[#E2E3E0]">
                  {(Object.keys(SHIPPING_METHODS) as ShippingMethod[]).map((m) => {
                    const cfg = SHIPPING_METHODS[m];
                    const free = m === 'standard' && localQuote.freeShippingRemainingCents === 0;
                    return (
                      <label key={m} className="flex items-start justify-between gap-4 p-4 cursor-pointer hover:bg-[#F7F7F5]">
                        <span className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="ship"
                            checked={shippingMethod === m}
                            onChange={() => setShippingMethod(m)}
                            className="mt-1 accent-[#C8102E]"
                          />
                          <span>
                            <span className="block text-sm font-medium text-[#141517]">
                              {locale === 'fa' ? cfg.labelFa : cfg.labelEn}
                            </span>
                            <span className="block text-xs text-[#585B60] mt-0.5">
                              {locale === 'fa' ? cfg.descFa : cfg.descEn} ({cfg.days[0]}–{cfg.days[1]}{' '}
                              {t('business days', 'روز کاری')})
                            </span>
                          </span>
                        </span>
                        <span className="font-mono-num text-sm shrink-0">
                          {free ? t('Free', 'رایگان') : money(cfg.baseCents)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setStep(2)} className="px-5 py-2.5 text-xs border border-[#C9CBC6]">
                    {t('Back', 'بازگشت')}
                  </button>
                  <button type="button" onClick={() => setStep(4)} className="px-6 py-2.5 text-xs font-medium bg-[#141517] text-white">
                    {t('Continue to payment', 'ادامه به پرداخت')}
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl">{t('Payment Method', 'روش پرداخت')}</h2>
                  <p className="text-xs text-[#8F5B00]">
                    {t(
                      'Live card and gateway integrations remain in Safe Test Mode until merchant credentials are configured in the server environment. No real card is charged.',
                      'درگاه‌های آنلاین تا زمان ثبت کلید پذیرنده در سرور، در حالت آزمایشی ایمن (Safe Test Mode) قرار دارند و هیچ وجه واقعی کسر نمی‌شود.',
                    )}
                  </p>
                </div>
                <div className="divide-y divide-[#E2E3E0] border border-[#E2E3E0]">
                  {(
                    [
                      ['card_test', t('Credit / Debit Card (Stripe · Safe Test Mode)', 'کارت بانکی بین‌المللی (حالت آزمایشی ایمن)'), t('Creates a non-charged test payment intent.', 'ایجاد شناسه پرداخت آزمایشی بدون کسر وجه.')],
                      ['zarinpal_test', t('Zarinpal Gateway IRR (Safe Test Mode)', 'درگاه زرین‌پال ریالی (حالت آزمایشی ایمن)'), t('Integration ready; requires ZARINPAL_MERCHANT_ID for live charges.', 'آماده اتصال؛ نیازمند کد پذیرنده برای پرداخت واقعی.')],
                      ['bank_transfer', t('Direct Bank Transfer (Manual Verification)', 'انتقال بانکی مستقیم (تأیید دستی)'), t('Order opens as pending until finance verifies your transfer.', 'سفارش تا زمان تأیید فیش بانکی توسط واحد مالی در حالت انتظار می‌ماند.')],
                      ['cod', t('Cash on Delivery', 'پرداخت در محل'), t('Pay the insured courier upon handoff in eligible regions.', 'پرداخت به پیک هنگام تحویل کالا در مناطق تحت پوشش.')],
                      ['wallet_pending', t('Digital Wallet — Apple Pay / Google Pay (Pending)', 'کیف پول دیجیتال (در انتظار پیکربندی)'), t('Requires a live processor key before activation.', 'نیازمند اتصال درگاه فعال.')],
                    ] as const
                  ).map(([id, label, desc]) => (
                    <label key={id} className="flex items-start gap-3 p-4 cursor-pointer hover:bg-[#F7F7F5]">
                      <input
                        type="radio"
                        name="pay"
                        checked={paymentMethod === id}
                        onChange={() => setPaymentMethod(id)}
                        className="mt-1 accent-[#C8102E]"
                      />
                      <span>
                        <span className="block text-sm font-medium text-[#141517]">{label}</span>
                        <span className="block text-xs text-[#585B60] mt-0.5">{desc}</span>
                      </span>
                    </label>
                  ))}
                </div>

                {(paymentMethod === 'card_test' || paymentMethod === 'zarinpal_test') && (
                  <label className="flex items-center gap-2 text-xs text-[#585B60]">
                    <input
                      type="checkbox"
                      checked={simulateFailure}
                      onChange={(e) => setSimulateFailure(e.target.checked)}
                      className="accent-[#C8102E]"
                    />
                    <span>{t('Test failed-payment recovery path (no order created)', 'تست مسیر خطای پرداخت و بازیابی (بدون ثبت سفارش)')}</span>
                  </label>
                )}

                <div className="flex gap-3">
                  <button type="button" onClick={() => setStep(3)} className="px-5 py-2.5 text-xs border border-[#C9CBC6]">
                    {t('Back', 'بازگشت')}
                  </button>
                  <button
                    type="button"
                    disabled={paymentMethod === 'wallet_pending'}
                    onClick={() => setStep(5)}
                    className="px-6 py-2.5 text-xs font-medium bg-[#141517] text-white disabled:bg-[#C9CBC6]"
                  >
                    {t('Review order', 'بازبینی سفارش')}
                  </button>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl">{t('Review & Confirm', 'بازبینی نهایی')}</h2>
                <div className="divide-y divide-[#E2E3E0] border border-[#E2E3E0] text-xs">
                  <div className="p-4 flex justify-between gap-4">
                    <span className="text-[#585B60]">{t('Contact', 'تماس')}</span>
                    <span className="text-end">{customerName} · {customerEmail} · {phone}</span>
                  </div>
                  <div className="p-4 flex justify-between gap-4">
                    <span className="text-[#585B60]">{t('Ship to', 'مقصد')}</span>
                    <span className="text-end">
                      {address.line1}, {address.city}, {address.postalCode}, {address.country}
                    </span>
                  </div>
                  <div className="p-4 flex justify-between gap-4">
                    <span className="text-[#585B60]">{t('Method', 'ارسال')}</span>
                    <span>{locale === 'fa' ? SHIPPING_METHODS[shippingMethod].labelFa : SHIPPING_METHODS[shippingMethod].labelEn}</span>
                  </div>
                  <div className="p-4 flex justify-between gap-4">
                    <span className="text-[#585B60]">{t('Payment', 'پرداخت')}</span>
                    <span>{formatPaymentMethodLabel(paymentMethod, locale)}</span>
                  </div>
                </div>
                {error && (
                  <div className="p-4 border border-[#B42318]/40 bg-[#F7F7F5] text-xs text-[#B42318]">
                    {error}
                  </div>
                )}
                <div className="flex flex-wrap gap-3 items-center">
                  <button type="button" onClick={() => setStep(4)} className="px-5 py-3 text-xs border border-[#C9CBC6]">
                    {t('Back', 'بازگشت')}
                  </button>
                  <button
                    type="button"
                    disabled={placing || quote.hasOutOfStock}
                    onClick={() => void handlePlaceOrder()}
                    className="flex-1 py-3 px-6 text-sm font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] inline-flex items-center justify-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {placing
                        ? t('Verifying & reserving stock...', 'در حال تأیید و رزرو موجودی...')
                        : paymentMethod.endsWith('_test')
                        ? `${t('Confirm test order', 'تأیید سفارش آزمایشی')} · ${money(quote.totalCents)}`
                        : `${t('Place order', 'ثبت نهایی سفارش')} · ${money(quote.totalCents)}`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Summary */}
          <aside className="lg:col-span-5 bg-white border border-[#E2E3E0] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">{t('Items', 'اقلام سفارش')}</h2>
              {serverQuote && (
                <span className="text-[11px] text-[#135D3B]">{t('Server-verified', 'تأییدشده توسط سرور')}</span>
              )}
            </div>
            <div className="divide-y divide-[#E2E3E0] text-xs">
              {quote.lines.map((l) => (
                <div key={l.sku} className="py-3 flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#141517] truncate">
                      {locale === 'fa' ? l.titleFa : l.titleEn} × {num(l.quantity)}
                    </p>
                    <p className="text-[#585B60]">{locale === 'fa' ? l.variantLabelFa : l.variantLabelEn}</p>
                  </div>
                  <span className="font-mono-num shrink-0">{money(l.lineTotalCents)}</span>
                </div>
              ))}
            </div>
            <dl className="space-y-1.5 text-sm border-t border-[#E2E3E0] pt-4">
              <div className="flex justify-between text-[#585B60]">
                <dt>{t('Subtotal', 'جمع جزء')}</dt>
                <dd className="font-mono-num">{money(quote.subtotalCents)}</dd>
              </div>
              {quote.discountCents > 0 && (
                <div className="flex justify-between text-[#135D3B]">
                  <dt>
                    {t('Discount', 'تخفیف')}
                    {quote.couponApplied && (
                      <span className="ms-1.5 text-xs font-mono-num uppercase">({quote.couponApplied})</span>
                    )}
                  </dt>
                  <dd className="font-mono-num">−{money(quote.discountCents)}</dd>
                </div>
              )}
              {quote.discountCents === 0 && quote.couponApplied && (
                <div className="flex justify-between text-[#135D3B] text-xs">
                  <dt>
                    {t('Coupon', 'کد تخفیف')} <span className="font-mono-num uppercase">({quote.couponApplied})</span>
                  </dt>
                  <dd>{t('Free shipping', 'ارسال رایگان')}</dd>
                </div>
              )}
              {quote.giftWrapCents > 0 && (
                <div className="flex justify-between text-[#585B60]">
                  <dt>{t('Gift box', 'بسته‌بندی هدیه')}</dt>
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
              <div className="flex justify-between font-medium text-base pt-3 border-t border-[#E2E3E0]">
                <dt>{t('Total', 'مبلغ کل')}</dt>
                <dd className="font-mono-num">{money(quote.totalCents)}</dd>
              </div>
            </dl>
            {quote.couponError && (
              <p className="text-xs text-[#A61B2B] bg-[#A61B2B]/5 border border-[#A61B2B]/20 px-3 py-2">
                {formatCouponError(quote.couponError, locale)}
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
