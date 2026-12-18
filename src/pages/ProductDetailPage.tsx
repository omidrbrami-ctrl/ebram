import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Compass,
  Heart,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { OperationType, db, formatFriendlyFirestoreError, logFirestoreError } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import {
  EASE_OUT_EXPO,
  MagneticButton,
  SPRING_SNAPPY,
  useBodyScrollLock,
  useEscapeKey,
} from '../components/MotionPrimitives';
import { ProductCard } from '../components/ProductCard';
import { ProductVisual, toWebpUrl } from '../components/ProductVisual';
import { SeoHead } from '../components/SeoHead';
import { CATEGORIES } from '../shared/catalog';
import type { ProductQuestion, Review } from '../types/commerce';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { user, signInWithGoogle } = useAuth();
  const { locale, money, num, formatDate, t } = useI18n();
  const {
    products,
    vendors,
    inventoryBySku,
    addToCart,
    wishlist,
    toggleWishlist,
    compareIds,
    toggleCompare,
    trackProductView,
    navigate,
    pushToast,
  } = useStore();

  const product = products.find((p) => p.slug === slug || p.id === slug);

  const [variantIdx, setVariantIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [mediaMode, setMediaMode] = useState<'photo' | 'plate'>('photo');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [isSubscription, setIsSubscription] = useState(false);
  const [intervalDays, setIntervalDays] = useState(60);
  const [activeTab, setActiveTab] = useState<'specs' | 'shipping' | 'reviews' | 'qa'>('specs');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  // Interactive Fit & Size Advisor
  const [footCm, setFootCm] = useState(26.5);
  const [heightCm, setHeightCm] = useState(178);
  const [weightKg, setWeightKg] = useState(74);
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular');

  // Reviews & Q&A from Firestore (zero fabricated entries)
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [qaInput, setQaInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const photoWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVariantIdx(0);
    setQty(1);
    setMediaMode('photo');
    setZoomed(false);
    setSizeGuideOpen(false);
    setIsSubscription(false);
    setActiveTab('specs');
    if (product) trackProductView(product.id);
  }, [product?.id, trackProductView]);

  useEscapeKey(lightboxOpen, () => setLightboxOpen(false));
  useBodyScrollLock(lightboxOpen);

  useEffect(() => {
    if (!product) return;
    let active = true;
    void (async () => {
      try {
        const [rSnap, qSnap] = await Promise.all([
          getDocs(query(collection(db, 'reviews'), where('productId', '==', product.id), limit(30))),
          getDocs(query(collection(db, 'questions'), where('productId', '==', product.id), limit(30))),
        ]);
        if (!active) return;
        setReviews(
          rSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
            .filter((r) => r.status === 'published'),
        );
        setQuestions(
          qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductQuestion, 'id'>) })),
        );
      } catch {
        if (!active) return;
        setReviews([]);
        setQuestions([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [product?.id]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return null;
    return reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  }, [reviews]);

  const activeVariant = product ? product.variants[variantIdx] ?? product.variants[0] : undefined;
  const activeStock = activeVariant
    ? inventoryBySku[activeVariant.sku]?.availableStock ?? activeVariant.defaultStock
    : 0;

  const productJsonLd = useMemo(() => {
    if (!product || !activeVariant) return undefined;
    const rawImg = activeVariant.imageUrl ?? product.imageUrl;
    const absoluteImg =
      rawImg && typeof window !== 'undefined'
        ? rawImg.startsWith('http')
          ? rawImg
          : `${window.location.origin}${rawImg}`
        : rawImg;
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.titleEn,
      description: product.descriptionEn,
      sku: activeVariant.sku,
      ...(absoluteImg ? { image: [absoluteImg] } : {}),
      brand: { '@type': 'Brand', name: product.brand },
      ...(reviews.length > 0 && avgRating !== null
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: avgRating.toFixed(1),
              reviewCount: reviews.length,
            },
          }
        : {}),
      offers: {
        '@type': 'Offer',
        priceCurrency: 'USD',
        price: (activeVariant.priceCents / 100).toFixed(2),
        availability: activeStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    };
  }, [product, activeVariant, activeStock, reviews.length, avgRating]);

  if (!product || product.variants.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-28 text-center space-y-4">
        <h1 className="font-display text-4xl font-bold">{t('Product not found', 'محصول یافت نشد')}</h1>
        <p className="text-sm text-[#585B60]">
          {t('The requested item may have been archived or moved.', 'ممکن است این محصول آرشیو یا جابه‌جا شده باشد.')}
        </p>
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

  const variant = product.variants[variantIdx] ?? product.variants[0];
  const stock = inventoryBySku[variant.sku]?.availableStock ?? variant.defaultStock;
  const vendor = vendors.find((v) => v.id === product.vendorId);
  const title = locale === 'fa' ? product.titleFa : product.titleEn;
  const description = locale === 'fa' ? product.descriptionFa : product.descriptionEn;
  const highlights = locale === 'fa' ? product.highlightsFa : product.highlightsEn;
  const isWished = wishlist.includes(product.id);
  const isCompared = compareIds.includes(product.id);

  const effectiveUnitCents =
    isSubscription && product.subscriptionEligible
      ? variant.priceCents - Math.round((variant.priceCents * product.subscriptionDiscountPct) / 100)
      : variant.priceCents;

  const related = products
    .filter((p) => p.id !== product.id && (p.category === product.category || p.featured))
    .slice(0, 3);
  const partnerPriorityByCategory: Record<string, string> = {
    footwear: 'ars-a01-sneaker-care-kit',
    jerseys: 'ars-s02-tapered-trouser',
    outerwear: 'ars-j03-marble-third',
    streetwear: 'ars-f03-court-low',
    accessories: 'ars-s03-halfzip-knit',
  };
  const preferredPartnerId = partnerPriorityByCategory[product.category];
  const bundlePartner =
    products.find((p) => p.id === preferredPartnerId && p.id !== product.id && p.variants.length > 0) ??
    products.find((p) => p.id !== product.id && p.featured && p.variants.length > 0);
  const bundlePartnerVariant = bundlePartner
    ? bundlePartner.variants.find(
        (v) => (inventoryBySku[v.sku]?.availableStock ?? v.defaultStock) > 0,
      ) ?? bundlePartner.variants[0]
    : undefined;
  const categoryObj = CATEGORIES.find((c) => c.id === product.category);

  const isRelaxedHoodie = product.plateKey === 'hoodie' || product.id.includes('s01');
  const recommendedSize = (() => {
    if (product.category === 'footwear') {
      if (footCm <= 25.6) return 'EU 40';
      if (footCm <= 26.3) return 'EU 41';
      if (footCm <= 27.0) return 'EU 42';
      if (footCm <= 27.6) return 'EU 43';
      return 'EU 44';
    }
    const bmi = weightKg / Math.pow(heightCm / 100, 2);
    const heightOffset = (heightCm - 175) * 0.14;
    const fitOffset = fitPref === 'slim' ? -1.4 : fitPref === 'relaxed' ? 1.5 : 0;
    const cutOffset = isRelaxedHoodie ? -1.0 : 0;
    const score = bmi + heightOffset + fitOffset + cutOffset;
    if (score < 21.8) return 'S';
    if (score < 24.4) return 'M';
    if (score < 27.2) return 'L';
    return 'XL';
  })();
  const normalizedRecSize = recommendedSize.replace(/^EU\s*/i, '').toUpperCase();
  const matchedRecommendedIdx = (() => {
    const sameColor = product.variants.findIndex(
      (v) =>
        v.colorHex.toLowerCase() === variant.colorHex.toLowerCase() &&
        v.size.replace(/^EU\s*/i, '').toUpperCase() === normalizedRecSize,
    );
    if (sameColor >= 0) return sameColor;
    return product.variants.findIndex(
      (v) => v.size.replace(/^EU\s*/i, '').toUpperCase() === normalizedRecSize,
    );
  })();
  const recommendedLabel =
    matchedRecommendedIdx >= 0 ? product.variants[matchedRecommendedIdx].size : recommendedSize;

  const handleAdd = () => {
    if (stock <= 0) return;
    addToCart({
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      quantity: Math.min(qty, stock),
      isSubscription: product.subscriptionEligible && isSubscription,
      subscriptionIntervalDays: intervalDays,
    });
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({ message: t('Product link copied.', 'لینک محصول کپی شد.') });
    } catch {
      pushToast({ message: window.location.href });
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!user.emailVerified) {
      pushToast({
        tone: 'danger',
        message: t('Please verify your email address before posting a review.', 'لطفاً پیش از ثبت دیدگاه، ایمیل حساب خود را تأیید کنید.'),
      });
      return;
    }
    if (revTitle.trim().length < 2 || revBody.trim().length < 5) return;
    setSubmitting(true);
    try {
      // Check if user has a prior order containing this product for honest verifiedPurchase badge
      let verifiedPurchase = false;
      try {
        const oSnap = await getDocs(
          query(collection(db, 'orders'), where('userId', '==', user.uid), limit(20)),
        );
        verifiedPurchase = oSnap.docs.some((d) =>
          Array.isArray(d.data().items)
            ? d.data().items.some((i: { productId?: string }) => i.productId === product.id)
            : false,
        );
      } catch {
        verifiedPurchase = false;
      }

      const payload = {
        productId: product.id,
        userId: user.uid,
        authorName: (user.displayName || 'Customer').slice(0, 80),
        rating: revRating,
        title: revTitle.trim().slice(0, 140),
        body: revBody.trim().slice(0, 2000),
        verifiedPurchase,
        status: 'published' as const,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'reviews'), payload);
      setReviews((prev) => [{ ...payload, id: ref.id, createdAt: new Date() }, ...prev]);
      setRevTitle('');
      setRevBody('');
      pushToast({ tone: 'ok', message: t('Review published.', 'دیدگاه شما ثبت شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'reviews');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    } finally {
      setSubmitting(false);
    }
  };

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || qaInput.trim().length < 4) return;
    if (!user.emailVerified) {
      pushToast({
        tone: 'danger',
        message: t('Please verify your email address before posting a question.', 'لطفاً پیش از ارسال پرسش، ایمیل حساب خود را تأیید کنید.'),
      });
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        productId: product.id,
        userId: user.uid,
        authorName: (user.displayName || 'Customer').slice(0, 80),
        question: qaInput.trim().slice(0, 800),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'questions'), payload);
      setQuestions((prev) => [{ ...payload, id: ref.id, createdAt: new Date() }, ...prev]);
      setQaInput('');
      pushToast({ tone: 'ok', message: t('Question submitted.', 'پرسش شما ثبت شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'questions');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-8 pb-28 lg:pb-20">
      <SeoHead title={title} description={product.summaryEn} jsonLd={productJsonLd} />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#585B60] pb-6 flex items-center gap-2 flex-wrap">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#141517]">
          {t('Home', 'خانه')}
        </button>
        <span>/</span>
        <button type="button" onClick={() => navigate(`/shop?category=${product.category}`)} className="hover:text-[#111214]">
          {categoryObj ? (locale === 'fa' ? categoryObj.labelFa : categoryObj.labelEn) : product.category}
        </button>
        <span>/</span>
        <span className="text-[#141517]">{title}</span>
      </nav>

      {/* Main PDP Split: Sticky gallery left, Contiguous purchase module right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div
            className="group relative bg-[#EFEFED] border border-[#E3E3DF] overflow-hidden select-none"
            onPointerMove={(e) => {
              if (mediaMode !== 'photo' || !zoomed || e.pointerType !== 'mouse' || !photoWrapRef.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pctX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
              const pctY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
              photoWrapRef.current.style.transformOrigin = `${pctX}% ${pctY}%`;
            }}
            onPointerLeave={() => {
              if (zoomed) setZoomed(false);
              if (photoWrapRef.current) photoWrapRef.current.style.transformOrigin = '50% 50%';
            }}
          >
            <div
              ref={photoWrapRef}
              onClick={(e) => {
                if (mediaMode !== 'photo') return;
                const next = !zoomed;
                if (next && photoWrapRef.current) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pctX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const pctY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  photoWrapRef.current.style.transformOrigin = `${pctX}% ${pctY}%`;
                }
                setZoomed(next);
              }}
              className={
                mediaMode === 'photo'
                  ? zoomed
                    ? 'cursor-zoom-out scale-[2.1] transition-transform duration-150 ease-out will-change-transform'
                    : 'cursor-zoom-in scale-100 transition-transform duration-300 ease-out will-change-transform'
                  : ''
              }
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${mediaMode}-${variant.imageUrl ?? product.imageUrl ?? product.plateKey}`}
                  initial={{ opacity: 0.2 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0.2 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                >
                  <ProductVisual
                    imageUrl={variant.imageUrl ?? product.imageUrl}
                    plateKey={product.plateKey}
                    alt={title}
                    mode={mediaMode}
                    accentHex={variant.colorHex}
                    aspectClass="aspect-[4/3]"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {mediaMode === 'photo' && !zoomed && (
              <span className="hidden sm:inline-block pointer-events-none absolute bottom-4 start-4 px-2.5 py-1 text-[10px] tracking-[0.06em] bg-white/95 border border-[#E3E3DF] text-[#111214] opacity-0 group-hover:opacity-100 transition-opacity">
                {t('Click to zoom 2.1×', 'برای بزرگ‌نمایی کلیک کنید')}
              </span>
            )}

            {mediaMode === 'photo' && (variant.imageUrl ?? product.imageUrl) && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label={t('Fullscreen gallery', 'نمایش تمام‌صفحه')}
                className="absolute bottom-4 end-4 w-10 h-10 bg-white/95 border border-[#E2E3E0] hover:border-[#111214] flex items-center justify-center text-[#141517] transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Media switcher tabs */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setMediaMode('photo');
                setZoomed(false);
              }}
              className={`border py-2.5 px-3 text-xs text-center transition-colors ${
                mediaMode === 'photo'
                  ? 'border-[#111214] bg-white text-[#111214] font-medium'
                  : 'border-[#E3E3DF] text-[#55585E] hover:border-[#111214]/50'
              }`}
            >
              {t('Studio Photo', 'تصویر استودیویی')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMediaMode('plate');
                setZoomed(false);
              }}
              className={`border py-2.5 px-3 text-xs text-center transition-colors ${
                mediaMode === 'plate'
                  ? 'border-[#111214] bg-white text-[#111214] font-medium'
                  : 'border-[#E3E3DF] text-[#55585E] hover:border-[#111214]/50'
              }`}
            >
              {t('Flat Pattern', 'الگوی فنی')}
            </button>
          </div>
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="space-y-2 pb-6 border-b border-[#E2E3E0]">
            <div className="flex items-center justify-between gap-2 text-xs text-[#585B60]">
              <span>
                {product.brand} · <span className="font-mono-num">{variant.sku}</span>
              </span>
              {avgRating !== null && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="inline-flex items-center gap-1 text-[#141517] font-mono-num"
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(avgRating)}{' '}
                  ({num(reviews.length)})
                </button>
              )}
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111214] leading-tight text-balance">
              {title}
            </h1>
            <div className="pt-2 flex items-baseline gap-3 font-mono-num">
              <span className="text-2xl text-[#141517]">{money(effectiveUnitCents)}</span>
              {product.compareAtPriceCents && product.compareAtPriceCents > effectiveUnitCents && (
                <span className="text-sm text-[#787C82] line-through">
                  {money(product.compareAtPriceCents)}
                </span>
              )}
            </div>
            <p className="text-sm text-[#585B60] leading-relaxed pt-2">{description}</p>
          </div>

          {/* Variants & Size Guide */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <span className="text-[#55585E]">
                {t('Size / Color', 'سایز / رنگ')}:{' '}
                <strong className="font-medium text-[#111214]">
                  {locale === 'fa' ? variant.labelFa : variant.labelEn}
                </strong>
              </span>
              <div className="flex items-center gap-3">
                {product.category !== 'accessories' && (
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[#111214] underline underline-offset-4 hover:text-[#C8102E]"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>{t('Size guide', 'راهنمای سایز')}</span>
                  </button>
                )}
                <span className={stock > 0 ? (stock <= 4 ? 'text-[#8F5B00]' : 'text-[#135D3B]') : 'text-[#B42318]'}>
                  {stock > 0
                    ? t(`${num(stock)} available`, `${num(stock)} عدد موجود`)
                    : t('Out of stock', 'ناموجود')}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVariantIdx(idx);
                    setQty(1);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs border transition-colors ${
                    idx === variantIdx
                      ? 'border-[#111214] bg-[#111214] text-white'
                      : 'border-[#C9CBC6] bg-white text-[#111214] hover:border-[#111214]'
                  }`}
                >
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 border ${
                      idx === variantIdx ? 'border-white/70' : 'border-[#111214]/30'
                    }`}
                    style={{ backgroundColor: v.colorHex }}
                  />
                  <span className="font-mono-num">
                    {product.category === 'accessories' ? (locale === 'fa' ? v.labelFa : v.labelEn) : v.size}
                  </span>
                </button>
              ))}
            </div>

            <AnimatePresence initial={false}>
              {sizeGuideOpen && product.category !== 'accessories' && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="bg-white border border-[#E3E3DF] p-4 text-xs space-y-2"
                >
                <div className="bg-[#F8F8F6] border border-[#E3E3DF] p-3.5 space-y-3 mb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#111214]">
                      <Compass className="w-3.5 h-3.5 text-[#C8102E]" />
                      {t('Interactive Fit Advisor', 'مشاور هوشمند انتخاب سایز')}
                    </span>
                    <span className="text-[11px] text-[#787C82]">
                      {t('Estimate', 'تخمین دقیق')}
                    </span>
                  </div>

                  {product.category === 'footwear' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label htmlFor="fit-foot-cm" className="text-[#55585E]">
                          {t('Heel-to-toe foot length', 'طول کف پا (پاشنه تا پنجه)')}
                        </label>
                        <span className="font-mono-num font-medium text-[#111214]">
                          {new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          }).format(footCm)}{' '}
                          cm
                        </span>
                      </div>
                      <input
                        id="fit-foot-cm"
                        type="range"
                        min={24.0}
                        max={29.0}
                        step={0.1}
                        value={footCm}
                        onChange={(e) => setFootCm(Number(e.target.value))}
                        className="w-full accent-[#C8102E]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <label htmlFor="fit-height" className="text-[#55585E]">{t('Height', 'قد')}</label>
                            <span className="font-mono-num font-medium text-[#111214]">{num(heightCm)} cm</span>
                          </div>
                          <input
                            id="fit-height"
                            type="range"
                            min={155}
                            max={205}
                            step={1}
                            value={heightCm}
                            onChange={(e) => setHeightCm(Number(e.target.value))}
                            className="w-full accent-[#C8102E]"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <label htmlFor="fit-weight" className="text-[#55585E]">{t('Weight', 'وزن')}</label>
                            <span className="font-mono-num font-medium text-[#111214]">{num(weightKg)} kg</span>
                          </div>
                          <input
                            id="fit-weight"
                            type="range"
                            min={48}
                            max={115}
                            step={1}
                            value={weightKg}
                            onChange={(e) => setWeightKg(Number(e.target.value))}
                            className="w-full accent-[#C8102E]"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#55585E]">{t('Preferred fit', 'فرم دلخواه')}</span>
                        <div className="inline-flex border border-[#C9CBC6] bg-white">
                          {(
                            [
                              ['slim', t('Fitted', 'جذب')],
                              ['regular', t('Regular', 'استاندارد')],
                              ['relaxed', t('Relaxed', 'آزاد')],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setFitPref(key)}
                              className={`px-2.5 py-1 text-[11px] transition-colors ${
                                fitPref === key
                                  ? 'bg-[#111214] text-white font-medium'
                                  : 'text-[#55585E] hover:text-[#111214]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {isRelaxedHoodie && (
                        <p className="text-[11px] text-[#787C82]">
                          {t(
                            'Note: This silhouette is already cut in a relaxed boxy drape — factored into the suggestion.',
                            'توجه: این مدل دارای برش آزاد (باکسی) است و در پیشنهاد زیر لحاظ شده است.',
                          )}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-[#E3E3DF] flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-[#55585E] block">
                        {t('Recommended size', 'سایز پیشنهادی')}
                      </span>
                      <span className="font-mono-num text-base font-bold text-[#111214]">
                        {recommendedLabel}
                      </span>
                    </div>
                    {matchedRecommendedIdx >= 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setVariantIdx(matchedRecommendedIdx);
                          setQty(1);
                          setSizeGuideOpen(false);
                          pushToast({
                            tone: 'ok',
                            message: t(`Selected size ${recommendedLabel}.`, `سایز ${recommendedLabel} انتخاب شد.`),
                          });
                        }}
                        className="px-3.5 py-2 text-[11px] font-medium bg-[#0A0B0D] text-white hover:bg-[#C8102E] transition-colors whitespace-nowrap"
                      >
                        {t(`Select ${recommendedLabel}`, `انتخاب ${recommendedLabel}`)}
                      </button>
                    )}
                  </div>
                </div>

                <p className="font-medium text-[#111214]">
                  {product.category === 'footwear'
                    ? t('Footwear EU Size Guide (Foot Length)', 'راهنمای سایز کفش (طول کف پا)')
                    : t('Apparel Size Guide (cm)', 'راهنمای سایز پوشاک (سانتی‌متر)')}
                </p>
                {product.category === 'footwear' ? (
                  <table className="w-full text-start font-mono-num border-t border-[#E3E3DF]">
                    <thead>
                      <tr className="text-[#55585E] border-b border-[#E3E3DF]">
                        <th className="py-1.5 text-start font-normal">EU</th>
                        <th className="py-1.5 text-start font-normal">UK</th>
                        <th className="py-1.5 text-start font-normal">US</th>
                        <th className="py-1.5 text-start font-normal">{t('Foot (cm)', 'طول پا')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E3DF]">
                      {[
                        ['40', '6.5', '7.5', '25.3'],
                        ['41', '7.5', '8.5', '26.0'],
                        ['42', '8', '9', '26.7'],
                        ['43', '9', '10', '27.3'],
                        ['44', '9.5', '10.5', '28.0'],
                      ].map(([eu, uk, us, cm]) => {
                        const isRec = eu === normalizedRecSize;
                        return (
                          <tr key={eu} className={isRec ? 'bg-[#F8F8F6] text-[#111214] font-medium' : ''}>
                            <td className={`py-1.5 font-medium ${isRec ? 'text-[#C8102E]' : ''}`}>{eu}</td>
                            <td className="py-1.5">{uk}</td>
                            <td className="py-1.5">{us}</td>
                            <td className="py-1.5">{cm} cm</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-start font-mono-num border-t border-[#E3E3DF]">
                    <thead>
                      <tr className="text-[#55585E] border-b border-[#E3E3DF]">
                        <th className="py-1.5 text-start font-normal">{t('Size', 'سایز')}</th>
                        <th className="py-1.5 text-start font-normal">{t('Chest', 'دور سینه')}</th>
                        <th className="py-1.5 text-start font-normal">{t('Waist', 'دور کمر')}</th>
                        <th className="py-1.5 text-start font-normal">{t('Length', 'قد لباس')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E3DF]">
                      {[
                        ['S', '92–96', '78–82', '70'],
                        ['M', '97–101', '83–87', '72'],
                        ['L', '102–107', '88–93', '74'],
                        ['XL', '108–114', '94–100', '76'],
                      ].map(([sz, chest, waist, len]) => {
                        const isRec = sz === normalizedRecSize;
                        return (
                          <tr key={sz} className={isRec ? 'bg-[#F8F8F6] text-[#111214] font-medium' : ''}>
                            <td className={`py-1.5 font-medium ${isRec ? 'text-[#C8102E]' : ''}`}>{sz}</td>
                            <td className="py-1.5">{chest}</td>
                            <td className="py-1.5">{waist}</td>
                            <td className="py-1.5">{len}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Subscription toggle (for eligible care kits / refills) */}
          {product.subscriptionEligible && (
            <div className="border border-[#E3E3DF] bg-white divide-y divide-[#E3E3DF] text-xs">
              <label className="flex items-center justify-between p-3.5 cursor-pointer">
                <span className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    name="purchase-type"
                    checked={!isSubscription}
                    onChange={() => setIsSubscription(false)}
                    className="accent-[#C8102E]"
                  />
                  <span>{t('One-time purchase', 'خرید یک‌باره')}</span>
                </span>
                <span className="font-mono-num">{money(variant.priceCents)}</span>
              </label>
              <div className="p-3.5 space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="purchase-type"
                      checked={isSubscription}
                      onChange={() => setIsSubscription(true)}
                      className="accent-[#C8102E]"
                    />
                    <span>
                      {t(
                        `Subscribe & save ${product.subscriptionDiscountPct}%`,
                        `اشتراک دوره‌ای (${product.subscriptionDiscountPct}٪ تخفیف)`,
                      )}
                    </span>
                  </span>
                  <span className="font-mono-num text-[#135D3B]">
                    {money(
                      variant.priceCents -
                        Math.round((variant.priceCents * product.subscriptionDiscountPct) / 100),
                    )}
                  </span>
                </label>
                {isSubscription && (
                  <select
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-[#C9CBC6] bg-[#F7F7F5]"
                  >
                    <option value={30}>{t('Deliver every 30 days', 'ارسال هر ۳۰ روز')}</option>
                    <option value={60}>{t('Deliver every 60 days', 'ارسال هر ۶۰ روز')}</option>
                    <option value={90}>{t('Deliver every 90 days', 'ارسال هر ۹۰ روز')}</option>
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Quantity + Primary Buy CTA */}
          <div className="flex gap-3">
            <div className="inline-flex items-center border border-[#C9CBC6] bg-white">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label={t('Decrease quantity', 'کاهش')}
                className="w-11 h-12 flex items-center justify-center hover:bg-[#F7F7F5]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-sm font-mono-num">{num(qty)}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, stock), 20, q + 1))}
                aria-label={t('Increase quantity', 'افزایش')}
                className="w-11 h-12 flex items-center justify-center hover:bg-[#F7F7F5]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <MagneticButton className="flex-1" strength={0.12}>
              <button
                type="button"
                disabled={stock <= 0}
                onClick={handleAdd}
                className="btn-sheen w-full h-12 px-6 text-sm font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:bg-[#C9CBC6] transition-colors"
              >
                {stock <= 0
                  ? t('Out of stock', 'ناموجود')
                  : `${t('Add to bag', 'افزودن به سبد')} · ${money(effectiveUnitCents * qty)}`}
              </button>
            </MagneticButton>
          </div>

          {/* Secondary utility actions */}
          <div className="flex items-center justify-between gap-4 pt-1 text-xs text-[#55585E]">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className={`inline-flex items-center gap-1.5 hover:text-[#111214] ${isWished ? 'text-[#C8102E]' : ''}`}
            >
              <Heart className="w-4 h-4" fill={isWished ? 'currentColor' : 'none'} />
              <span>{isWished ? t('Saved', 'ذخیره‌شده') : t('Save to list', 'ذخیره')}</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCompare(product.id)}
              className={`inline-flex items-center gap-1.5 hover:text-[#111214] ${isCompared ? 'text-[#C8102E]' : ''}`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>{isCompared ? t('In comparison', 'در لیست مقایسه') : t('Compare', 'مقایسه')}</span>
            </button>
            <button type="button" onClick={handleShare} className="inline-flex items-center gap-1.5 hover:text-[#111214]">
              <Share2 className="w-4 h-4" />
              <span>{t('Share', 'اشتراک‌گذاری')}</span>
            </button>
          </div>

          {/* Highlights */}
          <div className="pt-6 border-t border-[#E3E3DF] space-y-2.5">
            {highlights.map((h, i) => (
              <p key={i} className="text-xs text-[#55585E] flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[#C8102E] shrink-0 mt-0.5" />
                <span>{h}</span>
              </p>
            ))}
          </div>

          {/* Vendor & assurance line */}
          <div className="pt-5 border-t border-[#E2E3E0] text-xs text-[#585B60] space-y-1">
            {vendor && (
              <p>
                {t('Fulfilled with', 'استودیو سازنده')}:{' '}
                <strong className="font-medium text-[#141517]">
                  {locale === 'fa' ? vendor.nameFa : vendor.nameEn}
                </strong>{' '}
                ({vendor.city})
              </p>
            )}
            <p>
              {t(
                `${product.warrantyMonths}-month warranty · ${product.returnDays}-day returns · Estimated dispatch 3–6 business days`,
                `گارانتی ${num(product.warrantyMonths)} ماهه · بازگشت تا ${num(product.returnDays)} روز · ارسال ۳ تا ۶ روز کاری`,
              )}
            </p>
          </div>

          {/* Frequently Bought Together */}
          {bundlePartner && bundlePartnerVariant && (
            <div className="pt-6 border-t border-[#E2E3E0] space-y-3">
              <p className="text-xs font-medium text-[#141517]">
                {t('Frequently bought together', 'معمولاً با هم خریداری می‌شوند')}
              </p>
              <div className="p-4 bg-white border border-[#E2E3E0] flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => navigate(`/product/${bundlePartner.slug}`)}
                  className="min-w-0 text-start group"
                >
                  <p className="text-xs font-medium text-[#141517] group-hover:text-[#C8102E] transition-colors truncate">
                    {locale === 'fa' ? bundlePartner.titleFa : bundlePartner.titleEn}
                  </p>
                  <p className="text-xs text-[#585B60] font-mono-num">
                    + {money(bundlePartnerVariant.priceCents)}
                  </p>
                </button>
                {(() => {
                  const partnerStock =
                    inventoryBySku[bundlePartnerVariant.sku]?.availableStock ??
                    bundlePartnerVariant.defaultStock;
                  const canAddBoth = stock > 0 && partnerStock > 0;
                  return (
                    <button
                      type="button"
                      disabled={!canAddBoth}
                      onClick={() => {
                        if (!canAddBoth) return;
                        handleAdd();
                        addToCart(
                          {
                            productId: bundlePartner.id,
                            variantId: bundlePartnerVariant.id,
                            sku: bundlePartnerVariant.sku,
                            quantity: 1,
                          },
                          false,
                        );
                      }}
                      className="px-3.5 py-2 text-xs border border-[#141517] text-[#141517] hover:bg-[#141517] hover:text-white disabled:border-[#C9CBC6] disabled:text-[#9A9DA2] disabled:hover:bg-transparent transition-colors whitespace-nowrap"
                    >
                      {canAddBoth ? t('Add both', 'افزودن هر دو') : t('Sold out', 'ناموجود')}
                    </button>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detail Tabs: Specs / Shipping / Reviews / Q&A */}
      <section className="mt-20 pt-10 border-t border-[#E2E3E0]">
        <div className="flex items-center gap-8 border-b border-[#E2E3E0] overflow-x-auto">
          {(
            [
              ['specs', t('Specifications', 'مشخصات فنی')],
              ['shipping', t('Shipping & Returns', 'ارسال و بازگشت')],
              ['reviews', `${t('Reviews', 'دیدگاه‌ها')} (${num(reviews.length)})`],
              ['qa', `${t('Q&A', 'پرسش و پاسخ')} (${num(questions.length)})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative pb-3.5 text-sm whitespace-nowrap transition-colors ${
                activeTab === id
                  ? 'text-[#141517] font-medium'
                  : 'text-[#585B60] hover:text-[#141517]'
              }`}
            >
              {label}
              {activeTab === id && (
                <motion.span
                  layoutId="pdp-tab-rule"
                  transition={SPRING_SNAPPY}
                  className="absolute bottom-0 inset-x-0 h-[2px] bg-[#C8102E]"
                />
              )}
            </button>
          ))}
        </div>

        <div className="pt-8 max-w-4xl">
          {activeTab === 'specs' && (
            <div className="space-y-4">
              <dl className="divide-y divide-[#E2E3E0] border-b border-[#E2E3E0]">
                {product.specs.map((s, idx) => (
                  <div key={idx} className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                    <dt className="text-[#585B60]">{locale === 'fa' ? s.labelFa : s.labelEn}</dt>
                    <dd className="sm:col-span-2 text-[#141517] font-mono-num">
                      {locale === 'fa' ? s.valueFa : s.valueEn}
                    </dd>
                  </div>
                ))}
                <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                  <dt className="text-[#585B60]">{t('Warranty', 'گارانتی')}</dt>
                  <dd className="sm:col-span-2 text-[#141517]">
                    {t(`${product.warrantyMonths} months`, `${num(product.warrantyMonths)} ماه`)}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-[#787C82]">
                {t(
                  'Reference catalog specifications; administrators can update exact measurements from the Operations Console.',
                  'مشخصات مرجع کاتالوگ؛ مدیران می‌توانند مقادیر دقیق را در پنل مدیریت به‌روزرسانی کنند.',
                )}
              </p>
            </div>
          )}

          {activeTab === 'shipping' && (
            <div className="space-y-4 text-sm text-[#585B60] leading-relaxed">
              <p>
                {t(
                  'Standard tracked courier shipping is $14 USD equivalent (3–6 business days) and complimentary on orders above $200 USD equivalent. Express Air (1–3 days) and VIP Boutique Courier (1–2 days) are selectable during checkout.',
                  'هزینه ارسال استاندارد با رهگیری معادل ۱۴ دلار (۳ تا ۶ روز کاری) و برای سفارش‌های بالای ۲۰۰ دلار رایگان است. ارسال سریع هوایی (۱ تا ۳ روز) و پیک ویژه بوتیک در مرحله تسویه قابل انتخاب هستند.',
                )}
              </p>
              <p>
                {t(
                  'Unworn apparel and footwear may be exchanged for another size or returned within 30 days of delivery in original packaging with tags from Account → Orders.',
                  'پوشاک و کفش‌های استفاده‌نشده تا ۳۰ روز پس از تحویل در بسته‌بندی اصلی همراه با تگ از بخش حساب کاربری ← سفارش‌ها قابل تعویض سایز یا مرجوعی هستند.',
                )}
              </p>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-10">
              {reviews.length === 0 ? (
                <p className="text-sm text-[#55585E]">
                  {t(
                    'No customer reviews yet. We never publish placeholder or fabricated reviews.',
                    'هنوز دیدگاهی برای این محصول ثبت نشده است. هیچ نظر ساختگی در آرسنال نمایش داده نمی‌شود.',
                  )}
                </p>
              ) : (
                <div className="divide-y divide-[#E2E3E0]">
                  {reviews.map((r) => (
                    <article key={r.id} className="py-5 space-y-2">
                      <div className="flex items-center justify-between gap-4 text-xs text-[#585B60]">
                        <span>
                          <strong className="text-[#141517] font-medium">{r.authorName}</strong>
                          {r.verifiedPurchase && ` · ${t('Verified purchase', 'خریدار تأییدشده')}`}
                        </span>
                        <span className="font-mono-num">{formatDate(r.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[#141517]">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5" fill={i < r.rating ? 'currentColor' : 'none'} />
                        ))}
                      </div>
                      <h3 className="text-sm font-medium text-[#141517]">{r.title}</h3>
                      <p className="text-sm text-[#585B60] leading-relaxed">{r.body}</p>
                    </article>
                  ))}
                </div>
              )}

              <div className="pt-6 border-t border-[#E2E3E0]">
                {user ? (
                  <form onSubmit={submitReview} className="space-y-4 max-w-xl">
                    <h3 className="text-base font-medium text-[#141517]">
                      {t('Write a review', 'ثبت دیدگاه')}
                    </h3>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRevRating(n)}
                          aria-label={`${n} stars`}
                          className={`p-1 ${n <= revRating ? 'text-[#141517]' : 'text-[#C9CBC6]'}`}
                        >
                          <Star className="w-5 h-5" fill={n <= revRating ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={140}
                      value={revTitle}
                      onChange={(e) => setRevTitle(e.target.value)}
                      placeholder={t('Summary headline', 'عنوان کوتاه دیدگاه')}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9CBC6]"
                    />
                    <textarea
                      required
                      minLength={5}
                      maxLength={2000}
                      rows={4}
                      value={revBody}
                      onChange={(e) => setRevBody(e.target.value)}
                      placeholder={t('Share material, fit, or finish impressions...', 'تجربه خود را بنویسید...')}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C9CBC6]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6]"
                    >
                      {t('Publish review', 'ارسال دیدگاه')}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3 max-w-md">
                    <AuthErrorNotice />
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="px-5 py-2.5 text-xs font-medium border border-[#111214] text-[#111214] hover:bg-[#111214] hover:text-white transition-colors"
                    >
                      {t('Sign in with Google to write a review', 'برای ثبت دیدگاه وارد شوید')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'qa' && (
            <div className="space-y-8">
              {questions.length === 0 ? (
                <p className="text-sm text-[#55585E]">
                  {t('No questions asked yet.', 'هنوز پرسشی ثبت نشده است.')}
                </p>
              ) : (
                <div className="divide-y divide-[#E3E3DF]">
                  {questions.map((q) => (
                    <div key={q.id} className="py-5 space-y-2">
                      <p className="text-sm font-medium text-[#111214]">{q.question}</p>
                      <p className="text-xs text-[#787C82]">
                        {q.authorName} · {formatDate(q.createdAt)}
                      </p>
                      {q.answer ? (
                        <div className="mt-3 p-4 bg-white border border-[#E3E3DF] text-sm text-[#55585E]">
                          <p className="text-xs font-medium text-[#111214] mb-1">
                            {q.answeredBy || t('Arsenal Specialist', 'کارشناس آرسنال')}
                          </p>
                          {q.answer}
                        </div>
                      ) : (
                        <p className="text-xs text-[#8F5B00]">{t('Awaiting staff response.', 'در انتظار پاسخ کارشناس.')}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-6 border-t border-[#E3E3DF]">
                {user ? (
                  <form onSubmit={submitQuestion} className="flex flex-col sm:flex-row gap-3 max-w-xl">
                    <input
                      type="text"
                      required
                      minLength={4}
                      maxLength={800}
                      value={qaInput}
                      onChange={(e) => setQaInput(e.target.value)}
                      placeholder={t('Ask a question about fit, material, or stock...', 'پرسش خود را درباره سایز، جنس یا موجودی بنویسید...')}
                      className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#C9CBC6]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 text-xs font-medium bg-[#111214] text-white hover:bg-[#C8102E] whitespace-nowrap"
                    >
                      {t('Ask question', 'ارسال پرسش')}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3 max-w-md">
                    <AuthErrorNotice />
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="px-5 py-2.5 text-xs font-medium border border-[#141517] text-[#141517]"
                    >
                      {t('Sign in to ask a question', 'برای ارسال پرسش وارد شوید')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-20 pt-10 border-t border-[#E3E3DF]">
          <h2 className="font-display text-3xl font-bold text-[#111214] mb-8">
            {t('Related Items', 'محصولات مرتبط')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Compact Sticky Mobile Buy Bar (<= 56px, respects 15% mobile sticky cap) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0A0B0D]/95 backdrop-blur-md text-white border-t border-white/15 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-white truncate">{title}</p>
          <p className="text-xs font-mono-num text-[#D1D5DC]">
            {money(effectiveUnitCents)} · {variant.size}
          </p>
        </div>
        <button
          type="button"
          disabled={stock <= 0}
          onClick={handleAdd}
          className="px-5 py-2.5 text-xs font-medium bg-[#C8102E] hover:bg-[#A20C24] disabled:bg-[#55585E] text-white whitespace-nowrap shrink-0 transition-colors"
        >
          {stock <= 0 ? t('Sold out', 'ناموجود') : t('Add to bag', 'افزودن به سبد')}
        </button>
      </div>

      {/* Animated Fullscreen Lightbox */}
      <AnimatePresence>
        {lightboxOpen && (variant.imageUrl ?? product.imageUrl) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-[#0A0B0D]/95 backdrop-blur-sm flex items-center justify-center p-6"
            role="dialog"
            aria-modal="true"
            aria-label={t('Fullscreen gallery', 'نمایش تمام‌صفحه')}
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label={t('Close fullscreen', 'بستن')}
              className="absolute top-6 end-6 w-11 h-11 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            {(() => {
              const fullSrc = variant.imageUrl ?? product.imageUrl ?? '';
              const webpSrc = toWebpUrl(fullSrc);
              return (
                <motion.div
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.96, opacity: 0 }}
                  transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[90vh] max-w-[90vw] flex items-center justify-center"
                >
                  <picture>
                    {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
                    <img
                      src={fullSrc}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="max-h-[90vh] max-w-[90vw] object-contain"
                    />
                  </picture>
                </motion.div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
