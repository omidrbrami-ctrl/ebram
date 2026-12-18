import { useEffect, useState } from 'react';
import { Download, LogOut, Trash2 } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { OperationType, db, formatFriendlyFirestoreError, logFirestoreError } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CURRENCY_RATES, STAFF_ROLE_LABELS } from '../shared/catalog';
import { formatStatusLabel } from '../shared/commerce';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import type { Currency, Locale, Order, ShippingAddress, Subscription } from '../types/commerce';

type AccountTab =
  | 'overview'
  | 'orders'
  | 'addresses'
  | 'wishlist'
  | 'subscriptions'
  | 'loyalty'
  | 'recent'
  | 'profile'
  | 'security';

export function AccountPage({ initialTab = 'overview' }: { initialTab?: AccountTab }) {
  const { user, profile, isStaff, staffRole, signingIn, signInWithGoogle, signOut, updateProfileFields } = useAuth();
  const { locale, setLocale, currency, setCurrency, money, num, formatDate, t } = useI18n();
  const { products, wishlist, recentlyViewed, navigate, pushToast } = useStore();

  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [newAddr, setNewAddr] = useState<ShippingAddress>({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    city: '',
    postalCode: '',
    country: 'IR',
    isDefault: false,
  });

  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setMarketingOptIn(Boolean(profile.marketingOptIn));
    }
  }, [profile]);

  const loadAccountData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [oSnap, aSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('userId', '==', user.uid), limit(50))),
        getDocs(query(collection(db, 'users', user.uid, 'addresses'), limit(15))),
        getDocs(query(collection(db, 'subscriptions'), where('userId', '==', user.uid), limit(25))),
      ]);
      setOrders(
        oSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .sort((a, b) => b.orderNumber.localeCompare(a.orderNumber)),
      );
      setAddresses(aSnap.docs.slice(0, 15).map((d) => ({ id: d.id, ...(d.data() as ShippingAddress) })));
      setSubscriptions(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subscription, 'id'>) })));
    } catch (err) {
      console.error('Account data fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void loadAccountData();
    } else {
      setOrders([]);
      setAddresses([]);
      setSubscriptions([]);
      setReturnOrderId(null);
      setReturnReason('');
    }
  }, [user?.uid]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-6 py-24 text-center space-y-6">
        <SeoHead title={t('Account', 'حساب کاربری')} />
        <h1 className="font-display text-4xl text-[#141517]">{t('Client Account', 'حساب کاربری')}</h1>
        <p className="text-sm text-[#585B60] leading-relaxed">
          {t(
            'Sign in with Google to view orders, track shipments, manage addresses, subscriptions, support tickets, and export your personal data.',
            'برای مشاهده سفارش‌ها، پیگیری مرسوله، مدیریت نشانی‌ها، اشتراک‌ها و تیکت‌های پشتیبانی با حساب گوگل وارد شوید.',
          )}
        </p>
        <AuthErrorNotice className="text-start" />
        <button
          type="button"
          disabled={signingIn}
          onClick={() => void signInWithGoogle()}
          className="px-7 py-3.5 text-sm font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:opacity-60 transition-colors"
        >
          {signingIn ? t('Signing in...', 'در حال اتصال به گوگل...') : t('Continue with Google', 'ورود با حساب گوگل')}
        </button>
      </div>
    );
  }

  const wishedProducts = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const recentProducts = recentlyViewed
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfileFields({
        displayName: displayName.trim().slice(0, 120) || 'Customer',
        phone: phone.trim().slice(0, 32),
        locale,
        currency,
        marketingOptIn,
      });
      pushToast({ tone: 'ok', message: t('Profile updated.', 'مشخصات حساب ذخیره شد.') });
    } catch (err) {
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = newAddr.fullName.trim();
    const phoneClean = newAddr.phone.trim();
    const line1 = newAddr.line1.trim();
    const city = newAddr.city.trim();
    const postalCode = newAddr.postalCode.trim();
    if (fullName.length < 1 || phoneClean.length < 4 || line1.length < 2 || city.length < 1 || postalCode.length < 2) {
      pushToast({
        tone: 'danger',
        message: t('Please complete all address fields with valid details.', 'لطفاً تمام فیلدهای نشانی را به‌درستی و کامل وارد کنید.'),
      });
      return;
    }
    try {
      const payload = {
        label: newAddr.label.trim().slice(0, 60) || 'Address',
        fullName: fullName.slice(0, 120),
        phone: phoneClean.slice(0, 32),
        line1: line1.slice(0, 200),
        city: city.slice(0, 100),
        postalCode: postalCode.slice(0, 24),
        country: newAddr.country,
        isDefault: addresses.length === 0 || Boolean(newAddr.isDefault),
        updatedAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      const addrRef = doc(collection(db, 'users', user.uid, 'addresses'));
      batch.set(addrRef, payload);
      if (payload.isDefault) {
        for (const existing of addresses) {
          if (existing.id && existing.isDefault) {
            batch.update(doc(db, 'users', user.uid, 'addresses', existing.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      await batch.commit();
      setAddresses((prev) => [
        ...(payload.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev),
        { ...payload, id: addrRef.id },
      ]);
      setNewAddr({ label: 'Home', fullName: '', phone: '', line1: '', city: '', postalCode: '', country: 'IR', isDefault: false });
      pushToast({ tone: 'ok', message: t('Address saved.', 'نشانی ذخیره شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, `users/${user.uid}/addresses`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const removeAddress = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'addresses', id));
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `users/${user.uid}/addresses/${id}`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const submitOrderAction = async (order: Order, nextStatus: 'cancel_requested' | 'return_requested') => {
    try {
      const reasonClean = (returnReason.trim() || 'Requested by customer').slice(0, 500);
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        returnReason: reasonClean,
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus, returnReason: reasonClean } : o)),
      );
      setReturnOrderId(null);
      setReturnReason('');
      pushToast({ tone: 'ok', message: t('Request submitted for review.', 'درخواست شما برای بررسی ثبت شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const toggleSubStatus = async (sub: Subscription, status: Subscription['status']) => {
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), { status, updatedAt: serverTimestamp() });
      setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status } : s)));
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const createDemoCareSubscription = async () => {
    const kit = products.find((p) => p.subscriptionEligible && p.variants.length > 0);
    if (!kit || kit.variants.length === 0) return;
    const nextDate = new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);
    const price = kit.basePriceCents - Math.round((kit.basePriceCents * kit.subscriptionDiscountPct) / 100);
    try {
      const payload = {
        userId: user.uid,
        productId: kit.id,
        productTitle: kit.titleEn,
        variantLabel: kit.variants[0].labelEn,
        intervalDays: 60,
        priceCents: price,
        status: 'active' as const,
        nextBillingDate: nextDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'subscriptions'), payload);
      setSubscriptions((prev) => [{ ...payload, id: ref.id }, ...prev]);
      pushToast({ tone: 'ok', message: t('Subscription started (test billing — no live charge).', 'اشتراک ثبت شد (حالت آزمایشی).') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'subscriptions');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const exportMyData = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      profile,
      addresses,
      orders,
      subscriptions,
      wishlist,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arsenal-account-export-${user.uid.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<[AccountTab, string]> = [
    ['overview', t('Overview', 'نمای کلی')],
    ['orders', `${t('Orders', 'سفارش‌ها')} (${num(orders.length)})`],
    ['addresses', t('Addresses', 'نشانی‌ها')],
    ['wishlist', `${t('Saved Items', 'علاقه‌مندی‌ها')} (${num(wishedProducts.length)})`],
    ['subscriptions', t('Subscriptions', 'اشتراک‌ها')],
    ['loyalty', t('Loyalty & Credit', 'امتیاز و اعتبار')],
    ['recent', t('Recently Viewed', 'بازدیدهای اخیر')],
    ['profile', t('Profile & Preferences', 'پروفایل و تنظیمات')],
    ['security', t('Security & Privacy', 'امنیت و حریم خصوصی')],
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 pb-20">
      <SeoHead title={t('Account', 'حساب کاربری')} />

      <div className="pb-8 border-b border-[#E2E3E0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#585B60]">
            <span dir="ltr" className="inline-block">{user.email}</span>{' '}
            {isStaff && staffRole
              ? `· ${locale === 'fa' ? STAFF_ROLE_LABELS[staffRole]?.fa ?? staffRole : STAFF_ROLE_LABELS[staffRole]?.en ?? staffRole}`
              : ''}
          </p>
          <h1 className="font-display text-4xl text-[#141517] mt-1">
            {profile?.displayName || user.displayName || t('Account', 'حساب کاربری')}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {isStaff && (
            <button
              type="button"
              onClick={() => navigate('/console')}
              className="px-4 py-2 text-xs font-medium bg-[#C8102E] text-white"
            >
              {t('Open Operations Console', 'ورود به پنل مدیریت')}
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs border border-[#C9CBC6] hover:border-[#141517]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('Sign out', 'خروج')}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
        <aside className="lg:col-span-3 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2.5 text-start text-xs whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#141517] text-white font-medium'
                  : 'text-[#585B60] hover:bg-white hover:text-[#141517]'
              }`}
            >
              {label}
            </button>
          ))}
        </aside>

        <div className="lg:col-span-9 space-y-8">
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 md:grid-cols-4 border border-[#E2E3E0] bg-white divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-[#E2E3E0]">
                <div className="p-5">
                  <p className="text-xs text-[#585B60]">{t('Orders placed', 'تعداد سفارش‌ها')}</p>
                  <p className="font-mono-num text-2xl mt-2">{num(orders.length)}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#585B60]">{t('Loyalty points', 'امتیاز وفاداری')}</p>
                  <p className="font-mono-num text-2xl mt-2">{num(profile?.loyaltyPoints ?? 0)}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#585B60]">{t('Store credit', 'اعتبار حساب')}</p>
                  <p className="font-mono-num text-2xl mt-2">{money(profile?.storeCreditCents ?? 0)}</p>
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#585B60]">{t('Saved items', 'علاقه‌مندی‌ها')}</p>
                  <p className="font-mono-num text-2xl mt-2">{num(wishedProducts.length)}</p>
                </div>
              </div>
              <div className="bg-white border border-[#E2E3E0] p-6 space-y-3">
                <h2 className="font-display text-2xl">{t('Recent Orders', 'آخرین سفارش‌ها')}</h2>
                {loading ? (
                  <p className="text-xs text-[#585B60]">{t('Loading...', 'در حال بارگذاری...')}</p>
                ) : orders.length === 0 ? (
                  <p className="text-sm text-[#585B60]">
                    {t('You have not placed any orders yet.', 'هنوز سفارشی ثبت نکرده‌اید.')}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E3E0] text-xs">
                    {orders.slice(0, 4).map((o) => (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <p className="font-mono-num font-medium text-[#141517]">{o.orderNumber}</p>
                          <p className="text-[#585B60]">{formatDate(o.createdAt)} · {formatStatusLabel(o.status, locale)}</p>
                        </div>
                        <span className="font-mono-num">{money(o.totalCents)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <h2 className="font-display text-3xl">{t('Order History & Tracking', 'تاریخچه و پیگیری سفارش‌ها')}</h2>
              {orders.length === 0 ? (
                <div className="p-12 bg-white border border-[#E2E3E0] text-center text-sm text-[#585B60]">
                  {t('No orders recorded yet.', 'سفارشی ثبت نشده است.')}
                </div>
              ) : (
                orders.map((o) => (
                  <article key={o.id} className="bg-white border border-[#E2E3E0] p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E3E0] text-xs">
                      <div className="space-y-0.5">
                        <p className="font-mono-num text-sm font-medium text-[#141517]">
                          {o.orderNumber} {o.isTestMode ? `· ${t('Test Mode', 'حالت آزمایشی')}` : ''}
                        </p>
                        <p className="text-[#585B60]">
                          {formatDate(o.createdAt)} · {t('Payment', 'پرداخت')}: {formatStatusLabel(o.paymentStatus, locale)}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="font-medium text-[#C8102E]">{formatStatusLabel(o.status, locale)}</p>
                        <p className="font-mono-num text-sm text-[#141517]">{money(o.totalCents)}</p>
                      </div>
                    </div>
                    <div className="divide-y divide-[#E2E3E0] text-xs">
                      {o.items.map((item) => (
                        <div key={item.sku} className="py-2.5 flex justify-between gap-4">
                          <span>
                            {locale === 'fa' ? item.titleFa : item.titleEn} (
                            {locale === 'fa' ? item.variantLabelFa || item.variantLabelEn : item.variantLabelEn}) ×{' '}
                            {num(item.quantity)}
                          </span>
                          <span className="font-mono-num">{money(item.lineTotalCents)}</span>
                        </div>
                      ))}
                    </div>
                    {o.trackingCode && (
                      <p className="text-xs text-[#585B60]">
                        {t('Tracking code', 'کد رهگیری')}: <span className="font-mono-num text-[#141517]">{o.trackingCode}</span>
                      </p>
                    )}
                    {(o.status === 'pending_payment' || o.status === 'confirmed' || o.status === 'delivered') && (
                      <div className="pt-2">
                        {returnOrderId === o.id ? (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              value={returnReason}
                              onChange={(e) => setReturnReason(e.target.value)}
                              placeholder={t('Reason for request...', 'دلیل درخواست...')}
                              className="flex-1 px-3 py-2 text-xs border border-[#C9CBC6]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void submitOrderAction(
                                  o,
                                  o.status === 'delivered' ? 'return_requested' : 'cancel_requested',
                                )
                              }
                              className="px-4 py-2 text-xs bg-[#141517] text-white"
                            >
                              {t('Submit', 'ثبت')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReturnOrderId(null)}
                              className="px-3 py-2 text-xs border border-[#C9CBC6]"
                            >
                              {t('Cancel', 'انصراف')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReturnOrderId(o.id)}
                            className="text-xs text-[#585B60] underline underline-offset-4 hover:text-[#141517]"
                          >
                            {o.status === 'delivered'
                              ? t('Request return / refund', 'درخواست مرجوعی / استرداد')
                              : t('Request cancellation', 'درخواست لغو سفارش')}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <h2 className="font-display text-3xl">{t('Saved Addresses', 'نشانی‌های ذخیره‌شده')}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((a) => (
                  <div key={a.id} className="bg-white border border-[#E2E3E0] p-5 flex justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <p className="font-medium text-sm text-[#141517]">
                        {a.label} {a.isDefault ? `· ${t('Default', 'پیش‌فرض')}` : ''}
                      </p>
                      <p>{a.fullName}</p>
                      <p className="text-[#585B60]">{a.line1}</p>
                      <p className="text-[#585B60]">
                        {a.city}, {a.postalCode}, {a.country}
                      </p>
                      <p className="text-[#585B60] font-mono-num">{a.phone}</p>
                    </div>
                    {a.id && (
                      <button
                        type="button"
                        onClick={() => void removeAddress(a.id!)}
                        aria-label={t('Delete address', 'حذف')}
                        className="text-[#787C82] hover:text-[#B42318] self-start"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={addAddress} className="bg-white border border-[#E2E3E0] p-6 space-y-4 max-w-2xl">
                <h3 className="text-sm font-medium">{t('Add new address', 'افزودن نشانی جدید')}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <input required placeholder={t('Label (Home / Studio)', 'عنوان (خانه / دفتر)')} value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })} className="px-3 py-2 border border-[#C9CBC6]" />
                  <input required placeholder={t('Full name', 'نام گیرنده')} value={newAddr.fullName} onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })} className="px-3 py-2 border border-[#C9CBC6]" />
                  <input required minLength={4} maxLength={32} dir="ltr" placeholder={t('Phone', 'تلفن')} value={newAddr.phone} onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })} className="px-3 py-2 border border-[#C9CBC6]" />
                  <select value={newAddr.country} onChange={(e) => setNewAddr({ ...newAddr, country: e.target.value })} className="px-3 py-2 border border-[#C9CBC6] bg-white">
                    <option value="IR">{t('Iran (IR)', 'ایران')}</option>
                    <option value="US">{t('United States (US)', 'ایالات متحده')}</option>
                    <option value="AE">{t('UAE (AE)', 'امارات')}</option>
                    <option value="DE">{t('Germany (DE)', 'آلمان')}</option>
                    <option value="GB">{t('United Kingdom (GB)', 'بریتانیا')}</option>
                    <option value="FR">{t('France (FR)', 'فرانسه')}</option>
                    <option value="CA">{t('Canada (CA)', 'کانادا')}</option>
                    <option value="JP">{t('Japan (JP)', 'ژاپن')}</option>
                  </select>
                  <input required minLength={2} maxLength={200} placeholder={t('Street address', 'نشانی')} value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} className="sm:col-span-2 px-3 py-2 border border-[#C9CBC6]" />
                  <input required minLength={1} maxLength={100} placeholder={t('City', 'شهر')} value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} className="px-3 py-2 border border-[#C9CBC6]" />
                  <input required minLength={2} maxLength={24} dir="ltr" placeholder={t('Postal code', 'کد پستی')} value={newAddr.postalCode} onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })} className="px-3 py-2 border border-[#C9CBC6]" />
                </div>
                <button type="submit" className="px-5 py-2.5 text-xs font-medium bg-[#141517] text-white">
                  {t('Save address', 'ذخیره نشانی')}
                </button>
              </form>
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-6">
              <h2 className="font-display text-3xl">{t('Saved Items', 'فهرست علاقه‌مندی‌ها')}</h2>
              {wishedProducts.length === 0 ? (
                <p className="text-sm text-[#585B60]">{t('No saved items yet.', 'محصولی ذخیره نشده است.')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {wishedProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-3xl">{t('Subscriptions', 'اشتراک‌های دوره‌ای')}</h2>
                <button
                  type="button"
                  onClick={() => void createDemoCareSubscription()}
                  className="px-4 py-2 text-xs bg-[#141517] text-white"
                >
                  {t('Start Care Refill Plan', 'شروع اشتراک کیت مراقبت')}
                </button>
              </div>
              {subscriptions.length === 0 ? (
                <p className="text-sm text-[#585B60]">
                  {t('No active subscriptions. Eligible refills receive up to 15% savings.', 'اشتراک فعالی ندارید. بسته‌های شارژ مجدد تا ۱۵٪ تخفیف دارند.')}
                </p>
              ) : (
                <div className="divide-y divide-[#E2E3E0] bg-white border border-[#E2E3E0]">
                  {subscriptions.map((s) => (
                    <div key={s.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="text-sm font-medium text-[#141517]">{s.productTitle}</p>
                        <p className="text-[#585B60]">
                          {t(`Every ${s.intervalDays} days`, `هر ${num(s.intervalDays)} روز`)} · {money(s.priceCents)} ·{' '}
                          {t('Next', 'بعدی')}: {s.nextBillingDate} · {formatStatusLabel(s.status, locale)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {s.status === 'active' && (
                          <button type="button" onClick={() => void toggleSubStatus(s, 'paused')} className="px-3 py-1.5 border border-[#C9CBC6]">
                            {t('Pause', 'توقف موقت')}
                          </button>
                        )}
                        {s.status === 'paused' && (
                          <button type="button" onClick={() => void toggleSubStatus(s, 'active')} className="px-3 py-1.5 border border-[#141517]">
                            {t('Resume', 'ادامه')}
                          </button>
                        )}
                        {s.status !== 'cancelled' && (
                          <button type="button" onClick={() => void toggleSubStatus(s, 'cancelled')} className="px-3 py-1.5 text-[#B42318]">
                            {t('Cancel', 'لغو')}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'loyalty' && (
            <div className="bg-white border border-[#E2E3E0] p-6 space-y-4">
              <h2 className="font-display text-3xl">{t('Loyalty Points & Store Credit', 'امتیاز وفاداری و اعتبار')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                <div>
                  <p className="text-xs text-[#585B60]">{t('Verified points balance', 'موجودی امتیاز')}</p>
                  <p className="font-mono-num text-3xl mt-1">{num(profile?.loyaltyPoints ?? 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-[#585B60]">{t('Store credit', 'اعتبار فروشگاه')}</p>
                  <p className="font-mono-num text-3xl mt-1">{money(profile?.storeCreditCents ?? 0)}</p>
                </div>
              </div>
              <p className="text-xs text-[#585B60] leading-relaxed">
                {t(
                  'Balances are awarded and adjusted strictly by authorized administrators after verified order completion or approved refunds.',
                  'موجودی امتیاز و اعتبار پس از تکمیل سفارش یا تأیید استرداد، صرفاً توسط مدیران مجاز ثبت می‌شود.',
                )}
              </p>
            </div>
          )}

          {tab === 'recent' && (
            <div className="space-y-6">
              <h2 className="font-display text-3xl">{t('Recently Viewed', 'بازدیدهای اخیر')}</h2>
              {recentProducts.length === 0 ? (
                <p className="text-sm text-[#55585E]">{t('No recently viewed items yet.', 'هنوز محصولی مشاهده نشده است.')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {recentProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={saveProfile} className="bg-white border border-[#E2E3E0] p-6 space-y-4 max-w-xl">
              <h2 className="font-display text-3xl">{t('Profile & Preferences', 'پروفایل و ترجیحات')}</h2>
              <div>
                <label className="block text-xs text-[#585B60] mb-1">{t('Display name', 'نام نمایشی')}</label>
                <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-[#C9CBC6]" />
              </div>
              <div>
                <label className="block text-xs text-[#585B60] mb-1">{t('Phone', 'تلفن')}</label>
                <input dir="ltr" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-[#C9CBC6]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#585B60] mb-1">{t('Language', 'زبان')}</label>
                  <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)} className="w-full px-3 py-2 text-sm border border-[#C9CBC6] bg-white">
                    <option value="en">English (LTR)</option>
                    <option value="fa">فارسی (RTL)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#585B60] mb-1">{t('Currency', 'ارز')}</label>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="w-full px-3 py-2 text-sm border border-[#C9CBC6] bg-white">
                    {(Object.keys(CURRENCY_RATES) as Currency[]).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#585B60]">
                <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} className="accent-[#C8102E]" />
                <span>{t('Receive curated release dispatches', 'دریافت ایمیل‌های معرفی آثار جدید')}</span>
              </label>
              <button type="submit" className="px-6 py-2.5 text-xs font-medium bg-[#141517] text-white">
                {t('Save changes', 'ذخیره تغییرات')}
              </button>
            </form>
          )}

          {tab === 'security' && (
            <div className="bg-white border border-[#E2E3E0] p-6 space-y-6 max-w-2xl text-sm">
              <h2 className="font-display text-3xl">{t('Security & Privacy', 'امنیت و حریم خصوصی')}</h2>
              <div className="space-y-1">
                <p className="font-medium">{t('Authentication provider', 'روش احراز هویت')}</p>
                <p className="text-xs text-[#585B60]">
                  Google Sign-In · {t('Email verified', 'ایمیل تأییدشده')}: {user.emailVerified ? t('Yes', 'بله') : t('No', 'خیر')} · UID:{' '}
                  <span dir="ltr" className="font-mono-num inline-block">{user.uid.slice(0, 12)}…</span>
                </p>
              </div>
              <div className="space-y-1 pt-4 border-t border-[#E2E3E0]">
                <p className="font-medium">{t('Two-factor authentication', 'احراز هویت دومرحله‌ای')}</p>
                <p className="text-xs text-[#585B60]">
                  {t(
                    'Managed through your Google account security settings. In-app SMS/TOTP enrollment is pending Firebase Identity Platform upgrade.',
                    'از طریق تنظیمات امنیتی حساب گوگل شما مدیریت می‌شود.',
                  )}
                </p>
              </div>
              <div className="pt-4 border-t border-[#E2E3E0] flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={exportMyData}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs border border-[#141517]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('Export my data (JSON)', 'خروجی اطلاعات حساب (JSON)')}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await updateProfileFields({ deletionRequestedAt: new Date().toISOString() });
                      pushToast({ message: t('Account deletion request recorded for compliance review.', 'درخواست حذف حساب ثبت شد.') });
                    } catch (err) {
                      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
                    }
                  }}
                  className="px-4 py-2.5 text-xs border border-[#B42318] text-[#B42318]"
                >
                  {profile?.deletionRequestedAt
                    ? t('Deletion request pending', 'درخواست حذف در انتظار بررسی')
                    : t('Request account deletion', 'درخواست حذف حساب کاربری')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
