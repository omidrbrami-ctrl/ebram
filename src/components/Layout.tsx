import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Copy, Menu, MessageSquare, Phone, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CATEGORIES, CATEGORY_IMAGES, CREATOR_INFO, CURRENCY_RATES } from '../shared/catalog';
import type { Currency } from '../types/commerce';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  ScrollProgressRule,
  useBodyScrollLock,
  useEscapeKey,
} from './MotionPrimitives';
import { toWebpUrl } from './ProductVisual';

const AiConcierge = lazy(() => import('./AiConcierge').then((m) => ({ default: m.AiConcierge })));
const CartDrawer = lazy(() => import('./CartDrawer').then((m) => ({ default: m.CartDrawer })));
const QuickViewModal = lazy(() =>
  import('./QuickViewModal').then((m) => ({ default: m.QuickViewModal })),
);
const SearchModal = lazy(() => import('./SearchModal').then((m) => ({ default: m.SearchModal })));

export function Layout({ children }: { children: React.ReactNode }) {
  const { isStaff } = useAuth();
  const { locale, isRtl, setLocale, currency, setCurrency, t, num } = useI18n();
  const {
    path,
    navigate,
    cms,
    cartCount,
    cartOpen,
    searchOpen,
    conciergeOpen,
    quickViewProductId,
    setCartOpen,
    setSearchOpen,
    setConciergeOpen,
    setCouponCode,
    pushToast,
    toasts,
    dismissToast,
  } = useStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showTopBtn, setShowTopBtn] = useState(false);
  const [mountedCart, setMountedCart] = useState(false);
  const [mountedQuickView, setMountedQuickView] = useState(false);
  const [mountedSearch, setMountedSearch] = useState(false);
  const [mountedConcierge, setMountedConcierge] = useState(false);

  useEffect(() => {
    if (cartOpen) setMountedCart(true);
  }, [cartOpen]);
  useEffect(() => {
    if (quickViewProductId) setMountedQuickView(true);
  }, [quickViewProductId]);
  useEffect(() => {
    if (searchOpen) setMountedSearch(true);
  }, [searchOpen]);
  useEffect(() => {
    if (conciergeOpen) setMountedConcierge(true);
  }, [conciergeOpen]);

  const isConsole = path.startsWith('/console');
  const isHome = path === '/' || path === '';
  const DirArrow = isRtl ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      setShowTopBtn(y > 560);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (isConsole) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isConsole, searchOpen, setSearchOpen]);

  useEscapeKey(megaOpen || mobileMenuOpen, () => {
    setMegaOpen(false);
    setMobileMenuOpen(false);
  });

  useBodyScrollLock(
    mobileMenuOpen || cartOpen || conciergeOpen || searchOpen || Boolean(quickViewProductId),
  );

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
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      setMegaOpen(false);
      setMobileMenuOpen(false);
      return;
    }
    e.preventDefault();
    setMegaOpen(false);
    setMobileMenuOpen(false);
    navigate(to);
  };

  return (
    <div
      className={`min-h-screen flex flex-col text-[#111214] ${
        isConsole ? 'bg-[#F8F8F6]' : 'site-backdrop relative'
      }`}
    >
      {!isConsole && (
        <div
          aria-hidden="true"
          className="paper-grain fixed inset-0 pointer-events-none z-0 opacity-90"
        />
      )}
      {/* Slim dismissible announcement & utility bar (<= 36px, non-sticky) */}
      {!isConsole && cms.announcementEnabled && !bannerDismissed && (
        <div className="bg-[#060708] text-[#D8DCE3] text-xs h-9 px-4 md:px-8 flex items-center justify-between gap-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <p className="truncate">{locale === 'fa' ? cms.announcementFa : cms.announcementEn}</p>
            {cms.announcementCode && (
              <button
                type="button"
                onClick={() => {
                  const code = cms.announcementCode?.trim().toUpperCase() ?? '';
                  if (!code) return;
                  void navigator.clipboard?.writeText(code).catch(() => undefined);
                  void setCouponCode(code);
                  pushToast({
                    tone: 'ok',
                    message: t(
                      `Code ${code} copied & applied to your bag.`,
                      `کد ${code} کپی و روی سبد خرید شما اعمال شد.`,
                    ),
                  });
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 border border-white/25 hover:border-[#C8102E] hover:bg-[#C8102E] text-white font-mono-num text-[11px] shrink-0 transition-colors cursor-pointer"
                title={t('Copy and apply promo code', 'کپی و اعمال کد تخفیف')}
              >
                <span>{cms.announcementCode}</span>
                <Copy className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-[#C5C9D1] hover:text-white transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{t('Search', 'جستجو')}</span>
            </button>
            <button
              type="button"
              onClick={() => setConciergeOpen(true)}
              className="hidden md:inline-flex items-center gap-1.5 text-[#C5C9D1] hover:text-white transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t('Stylist', 'دستیار')}</span>
            </button>
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
              className="text-[#C5C9D1] hover:text-white transition-colors whitespace-nowrap font-medium"
              aria-label={t('Switch to Persian', 'تغییر زبان به انگلیسی')}
            >
              {locale === 'en' ? 'فارسی' : 'EN'}
            </button>
            <select
              aria-label={t('Currency', 'ارز')}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="bg-transparent text-[#C5C9D1] hover:text-white text-xs focus:outline-none cursor-pointer"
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
              className="text-[#969BA5] hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Strict 3-zone Obsidian Top Bar Contract (single row, gap-8) */}
      {!isConsole && (
        <header
          className={`sticky top-0 z-40 transition-colors duration-200 border-b ${
            scrolled
              ? 'bg-[#0A0B0D]/95 backdrop-blur-md border-white/15'
              : 'bg-[#0A0B0D] border-white/10'
          }`}
          onMouseLeave={() => setMegaOpen(false)}
        >
          <div className="max-w-[1440px] mx-auto h-14 md:h-16 px-4 md:px-8 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element brand wordmark */}
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="font-display text-2xl md:text-[28px] font-bold tracking-[0.08em] uppercase text-white hover:text-[#F0566F] transition-colors whitespace-nowrap shrink-0"
            >
              {t('ARSENAL', 'آرسنال')}
            </a>

            {/* Zone 2: 5 concise single-line text nav links with shared sliding underline */}
            <nav
              aria-label={t('Primary navigation', 'منوی اصلی')}
              className="hidden md:flex items-center gap-7 text-sm text-[#B4B8C0]"
            >
              {navLinks.map((item) => {
                const active = path === item.to || (item.to !== '/' && path.startsWith(item.to));
                return (
                  <a
                    key={item.to}
                    href={item.to}
                    onMouseEnter={() => setMegaOpen(Boolean(item.hasMega))}
                    onFocus={() => setMegaOpen(Boolean(item.hasMega))}
                    onClick={(e) => handleLink(e, item.to)}
                    className={`relative py-2 whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'text-white font-medium' : 'hover:text-white'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="nav-active-rule"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C8102E]"
                      />
                    )}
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
                className="md:hidden w-10 h-10 flex items-center justify-center text-white"
              >
                <Menu className="w-5 h-5" />
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setCartOpen(true)}
                className="btn-sheen px-4 py-2 text-xs font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] transition-colors whitespace-nowrap shrink-0 font-mono-num inline-flex items-center gap-1.5"
              >
                <span>{t('Bag', 'سبد')}</span>
                <span aria-hidden="true">·</span>
                <motion.span
                  key={cartCount}
                  initial={{ scale: 1.35, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_SNAPPY}
                  className="inline-block min-w-[1ch] text-center"
                >
                  {num(cartCount)}
                </motion.span>
              </motion.button>
            </div>
          </div>

          {/* Razor-thin scroll progress hairline anchored cleanly to bottom edge */}
          <ScrollProgressRule />

          {/* Animated Editorial Mega Menu for Shop */}
          <AnimatePresence>
            {megaOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="hidden md:block border-t border-white/10 bg-[#0E1014]/98 backdrop-blur-md text-white shadow-2xl"
              >
                <div className="max-w-[1440px] mx-auto px-8 py-8 grid grid-cols-5 gap-6">
                  {CATEGORIES.map((cat, idx) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setMegaOpen(false);
                        navigate(`/shop?category=${cat.id}`);
                      }}
                      className="text-start space-y-3 group"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden border border-white/10 bg-[#15181E]">
                        <picture className="block w-full h-full">
                          {toWebpUrl(CATEGORY_IMAGES[cat.id]) && (
                            <source srcSet={toWebpUrl(CATEGORY_IMAGES[cat.id])!} type="image/webp" />
                          )}
                          <img
                            src={CATEGORY_IMAGES[cat.id]}
                            alt={locale === 'fa' ? cat.labelFa : cat.labelEn}
                            width={960}
                            height={717}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                          />
                        </picture>
                        <span
                          aria-hidden="true"
                          className="absolute top-0 inset-x-0 h-[2px] bg-[#C8102E] origin-left rtl:origin-right scale-x-0 group-hover:scale-x-100 transition-transform duration-300"
                        />
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-mono-num text-[#8F95A0]">
                          {locale === 'fa' ? `۰${num(idx + 1)}` : `0${idx + 1}`}
                        </p>
                        <p className="text-sm font-medium text-white group-hover:text-[#F0566F] transition-colors flex items-center justify-between gap-2">
                          <span>{locale === 'fa' ? cat.labelFa : cat.labelEn}</span>
                          <DirArrow className="w-3.5 h-3.5 opacity-0 -translate-x-1 rtl:translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200" />
                        </p>
                        <p className="text-xs text-[#9EA3AE] leading-relaxed line-clamp-2">
                          {locale === 'fa' ? cat.descFa : cat.descEn}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>
      )}

      {/* Animated RTL/LTR-aware Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.nav
              initial={{ x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '100%' : '-100%' }}
              transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
              className="relative z-10 w-80 max-w-[86vw] bg-[#0A0B0D] text-white h-full p-6 flex flex-col justify-between border-e border-white/10"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-bold tracking-[0.08em] uppercase text-white">
                    {t('ARSENAL', 'آرسنال')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label={t('Close menu', 'بستن منو')}
                    className="w-10 h-10 flex items-center justify-center text-[#B4B8C0] hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex flex-col divide-y divide-white/10">
                  {navLinks.map((item) => (
                    <a
                      key={item.to}
                      href={item.to}
                      onClick={(e) => handleLink(e, item.to)}
                      className="py-3.5 text-base text-white font-medium hover:text-[#F0566F] transition-colors flex items-center justify-between"
                    >
                      <span>{item.label}</span>
                      <DirArrow className="w-4 h-4 text-[#7E8490]" />
                    </a>
                  ))}
                  {isStaff && (
                    <a
                      href="/compare"
                      onClick={(e) => handleLink(e, '/compare')}
                      className="py-3.5 text-base text-[#C5C9D1]"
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
                    className="py-3.5 text-start text-base text-[#C5C9D1] hover:text-white flex items-center gap-2.5"
                  >
                    <Search className="w-4 h-4 text-[#F0566F]" />
                    <span>{t('Search catalog', 'جستجو در فروشگاه')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setConciergeOpen(true);
                    }}
                    className="py-3.5 text-start text-base text-[#C5C9D1] hover:text-white flex items-center gap-2.5"
                  >
                    <MessageSquare className="w-4 h-4 text-[#F0566F]" />
                    <span>{t('Styling concierge', 'دستیار هوشمند خرید')}</span>
                  </button>
                </div>
              </div>
              <div className="space-y-4 pt-4 border-t border-white/10">
                <div className="text-xs text-[#9EA3AE] space-y-1">
                  <p className="font-medium text-white">
                    {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                  </p>
                  <a
                    href={CREATOR_INFO.phoneHref}
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 text-[#F0566F] font-mono-num"
                  >
                    <Phone className="w-3 h-3" />
                    {CREATOR_INFO.phone}
                  </a>
                </div>
                <div className="flex items-center justify-between text-xs gap-2">
                  <button
                    type="button"
                    onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
                    className="flex-1 px-3 py-2 border border-white/15 text-white hover:border-white/40 transition-colors"
                  >
                    {locale === 'en' ? 'فارسی (RTL)' : 'English (LTR)'}
                  </button>
                  <select
                    aria-label={t('Currency', 'ارز')}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="px-3 py-2 border border-white/15 bg-[#121418] text-white"
                  >
                    {(Object.keys(CURRENCY_RATES) as Currency[]).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>

      {/* Main viewport */}
      <main className="relative z-[1] flex-1">{children}</main>

      {/* Architectural Obsidian Footer */}
      {!isConsole && (
        <footer
          className={`cv-auto obsidian-stage relative z-[1] text-[#F8F8F6] border-t border-white/10 overflow-hidden ${
            isHome ? 'mt-0' : 'mt-20'
          }`}
        >
          <div aria-hidden="true" className="absolute inset-0 bg-grid-dark opacity-70 pointer-events-none" />
          <div aria-hidden="true" className="absolute inset-0 editorial-grain pointer-events-none" />
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-56 bg-[radial-gradient(58%_100%_at_50%_0%,rgba(200,16,46,0.18)_0%,transparent_72%)] pointer-events-none" />
          <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#C8102E] to-transparent pointer-events-none" />

          <div className="relative z-10 max-w-[1440px] mx-auto border-x border-white/10">
            <div className="px-5 sm:px-8 lg:px-10 py-16 grid grid-cols-1 md:grid-cols-4 gap-12">
              <div className="space-y-3">
                <p className="font-display text-3xl font-bold tracking-[0.08em] uppercase text-white">
                  {t('ARSENAL', 'آرسنال')}
                </p>
                <p className="text-xs text-[#A4A9B3] leading-relaxed max-w-xs">
                  {t(
                    'Modern Arsenal apparel and footwear flagship — matchday jerseys, full-grain leather runners, football boots, outerwear, and heavyweight fleece. Dispatched from Tehran, North London, and Dubai.',
                    'فروشگاه مدرن پوشاک و کفش آرسنال — پیراهن‌های خانگی و دوم، کتانی‌های چرمی لوکس، استوک فوتبال، کاپشن آنتم و هودی‌های سنگین‌وزن. ارسال از تهران، لندن و دبی.',
                  )}
                </p>
                <div className="pt-2 flex items-center gap-4 text-xs text-[#D1D4D9]">
                  <button
                    type="button"
                    onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
                    className="underline underline-offset-4 hover:text-[#F0566F] transition-colors"
                  >
                    {locale === 'en' ? 'نسخه فارسی' : 'English'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConciergeOpen(true)}
                    className="underline underline-offset-4 hover:text-[#F0566F] transition-colors"
                  >
                    {t('Ask Stylist', 'دستیار خرید')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="underline underline-offset-4 hover:text-[#F0566F] transition-colors"
                  >
                    {t('Search', 'جستجو')}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-medium text-white">{t('Departments', 'دسته‌بندی‌ها')}</h3>
                <ul className="space-y-2 text-xs text-[#A4A9B3]">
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
                <ul className="space-y-2 text-xs text-[#A4A9B3]">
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
              <div className="corner-tick space-y-3 border border-white/15 p-5 bg-[#121418]/90">
                <p className="text-[11px] text-[#F0566F] font-medium">
                  {t('Portfolio & Resume Project', 'پروژه نمونه‌کار و رزومه')}
                </p>
                <div className="space-y-1">
                  <p className="text-xs text-[#A4A9B3]">{t('Designed & Built by', 'طراحی و توسعه توسط')}</p>
                  <p className="text-sm font-semibold text-white">
                    {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                  </p>
                </div>
                <div className="pt-2 border-t border-white/10 space-y-1">
                  <p className="text-[11px] text-[#A4A9B3]">{t('Direct Contact', 'شماره تماس مستقیم')}</p>
                  <a
                    href={CREATOR_INFO.phoneHref}
                    dir="ltr"
                    className="inline-flex items-center gap-2 text-sm font-mono-num text-white hover:text-[#F0566F] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#F0566F]" />
                    <span>{CREATOR_INFO.phone}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Standalone monumental editorial wordmark band */}
            <div className="border-t border-white/10 px-5 sm:px-8 lg:px-10 py-6 sm:py-8 overflow-hidden select-none">
              <div className="flex items-end justify-between gap-6">
                <p
                  dir="ltr"
                  className="font-display text-[clamp(3.6rem,13vw,11.5rem)] font-bold uppercase leading-[0.82] tracking-[-0.02em] text-white/90"
                >
                  ARSENAL<span className="text-[#C8102E]">.</span>
                </p>
                <div className="hidden md:flex flex-col items-end gap-1 pb-2 text-xs text-[#9EA3AE] shrink-0">
                  <span className="font-mono-num text-white/80">TEHRAN · LONDON · DUBAI</span>
                  <span>{t('Flagship Sportswear & Footwear', 'فروشگاه مدرن پوشاک و کفش')}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 px-5 sm:px-8 lg:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8D929A]">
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

      {/* Smooth Back-to-Top button */}
      <AnimatePresence>
        {!isConsole && showTopBtn && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('Back to top', 'بازگشت به بالا')}
            className="fixed bottom-20 lg:bottom-6 end-5 z-30 w-10 h-10 bg-[#0A0B0D] text-white border border-white/20 hover:bg-[#C8102E] hover:border-[#C8102E] flex items-center justify-center shadow-lg transition-colors"
          >
            <ArrowUp className="w-4 h-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Global animated overlays (loaded lazily on first use) */}
      <Suspense fallback={null}>
        {mountedCart && <CartDrawer />}
        {mountedQuickView && <QuickViewModal />}
        {mountedSearch && <SearchModal />}
        {mountedConcierge && <AiConcierge />}
      </Suspense>

      {/* Animated Toast stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 start-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className={`pointer-events-auto flex items-center justify-between gap-4 px-4 py-3 text-xs border shadow-lg ${
                toast.tone === 'danger'
                  ? 'bg-[#111214] border-[#F0566F] text-white'
                  : toast.tone === 'ok'
                  ? 'bg-[#111214] border-[#2E9E6B] text-white'
                  : 'bg-[#111214] border-white/20 text-white'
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
                    className="font-medium underline underline-offset-2 text-[#F0566F]"
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label={t('Dismiss', 'بستن')}
                  className="text-[#A4A9B3] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
