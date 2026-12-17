import React, { useState } from 'react';
import { Menu, MessageSquare, Phone, Search, X } from 'lucide-react';
import { useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CATEGORIES, CREATOR_INFO, CURRENCY_RATES } from '../shared/catalog';
import type { Currency } from '../types/commerce';
import { AiConcierge } from './AiConcierge';
import { CartDrawer } from './CartDrawer';
import { QuickViewModal } from './QuickViewModal';
import { SearchModal } from './SearchModal';

export function Layout({ children }: { children: React.ReactNode }) {
  const { isStaff } = useAuth();
  const { locale, setLocale, currency, setCurrency, t, num } = useI18n();
  const {
    path,
    navigate,
    cms,
    cartCount,
    setCartOpen,
    setSearchOpen,
    setConciergeOpen,
    toasts,
    dismissToast,
  } = useStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isConsole = path.startsWith('/console');

  // Strict 5 concise single-line nav links
  const navLinks = [
    { to: '/shop', label: t('Shop', 'فروشگاه'), hasMega: true },
    { to: '/vendors', label: t('Studios', 'استودیوها') },
    { to: '/support', label: t('Support', 'پشتیبانی') },
    { to: '/account', label: t('Account', 'حساب کاربری') },
    ...(isStaff
      ? [{ to: '/console', label: t('Console', 'مدیریت') }]
      : [{ to: '/compare', label: t('Compare', 'مقایسه') }]),
  ];

  const handleLink = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMegaOpen(false);
    setMobileMenuOpen(false);
    navigate(to);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F6] text-[#111214]">
      {/* Slim dismissible announcement & utility bar (<= 36px) */}
      {!isConsole && cms.announcementEnabled && !bannerDismissed && (
        <div className="bg-[#111214] text-[#F8F8F6] text-xs h-9 px-4 md:px-8 flex items-center justify-between gap-4 border-b border-[#C8102E]/40">
          <p className="truncate">{locale === 'fa' ? cms.announcementFa : cms.announcementEn}</p>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-[#D8DAD7] hover:text-white whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{t('Search', 'جستجو')}</span>
            </button>
            <button
              type="button"
              onClick={() => setConciergeOpen(true)}
              className="hidden md:inline-flex items-center gap-1.5 text-[#D8DAD7] hover:text-white whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t('Stylist', 'دستیار')}</span>
            </button>
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
              className="text-[#D8DAD7] hover:text-white whitespace-nowrap"
              aria-label={t('Switch to Persian', 'تغییر زبان به انگلیسی')}
            >
              {locale === 'en' ? 'فارسی' : 'EN'}
            </button>
            <select
              aria-label={t('Currency', 'ارز')}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="bg-transparent text-[#D8DAD7] hover:text-white text-xs focus:outline-none cursor-pointer"
            >
              {(Object.keys(CURRENCY_RATES) as Currency[]).map((c) => (
                <option key={c} value={c} className="text-[#111214] bg-white">
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label={t('Dismiss announcement', 'بستن اعلان')}
              className="text-[#A4A8AE] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Strict 3-zone Top Bar Contract (single row, gap-8) */}
      {!isConsole && (
        <header
          className="sticky top-0 z-40 bg-[#F8F8F6]/95 backdrop-blur-sm border-b border-[#E3E3DF]"
          onMouseLeave={() => setMegaOpen(false)}
        >
          <div className="max-w-[1440px] mx-auto h-16 px-4 md:px-8 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element brand wordmark */}
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="font-display text-2xl md:text-[28px] font-bold tracking-[0.06em] uppercase text-[#111214] hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0"
            >
              {t('ARSENAL', 'آرسنال')}
            </a>

            {/* Zone 2: 5 concise single-line text nav links */}
            <nav
              aria-label={t('Primary navigation', 'منوی اصلی')}
              className="hidden md:flex items-center gap-7 text-sm text-[#55585E]"
            >
              {navLinks.map((item) => {
                const active = path === item.to || (item.to !== '/' && path.startsWith(item.to));
                return (
                  <a
                    key={item.to}
                    href={item.to}
                    onMouseEnter={() => setMegaOpen(Boolean(item.hasMega))}
                    onFocus={() => item.hasMega && setMegaOpen(true)}
                    onClick={(e) => handleLink(e, item.to)}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                      active
                        ? 'text-[#111214] border-[#C8102E] font-medium'
                        : 'border-transparent hover:text-[#111214] hover:border-[#C9CBC6]'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary action (plus mobile menu icon strictly on < md) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t('Open menu', 'باز کردن منو')}
                className="md:hidden w-10 h-10 flex items-center justify-center text-[#111214]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="px-4 py-2 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E] transition-colors whitespace-nowrap shrink-0 font-mono-num"
              >
                {t('Bag', 'سبد')} · {num(cartCount)}
              </button>
            </div>
          </div>

          {/* Editorial Mega Menu for Shop */}
          {megaOpen && (
            <div className="hidden md:block border-t border-[#E3E3DF] bg-white">
              <div className="max-w-[1440px] mx-auto px-8 py-8 grid grid-cols-5 gap-8">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setMegaOpen(false);
                      navigate(`/shop?category=${cat.id}`);
                    }}
                    className="text-start space-y-1.5 group"
                  >
                    <p className="text-sm font-medium text-[#111214] group-hover:text-[#C8102E] transition-colors">
                      {locale === 'fa' ? cat.labelFa : cat.labelEn}
                    </p>
                    <p className="text-xs text-[#55585E] leading-relaxed">
                      {locale === 'fa' ? cat.descFa : cat.descEn}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-[#111214]/45" onClick={() => setMobileMenuOpen(false)} />
          <nav className="relative z-10 w-80 max-w-[85vw] bg-white h-full p-6 flex flex-col justify-between border-e border-[#E3E3DF]">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-bold tracking-[0.06em] uppercase text-[#C8102E]">
                  {t('ARSENAL', 'آرسنال')}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={t('Close menu', 'بستن منو')}
                  className="w-10 h-10 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-col divide-y divide-[#E3E3DF]">
                {navLinks.map((item) => (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={(e) => handleLink(e, item.to)}
                    className="py-3.5 text-base text-[#111214] font-medium"
                  >
                    {item.label}
                  </a>
                ))}
                {isStaff && (
                  <a
                    href="/compare"
                    onClick={(e) => handleLink(e, '/compare')}
                    className="py-3.5 text-base text-[#55585E]"
                  >
                    {t('Compare', 'مقایسه')}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setSearchOpen(true);
                  }}
                  className="py-3.5 text-start text-base text-[#55585E]"
                >
                  {t('Search catalog', 'جستجو در فروشگاه')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConciergeOpen(true);
                  }}
                  className="py-3.5 text-start text-base text-[#55585E]"
                >
                  {t('Styling concierge', 'دستیار هوشمند خرید')}
                </button>
              </div>
            </div>
            <div className="space-y-4 pt-4 border-t border-[#E3E3DF]">
              <div className="text-xs text-[#55585E] space-y-1">
                <p className="font-medium text-[#111214]">
                  {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                </p>
                <a href={CREATOR_INFO.phoneHref} dir="ltr" className="inline-flex items-center gap-1.5 text-[#C8102E] font-mono-num">
                  <Phone className="w-3 h-3" />
                  {CREATOR_INFO.phone}
                </a>
              </div>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
                  className="px-3 py-2 border border-[#E3E3DF]"
                >
                  {locale === 'en' ? 'فارسی (RTL)' : 'English (LTR)'}
                </button>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="px-3 py-2 border border-[#E3E3DF] bg-white"
                >
                  {(Object.keys(CURRENCY_RATES) as Currency[]).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </nav>
        </div>
      )}

      {/* Main viewport */}
      <main className="flex-1">{children}</main>

      {/* Rich Editorial Footer */}
      {!isConsole && (
        <footer className="bg-[#111214] text-[#F8F8F6] border-t border-[#C8102E] mt-20">
          <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-16 grid grid-cols-1 md:grid-cols-4 gap-12">
            <div className="space-y-3">
              <p className="font-display text-3xl font-bold tracking-[0.06em] uppercase text-white">
                {t('ARSENAL', 'آرسنال')}
              </p>
              <p className="text-xs text-[#A9ADB4] leading-relaxed max-w-xs">
                {t(
                  'Modern Arsenal apparel and footwear flagship — matchday jerseys, full-grain leather runners, football boots, outerwear, and heavyweight fleece. Dispatched from Tehran, North London, and Dubai.',
                  'فروشگاه مدرن پوشاک و کفش آرسنال — پیراهن‌های خانگی و دوم، کتانی‌های چرمی لوکس، استوک فوتبال، کاپشن آنتم و هودی‌های سنگین‌وزن. ارسال از تهران، لندن و دبی.',
                )}
              </p>
              <div className="pt-2 flex items-center gap-4 text-xs text-[#D1D4D9]">
                <button
                  type="button"
                  onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
                  className="underline underline-offset-4 hover:text-[#C8102E] transition-colors"
                >
                  {locale === 'en' ? 'نسخه فارسی' : 'English'}
                </button>
                <button
                  type="button"
                  onClick={() => setConciergeOpen(true)}
                  className="underline underline-offset-4 hover:text-[#C8102E] transition-colors"
                >
                  {t('Ask Stylist', 'دستیار خرید')}
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="underline underline-offset-4 hover:text-[#C8102E] transition-colors"
                >
                  {t('Search', 'جستجو')}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-medium text-white">{t('Departments', 'دسته‌بندی‌ها')}</h3>
              <ul className="space-y-2 text-xs text-[#A9ADB4]">
                {CATEGORIES.map((c) => (
                  <li key={c.id}>
                    <a
                      href={`/shop?category=${c.id}`}
                      onClick={(e) => handleLink(e, `/shop?category=${c.id}`)}
                      className="hover:text-white transition-colors"
                    >
                      {locale === 'fa' ? c.labelFa : c.labelEn}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-medium text-white">{t('Client Services', 'خدمات مشتریان')}</h3>
              <ul className="space-y-2 text-xs text-[#A9ADB4]">
                <li>
                  <a href="/account" onClick={(e) => handleLink(e, '/account')} className="hover:text-white transition-colors">
                    {t('Account & Orders', 'حساب کاربری و سفارش‌ها')}
                  </a>
                </li>
                <li>
                  <a href="/cart" onClick={(e) => handleLink(e, '/cart')} className="hover:text-white transition-colors">
                    {t('Shopping Bag', 'سبد خرید')}
                  </a>
                </li>
                <li>
                  <a href="/compare" onClick={(e) => handleLink(e, '/compare')} className="hover:text-white transition-colors">
                    {t('Compare Styles', 'مقایسه محصولات')}
                  </a>
                </li>
                <li>
                  <a href="/support" onClick={(e) => handleLink(e, '/support')} className="hover:text-white transition-colors">
                    {t('Help Center & Exchanges', 'پشتیبانی و تعویض سایز')}
                  </a>
                </li>
                <li>
                  <a href="/vendors" onClick={(e) => handleLink(e, '/vendors')} className="hover:text-white transition-colors">
                    {t('Studios & Partner Apply', 'استودیوها و درخواست همکاری')}
                  </a>
                </li>
                <li>
                  <a href="/console" onClick={(e) => handleLink(e, '/console')} className="hover:text-white transition-colors">
                    {t('Operations Console', 'پنل مدیریت عملیات')}
                  </a>
                </li>
              </ul>
            </div>

            {/* Creator & Portfolio Contact Block */}
            <div className="space-y-3 border border-white/12 p-5 bg-white/[0.03]">
              <p className="text-[11px] text-[#C8102E] font-medium">
                {t('Portfolio & Resume Project', 'پروژه نمونه‌کار و رزومه')}
              </p>
              <div className="space-y-1">
                <p className="text-xs text-[#A9ADB4]">{t('Designed & Built by', 'طراحی و توسعه توسط')}</p>
                <p className="text-sm font-medium text-white">
                  {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                </p>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1">
                <p className="text-[11px] text-[#A9ADB4]">{t('Direct Contact', 'شماره تماس مستقیم')}</p>
                <a
                  href={CREATOR_INFO.phoneHref}
                  dir="ltr"
                  className="inline-flex items-center gap-2 text-sm font-mono-num text-white hover:text-[#C8102E] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#C8102E]" />
                  <span>{CREATOR_INFO.phone}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10">
            <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8D929A]">
              <p>
                © {new Date().getFullYear()} {t('Arsenal Store', 'فروشگاه آرسنال')} ·{' '}
                {t(`By ${CREATOR_INFO.nameEn}`, `ساخته‌شده توسط ${CREATOR_INFO.nameFa}`)}
              </p>
              <p>
                {t(
                  'Catalog prices reference USD; online payment gateways run in safe test mode until merchant keys are configured.',
                  'قیمت‌ها بر پایه دلار مرجع هستند؛ درگاه‌های آنلاین تا زمان اتصال کلید پذیرنده در حالت آزمایشی ایمن فعال‌اند.',
                )}
              </p>
            </div>
          </div>
        </footer>
      )}

      {/* Global overlays */}
      <CartDrawer />
      <QuickViewModal />
      <SearchModal />
      <AiConcierge />

      {/* Toast stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 start-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-4 px-4 py-3 text-xs border bg-white ${
              toast.tone === 'danger'
                ? 'border-[#B42318] text-[#B42318]'
                : toast.tone === 'ok'
                ? 'border-[#135D3B] text-[#135D3B]'
                : 'border-[#111214] text-[#111214]'
            }`}
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                  className="font-medium underline underline-offset-2"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t('Dismiss', 'بستن')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
