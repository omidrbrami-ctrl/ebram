import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { OperationType, db, formatFriendlyFirestoreError, logFirestoreError } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { SeoHead } from '../components/SeoHead';
import { formatStatusLabel } from '../shared/commerce';
import type { VendorApplication, VendorOrder } from '../types/commerce';

export function VendorPortalPage() {
  const { user, signInWithGoogle } = useAuth();
  const { locale, money, num, formatDate, t } = useI18n();
  const { vendors, products, pushToast } = useStore();

  const [myApps, setMyApps] = useState<VendorApplication[]>([]);
  const [vendorOrders, setVendorOrders] = useState<VendorOrder[]>([]);
  const [studioName, setStudioName] = useState('');
  const [country, setCountry] = useState('IR');
  const [categoryFocus, setCategoryFocus] = useState('jerseys');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const myVendor = user ? vendors.find((v) => v.ownerUid === user.uid) : undefined;
  const activeVendors = vendors.filter((v) => v.status === 'active');

  useEffect(() => {
    if (!user) {
      setMyApps([]);
      setVendorOrders([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const appSnap = await getDocs(
          query(collection(db, 'vendorApplications'), where('applicantUid', '==', user.uid), limit(10)),
        );
        if (!active) return;
        setMyApps(appSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorApplication, 'id'>) })));
        if (myVendor) {
          const voSnap = await getDocs(
            query(collection(db, 'vendorOrders'), where('vendorOwnerUid', '==', user.uid), limit(50)),
          );
          if (!active) return;
          setVendorOrders(voSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorOrder, 'id'>) })));
        } else {
          setVendorOrders([]);
        }
      } catch {
        // ignore if no docs
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.uid, myVendor?.id]);

  const submitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    const cleanStudio = studioName.trim();
    if (cleanStudio.length < 2) {
      pushToast({
        tone: 'danger',
        message: t('Please enter a studio or brand name (at least 2 characters).', 'نام استودیو یا برند باید حداقل ۲ حرف باشد.'),
      });
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        applicantUid: user.uid,
        applicantEmail: user.email,
        studioName: cleanStudio.slice(0, 120),
        country,
        categoryFocus,
        notes: notes.trim().slice(0, 1200),
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'vendorApplications'), payload);
      setMyApps((prev) => [{ ...payload, id: ref.id }, ...prev]);
      setStudioName('');
      setNotes('');
      pushToast({ tone: 'ok', message: t('Vendor application submitted for review.', 'درخواست همکاری استودیو ثبت شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'vendorApplications');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    } finally {
      setSubmitting(false);
    }
  };

  const advanceAllocation = async (vo: VendorOrder, next: 'packed' | 'shipped') => {
    try {
      await updateDoc(doc(db, 'vendorOrders', vo.id), { status: next, updatedAt: serverTimestamp() });
      setVendorOrders((prev) => prev.map((x) => (x.id === vo.id ? { ...x, status: next } : x)));
      const nextLabel = formatStatusLabel(next, locale);
      pushToast({ tone: 'ok', message: t(`Allocation marked ${nextLabel}.`, `وضعیت تخصیص به «${nextLabel}» تغییر کرد.`) });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `vendorOrders/${vo.id}`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  };

  const totalGross = vendorOrders.reduce((s, v) => s + v.grossCents, 0);
  const totalNet = vendorOrders.reduce((s, v) => s + v.netPayoutCents, 0);
  const totalComm = vendorOrders.reduce((s, v) => s + v.commissionCents, 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 pb-20 space-y-16">
      <SeoHead title={t('Studios & Marketplace', 'استودیوها و همکاران')} />

      <div className="pb-8 border-b border-[#E3E3DF] max-w-2xl space-y-3">
        <p className="text-xs font-medium text-[#C8102E]">{t('Partner Network', 'شبکه همکاران')}</p>
        <h1 className="font-display text-4xl md:text-5xl font-bold uppercase text-[#111214]">
          {t('Design Studios & Labs', 'استودیوها و کارگاه‌های تولید')}
        </h1>
        <p className="text-sm text-[#585B60] leading-relaxed">
          {t(
            'Verified partner workshops share strict data isolation: each studio accesses only its own products, scoped order allocations, and commission settlements.',
            'کارگاه‌های همکار تأییدشده در محیطی کاملاً ایزوله به محصولات، سفارش‌های تخصیص‌یافته و گزارش تسویه خود دسترسی دارند.',
          )}
        </p>
      </div>

      {/* Directory */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {activeVendors.map((v) => {
          const count = products.filter((p) => p.vendorId === v.id).length;
          return (
            <article key={v.id} className="bg-white border border-[#E2E3E0] p-6 space-y-3">
              <div className="text-xs text-[#585B60]">
                {[v.city, v.country].filter(Boolean).join(', ')} · {v.verified ? t('Verified', 'تأییدشده') : t('Partner', 'همکار')}
              </div>
              <h2 className="font-display text-2xl text-[#141517]">
                {locale === 'fa' ? v.nameFa : v.nameEn}
              </h2>
              <p className="text-xs text-[#585B60] leading-relaxed">
                {locale === 'fa' ? v.bioFa : v.bioEn}
              </p>
              <p className="text-xs font-mono-num text-[#141517] pt-2">
                {num(count)} {t('active products', 'محصول فعال')}
              </p>
            </article>
          );
        })}
      </section>

      {/* Authenticated Vendor Dashboard */}
      {myVendor && (
        <section className="pt-10 border-t border-[#E2E3E0] space-y-6">
          <h2 className="font-display text-3xl">
            {t('Your Studio Dashboard', 'داشبورد استودیوی شما')} — {locale === 'fa' ? myVendor.nameFa : myVendor.nameEn}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 border border-[#E2E3E0] bg-white divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#E2E3E0]">
            <div className="p-5">
              <p className="text-xs text-[#585B60]">{t('Commission rate', 'نرخ کمیسیون')}</p>
              <p className="font-mono-num text-2xl mt-1">{myVendor.commissionRatePct}%</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#585B60]">{t('Gross sales (measured)', 'فروش ناخالص')}</p>
              <p className="font-mono-num text-2xl mt-1">{money(totalGross)}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#585B60]">{t('Platform fee', 'کارمزد پلتفرم')}</p>
              <p className="font-mono-num text-2xl mt-1">{money(totalComm)}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#585B60]">{t('Net payout', 'خالص قابل تسویه')}</p>
              <p className="font-mono-num text-2xl mt-1">{money(totalNet)}</p>
            </div>
          </div>
          <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[#E2E3E0] text-[#585B60]">
                <tr>
                  <th className="p-3 text-start font-medium">{t('Order', 'سفارش')}</th>
                  <th className="p-3 text-start font-medium">{t('Date', 'تاریخ')}</th>
                  <th className="p-3 text-start font-medium">{t('Status', 'وضعیت')}</th>
                  <th className="p-3 text-end font-medium">{t('Net payout', 'خالص')}</th>
                  <th className="p-3 text-end font-medium">{t('Action', 'عملیات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E3E0]">
                {vendorOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#585B60]">
                      {t('No allocated orders yet.', 'هنوز سفارشی به استودیوی شما تخصیص نیافته است.')}
                    </td>
                  </tr>
                ) : (
                  vendorOrders.map((vo) => (
                    <tr key={vo.id}>
                      <td className="p-3 font-mono-num">{vo.orderNumber}</td>
                      <td className="p-3">{formatDate(vo.createdAt)}</td>
                      <td className="p-3">{formatStatusLabel(vo.status, locale)}</td>
                      <td className="p-3 text-end font-mono-num">{money(vo.netPayoutCents)}</td>
                      <td className="p-3 text-end">
                        {vo.status === 'allocated' && (
                          <button type="button" onClick={() => void advanceAllocation(vo, 'packed')} className="underline">
                            {t('Mark packed', 'بسته‌بندی شد')}
                          </button>
                        )}
                        {vo.status === 'packed' && (
                          <button type="button" onClick={() => void advanceAllocation(vo, 'shipped')} className="underline">
                            {t('Mark shipped', 'ارسال شد')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Application Form */}
      <section className="pt-10 border-t border-[#E2E3E0] grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-3xl">{t('Apply as a Partner Atelier', 'درخواست همکاری به‌عنوان فروشنده')}</h2>
          <p className="text-sm text-[#585B60] leading-relaxed">
            {t(
              'Standard marketplace commission is 12% of net item value, configurable per studio. Applications are reviewed by store administrators.',
              'نرخ استاندارد کمیسیون بازارگاه ۱۲٪ از مبلغ خالص کالا است و برای هر استودیو قابل تنظیم است.',
            )}
          </p>
          {myApps.length > 0 && (
            <div className="pt-4 space-y-2">
              <p className="text-xs font-medium">{t('Your applications', 'درخواست‌های شما')}</p>
              {myApps.map((a) => (
                <div key={a.id} className="p-3 bg-white border border-[#E2E3E0] text-xs flex justify-between">
                  <span>{a.studioName}</span>
                  <span className="font-medium text-[#C8102E]">{formatStatusLabel(a.status, locale)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="lg:col-span-7">
          {!user ? (
            <div className="bg-white border border-[#E2E3E0] p-8 space-y-4">
              <p className="text-sm text-[#585B60]">
                {t('Sign in with Google to submit a vendor onboarding application.', 'برای ثبت درخواست فروشندگی با حساب گوگل وارد شوید.')}
              </p>
              <AuthErrorNotice />
              <button type="button" onClick={() => void signInWithGoogle()} className="px-6 py-3 text-xs font-medium bg-[#141517] text-white">
                {t('Sign in with Google', 'ورود با گوگل')}
              </button>
            </div>
          ) : (
            <form onSubmit={submitApplication} className="bg-white border border-[#E2E3E0] p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <input required minLength={2} placeholder={t('Studio / Brand name', 'نام استودیو یا برند')} value={studioName} onChange={(e) => setStudioName(e.target.value)} className="px-3.5 py-2.5 border border-[#C9CBC6]" />
                <select value={country} onChange={(e) => setCountry(e.target.value)} className="px-3.5 py-2.5 border border-[#C9CBC6] bg-white">
                  <option value="IR">{t('Iran (IR)', 'ایران')}</option>
                  <option value="AE">{t('UAE (AE)', 'امارات')}</option>
                  <option value="CH">{t('Switzerland (CH)', 'سوئیس')}</option>
                  <option value="DE">{t('Germany (DE)', 'آلمان')}</option>
                  <option value="IT">{t('Italy (IT)', 'ایتالیا')}</option>
                  <option value="JP">{t('Japan (JP)', 'ژاپن')}</option>
                  <option value="US">{t('United States (US)', 'ایالات متحده')}</option>
                </select>
                <select value={categoryFocus} onChange={(e) => setCategoryFocus(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-[#C9CBC6] bg-white">
                  <option value="jerseys">{t('Jerseys & Kits', 'پیراهن و کیت')}</option>
                  <option value="footwear">{t('Footwear & Boots', 'کفش و استوک')}</option>
                  <option value="outerwear">{t('Outerwear', 'کاپشن و گرمکن')}</option>
                  <option value="streetwear">{t('Streetwear & Tops', 'استریت‌ویر و هودی')}</option>
                  <option value="accessories">{t('Care & Accessories', 'مراقبت و اکسسوری')}</option>
                </select>
                <textarea rows={4} placeholder={t('Describe your craft, materials, batch capacity, and portfolio link...', 'درباره کارگاه، متریال، ظرفیت تولید و لینک نمونه کار بنویسید...')} value={notes} onChange={(e) => setNotes(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 border border-[#C9CBC6]" />
              </div>
              <button type="submit" disabled={submitting} className="px-6 py-3 text-xs font-medium bg-[#141517] text-white disabled:bg-[#C9CBC6]">
                {submitting ? t('Submitting...', 'در حال ارسال...') : t('Submit application', 'ارسال درخواست')}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
