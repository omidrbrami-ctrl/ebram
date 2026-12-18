import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  MessageSquare,
  Phone,
  Plus,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import {
  ATELIER_EDITORIAL_URL,
  CATEGORIES,
  CATEGORY_IMAGES,
  CREATOR_INFO,
  HERO_IMAGE_URL,
} from '../shared/catalog';
import type { CategoryId, CmsHomepageData, InventoryRecord, Product } from '../types/commerce';
import {
  AnimatedNumber,
  EASE_OUT_EXPO,
  KineticMarquee,
  MagneticButton,
  MaskText,
  ParallaxMedia,
  Reveal,
  SPRING_SNAPPY,
  SpotlightBox,
} from '../components/MotionPrimitives';
import { ProductCard } from '../components/ProductCard';
import { ProductVisual, toWebpUrl } from '../components/ProductVisual';
import { SeoHead } from '../components/SeoHead';

const SPOTLIGHT_IDS = [
  'ars-f03-court-low',
  'ars-o02-storm-parka',
  'ars-j03-marble-third',
  'ars-f01-highbury-runner',
];

const KIT_BUNDLE_IDS = [
  'ars-j03-marble-third',
  'ars-o02-storm-parka',
  'ars-s02-tapered-trouser',
  'ars-f03-court-low',
];

interface HeroSlide {
  id: string;
  image: string;
  tagEn: string;
  tagFa: string;
  titleEn: string;
  titleFa: string;
  to: string;
}

function HeroSection({
  cms,
  locale,
  isRtl,
  totalSkuCount,
  onNavigate,
  onOpenSearch,
  onOpenConcierge,
  t,
}: {
  cms: CmsHomepageData;
  locale: 'en' | 'fa';
  isRtl: boolean;
  totalSkuCount: number;
  onNavigate: (to: string) => void;
  onOpenSearch: () => void;
  onOpenConcierge: () => void;
  t: (en: string, fa: string) => string;
}) {
  const heroRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const hasSwitchedRef = useRef(false);

  const slides: HeroSlide[] = useMemo(
    () => [
      {
        id: 'flagship',
        image: HERO_IMAGE_URL,
        tagEn: 'Flagship Edit · Season 26',
        tagFa: 'ویرایش اصلی · فصل ۲۶',
        titleEn: 'Matchday Knit, Leather & Heavyweight Fleece',
        titleFa: 'بافت فنی مسابقه، چرم طبیعی و دورس سنگین',
        to: '/shop',
      },
      {
        id: 'court',
        image: '/src/assets/images/arsenal_court_sneaker_1797613212031.jpg',
        tagEn: 'Highbury Footwear Lab',
        tagFa: 'کارگاه کفش هایبوری',
        titleEn: 'F-03 Charcoal Suede Court Low',
        titleFa: 'کتانی جیر و چرم کورت هایبوری F-03',
        to: '/product/ars-f03-court-low',
      },
      {
        id: 'parka',
        image: '/src/assets/images/arsenal_storm_shell_1797613212853.jpg',
        tagEn: 'All-Weather Shell',
        tagFa: 'کاپشن ضدآب سه‌لایه',
        titleEn: 'O-02 Storm Seam-Sealed Parka',
        titleFa: 'کاپشن بارانی ضدآب آرسنال O-02',
        to: '/product/ars-o02-storm-parka',
      },
      {
        id: 'third',
        image: '/src/assets/images/arsenal_third_jersey_1797613211598.jpg',
        tagEn: 'Highbury Terrace Edit',
        tagFa: 'ویرایش تراس هایبوری',
        titleEn: 'J-03 Marble Heritage Third Jersey',
        titleFa: 'پیراهن سوم کرم و سبز زمردی J-03',
        to: '/product/ars-j03-marble-third',
      },
    ],
    [],
  );

  useEffect(() => {
    if (reduced || paused) return;
    const timer = window.setInterval(() => {
      hasSwitchedRef.current = true;
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [reduced, paused, slides.length]);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroImgY = useTransform(scrollYProgress, [0, 1], ['-3%', '8%']);
  const heroImgScale = useTransform(scrollYProgress, [0, 1], [1.06, 1.15]);
  const DirArrow = isRtl ? ArrowLeft : ArrowRight;
  const activeSlide = slides[slideIdx];

  return (
    <section
      ref={heroRef}
      className="obsidian-stage relative text-[#F8F8F6] overflow-hidden border-b border-white/10"
    >
      <div aria-hidden="true" className="absolute inset-0 bg-grid-dark pointer-events-none" />
      <div aria-hidden="true" className="absolute inset-0 hero-atmosphere pointer-events-none" />
      <div aria-hidden="true" className="absolute inset-0 editorial-grain pointer-events-none" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

      <div className="relative z-10 max-w-[1440px] mx-auto border-x border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Monumental editorial copy column */}
          <div className="lg:col-span-5 px-5 sm:px-8 lg:px-11 py-12 sm:py-16 lg:py-20 flex flex-col justify-between gap-12 border-b lg:border-b-0 lg:border-e border-white/10">
            <div className="space-y-7">
              <motion.p
                initial={reduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                className="text-xs font-medium text-[#F0566F] tracking-[0.14em] uppercase"
              >
                {t('North London · Tehran · Season 26', 'شمال لندن · تهران · کلکسیون فصل ۲۶')}
              </motion.p>

              <MaskText onMount delay={0.05}>
                <h1
                  className={`font-display text-[clamp(2.85rem,5.2vw,5.25rem)] font-bold text-white text-balance ${
                    locale === 'fa' ? 'leading-[1.15]' : 'leading-[0.94] tracking-[-0.015em] uppercase'
                  }`}
                >
                  {locale === 'fa' ? cms.heroTitleFa : cms.heroTitleEn}
                </h1>
              </MaskText>

              <motion.p
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.58, delay: 0.16, ease: EASE_OUT_EXPO }}
                className="text-sm md:text-base text-[#B8BCC4] leading-relaxed max-w-md"
              >
                {locale === 'fa' ? cms.heroSubtitleFa : cms.heroSubtitleEn}
              </motion.p>

              <motion.div
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.24, ease: EASE_OUT_EXPO }}
                className="pt-2 flex flex-wrap items-center gap-3"
              >
                <MagneticButton>
                  <button
                    type="button"
                    onClick={() => onNavigate('/shop')}
                    className="btn-sheen group inline-flex items-center gap-2.5 px-7 py-4 text-sm font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] transition-colors whitespace-nowrap"
                  >
                    <span>{locale === 'fa' ? cms.heroCtaFa : cms.heroCtaEn}</span>
                    <DirArrow className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                  </button>
                </MagneticButton>

                <button
                  type="button"
                  onClick={onOpenConcierge}
                  className="inline-flex items-center gap-2 px-5 py-4 text-sm font-medium border border-white/22 text-white hover:border-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4 text-[#F0566F]" />
                  <span>{t('Ask Stylist', 'دستیار خرید')}</span>
                </button>
              </motion.div>
            </div>

            <motion.div
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.34, ease: EASE_OUT_EXPO }}
            >
              <button
                type="button"
                onClick={onOpenSearch}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-xs text-[#A9ADB6] bg-white/[0.035] hover:bg-white/[0.075] border border-white/14 hover:border-white/30 hover:text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Search className="w-4 h-4 shrink-0 text-[#F0566F]" />
                  <span className="truncate">
                    {t(
                      'Search jerseys, leather runners, boots, or SKU...',
                      'جستجوی پیراهن، کتانی چرمی، استوک یا کد کالا...',
                    )}
                  </span>
                </span>
                <kbd
                  dir="ltr"
                  className="font-mono-num text-[10px] text-[#B4B8C0] border border-white/18 bg-white/[0.05] px-1.5 py-0.5 hidden sm:inline shrink-0"
                >
                  ⌘K
                </kbd>
              </button>
            </motion.div>
          </div>

          {/* Cinematic 4-slide interactive stage */}
          <div className="lg:col-span-7 p-4 sm:p-6 lg:p-8 flex items-stretch">
            <SpotlightBox
              tone="dark"
              className="corner-tick w-full relative min-h-[380px] sm:min-h-[480px] lg:min-h-[620px] bg-[#121418] border border-white/15 overflow-hidden"
            >
              <div
                className="absolute inset-0"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeSlide.id}
                    initial={
                      reduced || !hasSwitchedRef.current ? false : { opacity: 0.25, scale: 1.06 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduced ? undefined : { opacity: 0.15 }}
                    transition={{ duration: 0.72, ease: EASE_OUT_EXPO }}
                    className="absolute inset-0 cursor-pointer"
                    onClick={() => onNavigate(activeSlide.to)}
                  >
                    <motion.picture
                      style={reduced ? undefined : { y: heroImgY, scale: heroImgScale }}
                      className="block w-full h-full will-change-transform"
                    >
                      {toWebpUrl(activeSlide.image) && (
                        <source srcSet={toWebpUrl(activeSlide.image)!} type="image/webp" />
                      )}
                      <img
                        src={activeSlide.image}
                        width={1376}
                        height={768}
                        loading="eager"
                        decoding={slideIdx === 0 ? 'sync' : 'async'}
                        fetchPriority={slideIdx === 0 ? 'high' : 'auto'}
                        alt={locale === 'fa' ? activeSlide.titleFa : activeSlide.titleEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    </motion.picture>
                  </motion.div>
                </AnimatePresence>

                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0A0B0D]/92 via-[#0A0B0D]/42 to-transparent pointer-events-none z-[1]"
                />

                <div className="absolute inset-x-5 sm:inset-x-8 bottom-5 sm:bottom-7 z-10 space-y-5">
                  <div className="flex items-end justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono-num text-[#F0566F] tracking-wide uppercase">
                        {locale === 'fa' ? activeSlide.tagFa : activeSlide.tagEn}
                      </p>
                      <p className="text-base sm:text-xl font-semibold text-white">
                        {locale === 'fa' ? activeSlide.titleFa : activeSlide.titleEn}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(activeSlide.to)}
                      className="group hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-white border-b border-white/45 hover:border-[#C8102E] pb-0.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{t('Explore', 'مشاهده')}</span>
                      <DirArrow className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                    </button>
                  </div>

                  {/* Animated 4-slide progress selector */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {slides.map((s, idx) => {
                      const active = idx === slideIdx;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            hasSwitchedRef.current = true;
                            setSlideIdx(idx);
                          }}
                          aria-label={locale === 'fa' ? s.titleFa : s.titleEn}
                          className="group py-1.5 text-start space-y-1.5"
                        >
                          <div className="h-[2px] w-full bg-white/22 overflow-hidden">
                            {active ? (
                              <motion.div
                                key={`${slideIdx}-${paused}`}
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{
                                  duration: reduced || paused ? 0 : 6.2,
                                  ease: 'linear',
                                }}
                                className="h-full w-full bg-[#C8102E] origin-left rtl:origin-right"
                              />
                            ) : (
                              <div className="h-full w-0 group-hover:w-full bg-white/55 transition-all duration-300" />
                            )}
                          </div>
                          <span
                            className={`hidden sm:block text-[10px] font-mono-num truncate transition-colors ${
                              active ? 'text-white' : 'text-white/50 group-hover:text-white/80'
                            }`}
                          >
                            0{idx + 1} · {locale === 'fa' ? s.titleFa : s.titleEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </SpotlightBox>
          </div>
        </div>

        {/* 4-column animated architectural KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-white/10 bg-white/[0.018]">
          {[
            {
              value: totalSkuCount,
              prefix: '',
              suffix: '+',
              labelEn: 'Sizes & SKU variants',
              labelFa: 'تنوع سایز و رنگ فعال',
            },
            {
              value: 30,
              prefix: '',
              suffix: locale === 'fa' ? ' روز' : ' days',
              labelEn: 'Size exchange & returns',
              labelFa: 'ضمانت تعویض سایز',
            },
            {
              value: 3,
              prefix: '',
              suffix: locale === 'fa' ? ' مرکز' : ' hubs',
              labelEn: 'Tehran · London · Dubai',
              labelFa: 'تهران · لندن · دبی',
            },
            {
              value: 200,
              prefix: locale === 'fa' ? '' : '$',
              suffix: locale === 'fa' ? '$+' : '+',
              labelEn: 'Free tracked shipping',
              labelFa: 'ارسال رایگان با رهگیری',
            },
          ].map((stat, idx) => (
            <SpotlightBox
              key={stat.labelEn}
              tone="dark"
              className={`px-5 sm:px-8 py-7 border-white/10 ${idx % 2 === 1 ? 'border-s' : ''} ${
                idx >= 2 ? 'border-t lg:border-t-0 lg:border-s' : ''
              }`}
            >
              <p className="relative z-10 text-2xl sm:text-3xl font-semibold text-white">
                <AnimatedNumber
                  value={stat.value}
                  locale={locale}
                  prefix={stat.prefix}
                  suffix={stat.suffix}
                />
              </p>
              <p className="relative z-10 text-xs text-[#9EA3AE] mt-1.5">
                {locale === 'fa' ? stat.labelFa : stat.labelEn}
              </p>
            </SpotlightBox>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Interactive "Complete the Kit" 1-click bundle builder backed strictly by real
 * catalog products and the real 5% volume discount rule (>= 3 units).
 */
function CompleteKitBuilder({
  products,
  inventoryBySku,
  locale,
  money,
  num,
  t,
  onAddKit,
  onNavigate,
}: {
  products: Product[];
  inventoryBySku: Record<string, InventoryRecord>;
  locale: 'en' | 'fa';
  money: (cents: number) => string;
  num: (n: number) => string;
  t: (en: string, fa: string) => string;
  onAddKit: (items: Array<{ product: Product; variantIdx: number }>) => void;
  onNavigate: (to: string) => void;
}) {
  const getStock = (v: Product['variants'][number]) =>
    inventoryBySku[v.sku]?.availableStock ?? v.defaultStock;

  const findDefaultIdx = (p: Product) => {
    const preferred = Math.min(1, p.variants.length - 1);
    if (p.variants[preferred] && getStock(p.variants[preferred]) > 0) return preferred;
    const firstInStock = p.variants.findIndex((v) => getStock(v) > 0);
    return firstInStock >= 0 ? firstInStock : preferred;
  };

  const kitProducts = useMemo(
    () =>
      KIT_BUNDLE_IDS.map((id) => products.find((p) => p.id === id)).filter(
        (p): p is Product => Boolean(p && p.variants.length > 0),
      ),
    [products],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() => KIT_BUNDLE_IDS.slice(0, 3));
  const [sizeById, setSizeById] = useState<Record<string, number>>({});

  if (kitProducts.length < 2) return null;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const chosen = kitProducts
    .filter((p) => selectedIds.includes(p.id))
    .map((product) => ({
      product,
      variantIdx: sizeById[product.id] ?? findDefaultIdx(product),
    }))
    .filter(({ product, variantIdx }) => {
      const v = product.variants[variantIdx] ?? product.variants[0];
      return Boolean(v && getStock(v) > 0);
    });

  const subtotalCents = chosen.reduce(
    (sum, entry) => sum + (entry.product.variants[entry.variantIdx]?.priceCents ?? entry.product.basePriceCents),
    0,
  );
  const qualifiesVolume = chosen.length >= 3;
  const discountCents = qualifiesVolume ? Math.round(subtotalCents * 0.05) : 0;
  const finalCents = subtotalCents - discountCents;

  return (
    <section className="cv-auto bg-linen-surface relative border-b border-[#E0E0DA] overflow-x-clip">
      <div aria-hidden="true" className="absolute inset-0 bg-grid-light opacity-55 pointer-events-none" />
      <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#E0E0DA] px-4 sm:px-8 lg:px-10 py-18 md:py-26">
        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-10 border-b border-[#E3E3DF]">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#C8102E] tracking-[0.12em] uppercase">
              {t('04. Matchday Edit', '۰۴. ست کامل آرسنال')}
            </p>
            <h2
              className={`font-display text-4xl md:text-6xl font-bold text-[#111214] ${
                locale === 'fa' ? '' : 'uppercase leading-[0.95]'
              }`}
            >
              {t('Build Your Complete Kit.', 'ست کامل خود را بسازید.')}
            </h2>
          </div>
          <p className="text-sm text-[#55585E] max-w-md leading-relaxed">
            {t(
              'Pair the marble third jersey, storm parka, tailored trouser, and suede court low. Select any 3+ pieces to unlock the automatic 5% volume privilege.',
              'پیراهن سوم کرم، کاپشن ضدآب طوفان، شلوار فیت و کتانی جیر کورت را با هم ترکیب کنید. با انتخاب ۳ قطعه یا بیشتر، ۵٪ تخفیف تعدادی به‌صورت خودکار اعمال می‌شود.',
            )}
          </p>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-10 items-start">
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {kitProducts.map((p) => {
              const isSelected = selectedIds.includes(p.id);
              const vIdx = sizeById[p.id] ?? findDefaultIdx(p);
              const variant = p.variants[vIdx] ?? p.variants[0];
              const variantStock = getStock(variant);
              const title = locale === 'fa' ? p.titleFa : p.titleEn;

              return (
                <div
                  key={p.id}
                  className={`bg-white border transition-colors p-4 flex gap-4 ${
                    isSelected ? 'border-[#111214]' : 'border-[#E3E3DF] opacity-75 hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(`/product/${p.slug}`)}
                    className="w-24 sm:w-28 shrink-0 border border-[#E3E3DF] overflow-hidden bg-[#EFEFEE]"
                  >
                    <ProductVisual
                      imageUrl={variant.imageUrl ?? p.imageUrl}
                      plateKey={p.plateKey}
                      alt={title}
                      aspectClass="aspect-square"
                      className="hover:[&_img]:scale-105"
                    />
                  </button>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/product/${p.slug}`)}
                          className="text-start text-sm font-semibold text-[#111214] hover:text-[#C8102E] transition-colors line-clamp-1"
                        >
                          {title}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItem(p.id)}
                          aria-pressed={isSelected}
                          aria-label={isSelected ? t('Remove from kit', 'حذف از ست') : t('Include in kit', 'افزودن به ست')}
                          className={`w-6 h-6 shrink-0 border flex items-center justify-center transition-colors ${
                            isSelected
                              ? 'bg-[#C8102E] border-[#C8102E] text-white'
                              : 'border-[#C9CBC6] bg-white text-transparent hover:border-[#111214]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs font-mono-num text-[#55585E] mt-0.5">
                        {money(variant.priceCents)}
                        {variantStock <= 0 && (
                          <span className="ms-2 text-[#B42318]">{t('Sold out', 'ناموجود')}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1" dir="ltr">
                      {p.variants.slice(0, 5).map((v, idx) => {
                        const out = getStock(v) <= 0;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={out}
                            onClick={() => {
                              if (out) return;
                              setSizeById((prev) => ({ ...prev, [p.id]: idx }));
                              if (!isSelected) setSelectedIds((prev) => [...prev, p.id]);
                            }}
                            className={`px-2 py-0.5 text-[11px] font-mono-num border transition-colors ${
                              out
                                ? 'border-[#E3E3DF] text-[#B4B6BA] line-through cursor-not-allowed'
                                : idx === vIdx && isSelected
                                ? 'bg-[#111214] border-[#111214] text-white'
                                : 'border-[#E3E3DF] text-[#55585E] hover:border-[#111214]'
                            }`}
                          >
                            {v.size.replace(/^EU\s+/i, '')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Kit Summary */}
          <SpotlightBox
            tone="dark"
            className="lg:col-span-4 bg-[#0A0B0D] text-white border border-white/15 p-6 sm:p-8 space-y-6 lg:sticky lg:top-24"
          >
            <div className="relative z-10 space-y-1 border-b border-white/10 pb-4">
              <p className="text-[11px] font-mono-num text-[#F0566F] uppercase">
                {t(`${num(chosen.length)} pieces selected`, `${num(chosen.length)} قطعه انتخاب‌شده`)}
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                {t('Kit Summary', 'خلاصه ست انتخابی')}
              </h3>
            </div>

            <div className="relative z-10 space-y-2.5 text-xs">
              {chosen.length === 0 ? (
                <p className="text-[#9EA3AE]">
                  {t('Select at least one piece to assemble your kit.', 'حداقل یک محصول را برای ساخت ست انتخاب کنید.')}
                </p>
              ) : (
                chosen.map(({ product, variantIdx }) => {
                  const v = product.variants[variantIdx] ?? product.variants[0];
                  return (
                    <div key={product.id} className="flex items-center justify-between gap-3">
                      <span className="text-[#D4D8E0] truncate">
                        {locale === 'fa' ? product.titleFa : product.titleEn}{' '}
                        <span className="text-[#8E939E] font-mono-num">({v.size})</span>
                      </span>
                      <span className="font-mono-num text-white shrink-0">{money(v.priceCents)}</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="relative z-10 space-y-2 pt-4 border-t border-white/10 text-sm">
              <div className="flex justify-between text-xs text-[#9EA3AE]">
                <span>{t('Subtotal', 'جمع اولیه')}</span>
                <span className="font-mono-num">{money(subtotalCents)}</span>
              </div>
              {qualifiesVolume ? (
                <div className="flex justify-between text-xs text-[#4ED195]">
                  <span>{t('Automatic 3+ piece privilege (5%)', 'تخفیف خودکار ۳ قطعه به بالا (۵٪)')}</span>
                  <span className="font-mono-num">−{money(discountCents)}</span>
                </div>
              ) : (
                <p className="text-[11px] text-[#9EA3AE]">
                  {t(
                    `Add ${num(Math.max(1, 3 - chosen.length))} more piece(s) to save 5% automatically.`,
                    `${num(Math.max(1, 3 - chosen.length))} قطعه دیگر اضافه کنید تا ۵٪ تخفیف خودکار فعال شود.`,
                  )}
                </p>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-white/10 font-semibold">
                <span>{t('Estimated kit total', 'مبلغ کل ست')}</span>
                <span className="font-mono-num text-xl text-white">{money(finalCents)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={chosen.length === 0}
              onClick={() => onAddKit(chosen)}
              className="btn-sheen relative z-10 w-full py-4 px-5 bg-[#C8102E] hover:bg-[#A20C24] disabled:bg-white/15 disabled:text-white/40 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {chosen.length === 0
                  ? t('Select items above', 'محصولی انتخاب کنید')
                  : t(`Add ${num(chosen.length)} items to bag`, `افزودن ${num(chosen.length)} کالا به سبد`)}
              </span>
            </button>
          </SpotlightBox>
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  const { locale, isRtl, money, num, t } = useI18n();
  const {
    cms,
    products,
    inventoryBySku,
    vendors,
    campaigns,
    catalogLoading,
    navigate,
    addToCart,
    setCartOpen,
    setSearchOpen,
    setConciergeOpen,
    pushToast,
  } = useStore();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<CategoryId | 'all'>('all');
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const reduced = useReducedMotion();
  const DirArrow = isRtl ? ArrowLeft : ArrowRight;

  const displayedProducts = useMemo(() => {
    if (activeTab === 'all') {
      const featured = products.filter((p) => p.featured);
      return (featured.length > 0 ? featured : products).slice(0, 6);
    }
    return products.filter((p) => p.category === activeTab).slice(0, 6);
  }, [products, activeTab]);

  const newProducts = useMemo(() => {
    const newestFirst = [...products.filter((p) => p.isNew)].reverse();
    return newestFirst.slice(0, 6);
  }, [products]);
  const activeCampaign = campaigns.find((c) => c.active);
  const activeVendors = vendors.filter((v) => v.status === 'active').slice(0, 3);
  const totalSkuCount = useMemo(
    () => products.reduce((sum, p) => sum + p.variants.length, 0),
    [products],
  );

  const showcaseItems = useMemo(() => {
    const picked = SPOTLIGHT_IDS.map((id) => products.find((p) => p.id === id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    );
    return picked.length >= 2 ? picked : products.slice(0, 4);
  }, [products]);

  const activeShowcase = showcaseItems[spotlightIdx % Math.max(1, showcaseItems.length)];

  const filterTabs: Array<{ id: CategoryId | 'all'; labelEn: string; labelFa: string }> = [
    { id: 'all', labelEn: 'Featured', labelFa: 'برگزیده' },
    ...CATEGORIES.slice(0, 4).map((c) => ({ id: c.id, labelEn: c.labelEn, labelFa: c.labelFa })),
  ];

  const marqueeItems =
    locale === 'fa'
      ? [
          'کلکسیون فصل ۲۶ آرسنال',
          'کارگاه کفش هایبوری',
          'دورس ۴۸۰ گرمی پنبه ارگانیک',
          'چرم طبیعی گاوی ایتالیایی',
          'ارسال از تهران · لندن · دبی',
          'بافت میکروژاکارد تنفس‌پذیر',
        ]
      : [
          'MATCHDAY 26 COLLECTION',
          'HIGHBURY FOOTWEAR LAB',
          '480 GSM ORGANIC FLEECE',
          'FULL-GRAIN CALFSKIN',
          'TEHRAN · LONDON · DUBAI',
          'MICRO-JACQUARD KNIT',
        ];

  const handleCopyText = async (value: string, kind: 'code' | 'phone') => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
        pushToast({ tone: 'ok', message: t(`Code ${value} copied.`, `کد تخفیف ${value} کپی شد.`) });
      } else {
        setCopiedPhone(true);
        window.setTimeout(() => setCopiedPhone(false), 2000);
        pushToast({ tone: 'ok', message: t('Phone number copied.', 'شماره تماس کپی شد.') });
      }
    } catch {
      pushToast({ message: value });
    }
  };

  const handleAddKit = (entries: Array<{ product: Product; variantIdx: number }>) => {
    for (const { product, variantIdx } of entries) {
      const v = product.variants[variantIdx] ?? product.variants[0];
      if (!v) continue;
      addToCart(
        {
          productId: product.id,
          variantId: v.id,
          sku: v.sku,
          quantity: 1,
        },
        false,
      );
    }
    setCartOpen(true);
    pushToast({
      tone: 'ok',
      message: t(
        `${entries.length} kit pieces added to your bag.`,
        `${num(entries.length)} قطعه ست به سبد خرید اضافه شد.`,
      ),
    });
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      pushToast({ tone: 'danger', message: t('Please enter a valid email address.', 'لطفاً یک ایمیل معتبر وارد کنید.') });
      return;
    }
    setSubmitting(true);
    try {
      const id = clean.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 120);
      if (!id) {
        pushToast({ tone: 'danger', message: t('Please enter a valid email address.', 'لطفاً یک ایمیل معتبر وارد کنید.') });
        return;
      }
      await setDoc(doc(db, 'newsletter', id), {
        email: clean,
        locale,
        createdAt: serverTimestamp(),
      });
      setEmail('');
      pushToast({
        tone: 'ok',
        message: t('Subscribed to Arsenal drop alerts.', 'عضویت شما در خبرنامه آرسنال ثبت شد.'),
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code === 'permission-denied' ||
        raw.includes('permission-denied') ||
        raw.includes('Missing or insufficient permissions')
      ) {
        setEmail('');
        pushToast({
          tone: 'ok',
          message: t('This email is already subscribed to Arsenal alerts.', 'این ایمیل پیش‌تر در خبرنامه آرسنال ثبت شده است.'),
        });
      } else {
        pushToast({
          tone: 'danger',
          message: t('Could not record your subscription right now.', 'ثبت عضویت در این لحظه انجام نشد.'),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const orgJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Arsenal',
      description:
        'Modern Arsenal apparel and footwear flagship store featuring matchday jerseys, leather runners, football boots, outerwear, and heavyweight fleece.',
      url: typeof window !== 'undefined' ? window.location.origin : '',
      telephone: '+989033185559',
    }),
    [],
  );

  return (
    <div>
      <SeoHead
        title={t('Arsenal — Modern Apparel & Footwear', 'آرسنال — فروشگاه مدرن پوشاک و کفش')}
        jsonLd={orgJsonLd}
      />

      {cms.sections
        .filter((sec) => sec.enabled)
        .map((sec) => {
          if (sec.id === 'hero') {
            return (
              <div key="hero">
                <HeroSection
                  cms={cms}
                  locale={locale}
                  isRtl={isRtl}
                  totalSkuCount={totalSkuCount}
                  onNavigate={navigate}
                  onOpenSearch={() => setSearchOpen(true)}
                  onOpenConcierge={() => setConciergeOpen(true)}
                  t={t}
                />
                <KineticMarquee items={marqueeItems} />
              </div>
            );
          }

          if (sec.id === 'featured') {
            return (
              <section key="featured" className="bg-editorial-band relative border-b border-[#E2E2DC] overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0 paper-grain pointer-events-none" />
                <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#E2E2DC] px-4 sm:px-8 lg:px-10 py-18 md:py-26">
                  <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-9 border-b border-[#E3E3DF]">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#C8102E] tracking-[0.12em] uppercase">
                        {t('01. Latest Drop', '۰۱. منتخب فصل')}
                      </p>
                      <h2
                        className={`font-display text-4xl md:text-6xl font-bold text-[#111214] ${
                          locale === 'fa' ? '' : 'uppercase leading-[0.95]'
                        }`}
                      >
                        {t('Featured Apparel & Footwear', 'پوشاک و کفش برگزیده')}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 justify-between lg:justify-end">
                      <div
                        role="tablist"
                        aria-label={t('Filter featured products', 'فیلتر محصولات برگزیده')}
                        className="inline-flex items-center border border-[#E3E3DF] bg-white p-1 overflow-x-auto max-w-full"
                      >
                        {filterTabs.map((tab) => {
                          const isActive = activeTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              role="tab"
                              type="button"
                              aria-selected={isActive}
                              onClick={() => setActiveTab(tab.id)}
                              className={`relative px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                                isActive ? 'text-white' : 'text-[#55585E] hover:text-[#111214]'
                              }`}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId="featured-tab-pill"
                                  transition={SPRING_SNAPPY}
                                  className="absolute inset-0 bg-[#111214]"
                                />
                              )}
                              <span className="relative z-10">
                                {locale === 'fa' ? tab.labelFa : tab.labelEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('/shop')}
                        className="group inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#111214] hover:text-[#C8102E] underline underline-offset-4 whitespace-nowrap transition-colors"
                      >
                        <span>{t('View all', 'مشاهده همه')}</span>
                        <DirArrow className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                      </button>
                    </div>
                  </Reveal>

                  {catalogLoading && displayedProducts.length === 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 pt-12">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="space-y-3">
                          <div className="aspect-[4/3] bg-[#EFEFEE] animate-pulse" />
                          <div className="h-4 w-2/3 bg-[#EFEFEE] animate-pulse" />
                          <div className="h-4 w-1/4 bg-[#EFEFEE] animate-pulse" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeTab}
                        initial={reduced ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduced ? undefined : { opacity: 0, y: -8 }}
                        transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14 pt-12"
                      >
                        {displayedProducts.map((product) => (
                          <ProductCard key={product.id} product={product} />
                        ))}
                      </motion.div>
                    </AnimatePresence>
                  )}
                </div>
              </section>
            );
          }

          if (sec.id === 'campaign') {
            return (
              <section
                key="campaign"
                id="arsenal-spotlight"
                className="obsidian-stage relative text-white overflow-hidden border-b border-white/10"
              >
                <div aria-hidden="true" className="absolute inset-0 bg-grid-dark opacity-80 pointer-events-none" />
                <div aria-hidden="true" className="absolute inset-0 editorial-grain pointer-events-none" />
                <div aria-hidden="true" className="absolute inset-0 spotlight-halo pointer-events-none" />
                <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[1.5px] overflow-hidden pointer-events-none">
                  <div className="w-1/3 h-full bg-gradient-to-r from-transparent via-[#C8102E] to-transparent animate-hairline-sweep" />
                </div>

                <div className="relative z-10 max-w-[1440px] mx-auto border-x border-white/10">
                  {activeShowcase && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                      {/* Selector Rail */}
                      <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-e border-white/10">
                        <div className="px-6 sm:px-9 pt-12 pb-8 space-y-3 border-b border-white/10">
                          <p className="text-xs font-medium text-[#F0566F] tracking-[0.12em] uppercase">
                            {t('02. Flagship Spotlight', '۰۲. ویترین منتخب')}
                          </p>
                          <h2
                            className={`font-display text-3xl sm:text-5xl font-bold text-white ${
                              locale === 'fa' ? 'leading-[1.18]' : 'uppercase leading-[0.96]'
                            }`}
                          >
                            {t('Signature pieces, up close.', 'آثار شاخص فصل از نزدیک.')}
                          </h2>
                          <p className="text-xs text-[#9EA3AE] leading-relaxed">
                            {t(
                              'Explore our four flagship releases in studio photography, review key materials, and add directly to your bag.',
                              'چهار محصول شاخص فصل را با عکاسی استودیویی بررسی کنید، متریال اصلی را ببینید و سریع به سبد بیفزایید.',
                            )}
                          </p>
                        </div>

                        <div className="divide-y divide-white/10 flex-1 flex flex-col">
                          {showcaseItems.map((item, idx) => {
                            const selected = idx === spotlightIdx % showcaseItems.length;
                            const indexLabel = locale === 'fa' ? `۰${num(idx + 1)}` : `0${idx + 1}`;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSpotlightIdx(idx)}
                                className={`relative w-full text-start px-6 sm:px-9 py-5 transition-colors flex-1 flex items-center ${
                                  selected ? 'bg-white/[0.055]' : 'hover:bg-white/[0.025]'
                                }`}
                              >
                                {selected && (
                                  <motion.span
                                    layoutId="showcase-active-rail"
                                    transition={SPRING_SNAPPY}
                                    className="absolute inset-y-0 start-0 w-[3px] bg-[#C8102E]"
                                  />
                                )}
                                <div className="flex items-start justify-between gap-4 w-full">
                                  <div className="space-y-1 min-w-0">
                                    <p className="text-[11px] font-mono-num text-[#9EA3AE]">
                                      {indexLabel} · {item.materials[0] ?? item.brand}
                                    </p>
                                    <p
                                      className={`text-sm sm:text-base font-medium truncate transition-colors ${
                                        selected ? 'text-white' : 'text-[#B4B8C0]'
                                      }`}
                                    >
                                      {locale === 'fa' ? item.titleFa : item.titleEn}
                                    </p>
                                  </div>
                                  <span className="text-xs font-mono-num text-[#D1D5DC] shrink-0">
                                    {money(item.basePriceCents)}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="px-6 sm:px-9 py-5 border-t border-white/10 flex items-center gap-2.5 bg-white/[0.02]">
                          <button
                            type="button"
                            onClick={() => navigate(`/product/${activeShowcase.slug}`)}
                            className="flex-1 py-3 px-4 text-xs font-medium bg-white text-[#0A0B0D] hover:bg-[#EFEFEE] transition-colors whitespace-nowrap"
                          >
                            {t('View product', 'مشاهده محصول')}
                          </button>
                          {(() => {
                            const addVariant =
                              activeShowcase.variants.find(
                                (v) => (inventoryBySku[v.sku]?.availableStock ?? v.defaultStock) > 0,
                              ) ?? null;
                            return (
                              <button
                                type="button"
                                disabled={!addVariant}
                                onClick={() => {
                                  if (!addVariant) return;
                                  addToCart({
                                    productId: activeShowcase.id,
                                    variantId: addVariant.id,
                                    sku: addVariant.sku,
                                    quantity: 1,
                                  });
                                }}
                                className="btn-sheen inline-flex items-center justify-center gap-1.5 py-3 px-5 text-xs font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:bg-white/15 disabled:text-white/45 transition-colors whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{addVariant ? t('Add', 'افزودن') : t('Sold out', 'ناموجود')}</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Studio Photography Showcase */}
                      <div className="lg:col-span-8 p-4 sm:p-6 lg:p-8 flex items-stretch">
                        <div className="corner-tick relative w-full min-h-[420px] sm:min-h-[520px] lg:min-h-[580px] border border-white/15 bg-[#0B0C0F] overflow-hidden">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={activeShowcase.id}
                              initial={reduced ? false : { opacity: 0, scale: 1.02 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reduced ? undefined : { opacity: 0 }}
                              transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                              className="w-full h-full"
                            >
                              <ProductVisual
                                imageUrl={activeShowcase.imageUrl}
                                plateKey={activeShowcase.plateKey}
                                alt={locale === 'fa' ? activeShowcase.titleFa : activeShowcase.titleEn}
                                aspectClass="w-full h-full min-h-[420px] sm:min-h-[520px] lg:min-h-[580px]"
                                className="h-full"
                              />
                            </motion.div>
                          </AnimatePresence>
                          <div
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0A0B0D]/85 via-[#0A0B0D]/30 to-transparent pointer-events-none"
                          />
                          <div className="absolute bottom-5 inset-x-6 flex items-end justify-between gap-4 text-white">
                            <div className="min-w-0">
                              <p className="text-[11px] font-mono-num text-[#F0566F]">
                                {activeShowcase.skuPrefix}
                              </p>
                              <p className="font-display text-xl sm:text-2xl font-bold uppercase truncate">
                                {locale === 'fa' ? activeShowcase.titleFa : activeShowcase.titleEn}
                              </p>
                            </div>
                            <span className="font-mono-num text-sm sm:text-base font-medium shrink-0">
                              {money(activeShowcase.basePriceCents)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Seasonal privilege bar */}
                  {activeCampaign && (
                    <div className="bg-crimson-stage relative overflow-hidden border-t border-white/15 px-6 sm:px-10 py-9 md:py-11 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                      <div className="space-y-1.5 max-w-2xl">
                        <p className="text-xs font-medium text-white/85 uppercase tracking-wider">
                          {t('Limited-Time Privilege', 'پیشنهاد ویژه فصل')}
                        </p>
                        <h3
                          className={`font-display text-3xl sm:text-5xl font-bold text-white text-balance ${
                            locale === 'fa' ? '' : 'uppercase leading-[0.98]'
                          }`}
                        >
                          {locale === 'fa' ? activeCampaign.titleFa : activeCampaign.titleEn}
                        </h3>
                        <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                          {locale === 'fa' ? activeCampaign.subtitleFa : activeCampaign.subtitleEn}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {activeCampaign.discountCode && (
                          <button
                            type="button"
                            onClick={() => void handleCopyText(activeCampaign.discountCode!, 'code')}
                            className="inline-flex items-center gap-2 px-5 py-3.5 text-xs font-mono-num font-medium border border-white/45 bg-black/20 hover:bg-black/35 text-white transition-colors whitespace-nowrap"
                          >
                            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{activeCampaign.discountCode}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate('/shop')}
                          className="btn-sheen group inline-flex items-center gap-2 px-7 py-3.5 text-xs sm:text-sm font-medium bg-white text-[#0A0B0D] hover:bg-[#0A0B0D] hover:text-white transition-colors whitespace-nowrap"
                        >
                          <span>{t('Shop the drop', 'خرید از کلکسیون')}</span>
                          <DirArrow className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          }

          if (sec.id === 'collections') {
            return (
              <div key="collections" className="cv-auto">
                <section className="bg-stone-canvas relative border-b border-[#DCDBD4] overflow-hidden">
                  <div aria-hidden="true" className="absolute inset-0 paper-grain pointer-events-none" />
                  <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#DCDBD4]">
                    <Reveal className="px-5 sm:px-8 lg:px-10 py-14 md:py-20 border-b border-[#E3E3DF] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#8C723C] tracking-[0.12em] uppercase">
                          {t('03. Departments', '۰۳. دسته‌بندی‌ها')}
                        </p>
                        <h2
                          className={`font-display text-4xl md:text-6xl font-bold text-[#111214] ${
                            locale === 'fa' ? '' : 'uppercase leading-[0.95]'
                          }`}
                        >
                          {t('Shop by Category', 'خرید بر اساس دسته‌بندی')}
                        </h2>
                      </div>
                      <p className="text-sm text-[#55585E] max-w-xs">
                        {t(
                          'Five focused departments across matchday apparel, footwear, and everyday essentials.',
                          'پنج مجموعه تخصصی شامل پوشاک مسابقه، کفش و کتانی و استایل روزمره.',
                        )}
                      </p>
                    </Reveal>

                    {/* Monumental Asymmetric Visual Photo Bento */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-px bg-[#E3E3DF]">
                      {CATEGORIES.map((cat, idx) => {
                        const count = products.filter((p) => p.category === cat.id).length;
                        const idxStr = locale === 'fa' ? `۰${num(idx + 1)}` : `0${idx + 1}`;
                        const spanClass =
                          idx === 0
                            ? 'lg:col-span-7 min-h-[340px] sm:min-h-[420px]'
                            : idx === 1
                            ? 'lg:col-span-5 min-h-[340px] sm:min-h-[420px]'
                            : 'lg:col-span-4 min-h-[300px] sm:min-h-[360px]';

                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => navigate(`/shop?category=${cat.id}`)}
                            className={`group relative overflow-hidden bg-[#121418] text-start flex flex-col justify-between p-6 sm:p-8 ${spanClass}`}
                          >
                            <picture className="block absolute inset-0 w-full h-full">
                              {toWebpUrl(CATEGORY_IMAGES[cat.id]) && (
                                <source
                                  srcSet={toWebpUrl(CATEGORY_IMAGES[cat.id])!}
                                  type="image/webp"
                                />
                              )}
                              <img
                                src={CATEGORY_IMAGES[cat.id]}
                                alt={locale === 'fa' ? cat.labelFa : cat.labelEn}
                                width={960}
                                height={717}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.07]"
                              />
                            </picture>
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-[#0A0B0D]/90 via-[#0A0B0D]/32 to-[#0A0B0D]/15 group-hover:via-[#0A0B0D]/42 transition-colors duration-300"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute top-0 inset-x-0 h-[3px] bg-[#C8102E] origin-left rtl:origin-right scale-x-0 group-hover:scale-x-100 transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] z-10"
                            />

                            <div className="relative z-10 flex items-center justify-between text-xs font-mono-num text-white/80">
                              <span>{idxStr}</span>
                              <span>
                                {num(count)} {t('items', 'محصول')}
                              </span>
                            </div>

                            <div className="relative z-10 space-y-2 max-w-md">
                              <p className="font-display text-2xl sm:text-4xl font-bold text-white flex items-center justify-between gap-3 uppercase">
                                <span>{locale === 'fa' ? cat.labelFa : cat.labelEn}</span>
                                <DirArrow className="w-5 h-5 shrink-0 text-[#F0566F] transition-transform duration-300 group-hover:translate-x-1.5 rtl:group-hover:-translate-x-1.5" />
                              </p>
                              <p className="text-xs sm:text-sm text-white/80 leading-relaxed line-clamp-2">
                                {locale === 'fa' ? cat.descFa : cat.descEn}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                <CompleteKitBuilder
                  products={products}
                  inventoryBySku={inventoryBySku}
                  locale={locale}
                  money={money}
                  num={num}
                  t={t}
                  onAddKit={handleAddKit}
                  onNavigate={navigate}
                />
              </div>
            );
          }

          if (sec.id === 'new_arrivals') {
            return (
              <section key="new_arrivals" className="cv-auto bg-gallery-canvas relative border-b border-[#E2E2DC] overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0 paper-grain pointer-events-none" />
                <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#E2E2DC] px-4 sm:px-8 lg:px-10 py-18 md:py-24">
                  <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E3E3DF]">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#C8102E] tracking-[0.12em] uppercase">
                        {t('Fresh Season Drops', 'جدیدترین محصولات کلکسیون')}
                      </p>
                      <h2
                        className={`font-display text-3xl md:text-5xl font-bold text-[#111214] ${
                          locale === 'fa' ? '' : 'uppercase'
                        }`}
                      >
                        {t('New Arrivals', 'جدیدترین محصولات')}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/shop?sort=newest')}
                      className="text-sm text-[#111214] hover:text-[#C8102E] underline underline-offset-4 transition-colors whitespace-nowrap self-start sm:self-auto"
                    >
                      {t('See all releases', 'مشاهده همه محصولات جدید')}
                    </button>
                  </Reveal>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 pt-10">
                    {newProducts.map((p, idx) => (
                      <Reveal key={p.id} delay={idx * 0.05}>
                        <ProductCard product={p} />
                      </Reveal>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          if (sec.id === 'story') {
            return (
              <section key="story" className="cv-auto bg-editorial-band relative border-b border-[#E2E2DC] overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0 bg-grid-light opacity-60 pointer-events-none" />
                {/* Full-bleed Parallax Atelier Showroom Band */}
                <ParallaxMedia
                  src={ATELIER_EDITORIAL_URL}
                  alt={t(
                    'Arsenal architectural obsidian flagship showroom with brushed concrete columns and gallery lighting',
                    'گالری و آتلیه مدرن آرسنال با ستون‌های بتنی تیره و نورپردازی معماری',
                  )}
                  className="h-[360px] sm:h-[460px] lg:h-[540px] border-b border-white/10 bg-[#0A0B0D]"
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0A0B0D]/90 via-[#0A0B0D]/40 to-[#0A0B0D]/25"
                  />
                  <div className="absolute inset-0 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-12 sm:py-16 flex flex-col justify-end">
                    <Reveal className="max-w-2xl space-y-3">
                      <p className="text-xs font-medium text-[#F0566F] tracking-[0.14em] uppercase">
                        {t('05. The Flagship Atelier', '۰۵. آتلیه و گالری مرکزی')}
                      </p>
                      <h2
                        className={`font-display text-4xl sm:text-6xl font-bold text-white text-balance ${
                          locale === 'fa' ? 'leading-[1.18]' : 'uppercase leading-[0.95]'
                        }`}
                      >
                        {t(
                          'Engineered for the pitch, tailored for the street.',
                          'مهندسی‌شده برای زمین بازی، خوش‌دوخت برای استایل شهری.',
                        )}
                      </h2>
                    </Reveal>
                  </div>
                </ParallaxMedia>

                <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#E2E2DC] bg-[#FAF9F6]/90 backdrop-blur-[2px]">
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    <Reveal className="lg:col-span-5 px-5 sm:px-8 lg:px-10 py-14 md:py-20 space-y-5 border-b lg:border-b-0 lg:border-e border-[#E3E3DF]">
                      <p className="text-xs font-medium text-[#C8102E]">
                        {t('Craft & Provenance', 'اصالت دوخت و کارگاه‌ها')}
                      </p>
                      <p className="text-base text-[#111214] font-medium leading-relaxed">
                        {t(
                          'Every Arsenal garment and shoe is crafted with breathable technical knits, 480 GSM organic cotton fleece, and full-grain leather — backed by transparent sizing and fast size exchanges.',
                          'تمامی لباس‌ها و کفش‌های آرسنال با پارچه‌های فنی تنفس‌پذیر، دورس سنگین ۴۸۰ گرمی پنبه ارگانیک و چرم طبیعی تولید می‌شوند؛ همراه با راهنمای دقیق سایز و تعویض سریع.',
                        )}
                      </p>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => navigate('/vendors')}
                          className="group inline-flex items-center gap-2 text-sm font-medium text-[#111214] underline underline-offset-4 hover:text-[#C8102E] transition-colors"
                        >
                          <span>{t('Explore studios or apply to partner', 'مشاهده استودیوها یا درخواست همکاری')}</span>
                          <DirArrow className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                        </button>
                      </div>
                    </Reveal>

                    <div className="lg:col-span-7 divide-y divide-[#E3E3DF] flex flex-col justify-between">
                      {activeVendors.map((v, idx) => (
                        <Reveal
                          key={v.id}
                          delay={idx * 0.07}
                          className="px-5 sm:px-8 lg:px-10 py-8 grid grid-cols-1 sm:grid-cols-3 gap-4"
                        >
                          <div>
                            <p className="text-base font-semibold text-[#111214]">
                              {locale === 'fa' ? v.nameFa : v.nameEn}
                            </p>
                            <p className="text-xs text-[#55585E] mt-0.5">
                              {v.city} · {v.verified ? t('Verified studio', 'استودیو تأییدشده') : t('Partner', 'همکار')}
                            </p>
                          </div>
                          <p className="sm:col-span-2 text-sm text-[#55585E] leading-relaxed">
                            {locale === 'fa' ? v.bioFa : v.bioEn}
                          </p>
                        </Reveal>
                      ))}

                      <Reveal delay={0.14} className="p-5 sm:p-8 lg:p-10">
                        <SpotlightBox
                          tone="dark"
                          className="corner-tick bg-[#0A0B0D] text-white border border-white/15 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                        >
                          <div className="relative z-10 space-y-1">
                            <p className="text-[11px] font-medium text-[#F0566F]">
                              {t('Portfolio & Resume Project', 'پروژه نمونه‌کار و رزومه')}
                            </p>
                            <p className="text-base font-semibold text-white">
                              {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                            </p>
                            <p className="text-xs text-[#A9ADB6]">
                              {t(
                                'Full-stack e-commerce storefront, admin operations console & AI shopping concierge.',
                                'طراحی و توسعه فول‌استک فروشگاه، پنل مدیریت عملیات و دستیار هوشمند خرید.',
                              )}
                            </p>
                          </div>
                          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
                            <a
                              href={CREATOR_INFO.phoneHref}
                              dir="ltr"
                              className="btn-sheen inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono-num font-medium bg-[#C8102E] hover:bg-[#A20C24] text-white transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{CREATOR_INFO.phone}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(CREATOR_INFO.phone, 'phone')}
                              aria-label={t('Copy phone number', 'کپی شماره تماس')}
                              className="w-9 h-9 flex items-center justify-center border border-white/20 text-[#D1D5DC] hover:text-white hover:border-white transition-colors"
                            >
                              {copiedPhone ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </SpotlightBox>
                      </Reveal>
                    </div>
                  </div>
                </div>
              </section>
            );
          }

          if (sec.id === 'newsletter') {
            return (
              <section key="newsletter" className="cv-auto bg-stone-canvas relative overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0 bg-grid-light opacity-50 pointer-events-none" />
                <div className="relative z-10 max-w-[1440px] mx-auto border-x border-[#DCDBD4] px-5 sm:px-8 lg:px-10 py-16 md:py-22">
                  <Reveal className="bg-editorial-band border border-[#DCDBD4] p-7 sm:p-10 md:p-12 grid grid-cols-1 md:grid-cols-2 gap-8 items-center shadow-[0_24px_60px_-40px_rgba(10,11,13,0.2)]">
                    <div className="space-y-2">
                      <h2
                        className={`font-display text-3xl md:text-5xl font-bold text-[#111214] ${
                          locale === 'fa' ? '' : 'uppercase leading-[0.98]'
                        }`}
                      >
                        {t('First access to Arsenal drops.', 'دسترسی زودتر به کالکشن‌های جدید آرسنال.')}
                      </h2>
                      <p className="text-sm text-[#55585E]">
                        {t(
                          'Early notifications for new kits, sneaker restocks, and seasonal offers. Unsubscribe anytime.',
                          'اطلاع‌رسانی سریع انتشار پیراهن‌های جدید، شارژ سایز کتانی‌ها و تخفیف‌های فصلی. بدون هرزنامه.',
                        )}
                      </p>
                    </div>
                    <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-3">
                      <label htmlFor="newsletter-email" className="sr-only">
                        {t('Email address', 'نشانی ایمیل')}
                      </label>
                      <input
                        id="newsletter-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@domain.com"
                        dir="ltr"
                        className="flex-1 px-4 py-3.5 text-sm bg-[#F8F8F6] border border-[#C9CBC6] focus:border-[#111214] focus:bg-white transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-sheen px-7 py-3.5 text-sm font-medium bg-[#0A0B0D] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors whitespace-nowrap"
                      >
                        {submitting ? t('Saving...', 'در حال ثبت...') : t('Subscribe', 'عضویت')}
                      </button>
                    </form>
                  </Reveal>
                </div>
              </section>
            );
          }

          return null;
        })}
    </div>
  );
}
