import type {
  CartItem,
  CartQuote,
  CategoryId,
  Coupon,
  Currency,
  InventoryRecord,
  Locale,
  Product,
  QuoteLineResult,
  ShippingMethod,
} from '../types/commerce.ts';
import {
  CURRENCY_RATES,
  FREE_SHIPPING_THRESHOLD_CENTS,
  GIFT_WRAP_CENTS,
  SHIPPING_METHODS,
  TAX_RATES_BY_COUNTRY,
} from './catalog.ts';

function parseCouponBoundaryMs(raw: string | undefined, edge: 'start' | 'end'): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = new Date(edge === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = new Date(trimmed).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Pure deterministic commerce pricing engine.
 * All intermediate calculations use integer USD cents to avoid floating-point drift.
 */
export function calculateCartQuote(params: {
  items: CartItem[];
  products: Product[];
  inventoryBySku?: Record<string, InventoryRecord>;
  coupon?: Coupon | null;
  couponCodeAttempted?: string;
  customerEmail?: string | null;
  nowMs?: number;
  country?: string;
  shippingMethod?: ShippingMethod;
  giftWrap?: boolean;
  currency?: Currency;
}): CartQuote {
  const {
    items,
    products,
    inventoryBySku = {},
    coupon = null,
    couponCodeAttempted,
    customerEmail = null,
    nowMs = Date.now(),
    country = 'US',
    shippingMethod = 'standard',
    giftWrap = false,
    currency = 'USD',
  } = params;

  const productMap = new Map<string, Product>();
  for (const p of products) {
    if (!p.archived) productMap.set(p.id, p);
  }

  const lines: QuoteLineResult[] = [];
  const cumulativeQtyBySku = new Map<string, number>();
  let subtotalCents = 0;
  let totalUnits = 0;
  let hasOutOfStock = false;

  for (const raw of items) {
    const qty = Math.max(0, Math.min(20, Math.floor(Number(raw.quantity) || 0)));
    if (qty <= 0) continue;
    const product = productMap.get(raw.productId);
    if (!product) continue;
    const variant =
      product.variants.find((v) => v.id === raw.variantId || v.sku === raw.sku) ??
      product.variants[0];
    if (!variant) continue;

    const inv = inventoryBySku[variant.sku];
    const availableStock = inv ? Math.max(0, inv.availableStock) : Math.max(0, variant.defaultStock);
    const totalSkuQty = (cumulativeQtyBySku.get(variant.sku) ?? 0) + qty;
    cumulativeQtyBySku.set(variant.sku, totalSkuQty);
    const inStock = availableStock >= totalSkuQty;
    if (!inStock) hasOutOfStock = true;

    const isSub = Boolean(raw.isSubscription && product.subscriptionEligible);
    const subPct = isSub ? Math.max(0, Math.min(50, product.subscriptionDiscountPct || 0)) : 0;
    const unitDiscount = Math.round((variant.priceCents * subPct) / 100);
    const effectiveUnit = variant.priceCents - unitDiscount;
    const lineTotal = effectiveUnit * qty;

    subtotalCents += lineTotal;
    totalUnits += qty;

    lines.push({
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      vendorId: product.vendorId,
      titleEn: product.titleEn,
      titleFa: product.titleFa,
      variantLabelEn: variant.labelEn,
      variantLabelFa: variant.labelFa,
      unitPriceCents: effectiveUnit,
      quantity: qty,
      lineTotalCents: lineTotal,
      imageUrl: variant.imageUrl ?? product.imageUrl,
      inStock,
      availableStock,
      isSubscription: isSub,
      subscriptionDiscountCents: unitDiscount * qty,
    });
  }

  // Automatic volume privilege: 5% off when ordering 3+ units
  let automaticDiscountCents = 0;
  let automaticDiscountReason: string | null = null;
  if (totalUnits >= 3 && subtotalCents > 0) {
    automaticDiscountCents = Math.round(subtotalCents * 0.05);
    automaticDiscountReason = '5% multi-piece privilege (3+ units)';
  }

  // Coupon evaluation
  let couponDiscountCents = 0;
  let couponApplied: string | null = null;
  let couponError: string | null = null;
  let couponGrantsFreeShipping = false;

  const trimmedCode = (couponCodeAttempted ?? '').trim().toUpperCase();
  if (trimmedCode) {
    const startMs = parseCouponBoundaryMs(coupon?.startsAt, 'start');
    const expiryMs = parseCouponBoundaryMs(coupon?.expiresAt, 'end');
    const restrictedEmail = coupon?.allowedEmail?.trim().toLowerCase() ?? '';
    const buyerEmail = (customerEmail ?? '').trim().toLowerCase();

    if (!coupon || coupon.code.toUpperCase() !== trimmedCode) {
      couponError = 'Coupon code not found.';
    } else if (!coupon.active) {
      couponError = 'This coupon is currently inactive.';
    } else if (startMs !== null && startMs > nowMs) {
      couponError = 'This coupon is not active yet.';
    } else if (expiryMs !== null && expiryMs < nowMs) {
      couponError = 'This coupon has expired.';
    } else if (coupon.maxUses && coupon.maxUses > 0 && (coupon.usedCount ?? 0) >= coupon.maxUses) {
      couponError = 'This coupon has reached its redemption limit.';
    } else if (restrictedEmail && (!buyerEmail || buyerEmail !== restrictedEmail)) {
      couponError = buyerEmail
        ? 'This private coupon is assigned to a different email address.'
        : 'Sign in with the eligible email address to use this private coupon.';
    } else if (subtotalCents < coupon.minSubtotalCents) {
      couponError = `Minimum subtotal of $${(coupon.minSubtotalCents / 100).toFixed(0)} required.`;
    } else {
      couponApplied = coupon.code.toUpperCase();
      if (coupon.type === 'percent') {
        const pct = Math.max(0, Math.min(80, coupon.value));
        couponDiscountCents = Math.round((subtotalCents * pct) / 100);
      } else if (coupon.type === 'fixed') {
        couponDiscountCents = Math.min(subtotalCents, Math.max(0, coupon.value));
      } else if (coupon.type === 'free_shipping') {
        couponGrantsFreeShipping = true;
      }
    }
  }

  // Anti-stacking: when coupon.noStacking is true, apply strictly the higher of coupon vs automatic discount
  let discountCents = 0;
  let finalAutoCents = automaticDiscountCents;
  let finalCouponCents = couponDiscountCents;
  let finalAutoReason = automaticDiscountReason;

  if (coupon && couponApplied && coupon.noStacking && automaticDiscountCents > 0) {
    if (couponDiscountCents >= automaticDiscountCents) {
      finalAutoCents = 0;
      finalAutoReason = null;
      discountCents = couponDiscountCents;
    } else {
      finalCouponCents = 0;
      couponApplied = null;
      couponError = 'Automatic 5% privilege saves more and cannot stack with this coupon.';
      discountCents = automaticDiscountCents;
    }
  } else {
    discountCents = Math.min(subtotalCents, finalAutoCents + finalCouponCents);
  }

  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);
  const giftWrapCents = giftWrap && lines.length > 0 ? GIFT_WRAP_CENTS : 0;

  const methodCfg = SHIPPING_METHODS[shippingMethod] ?? SHIPPING_METHODS.standard;
  const qualifiesFreeStandard =
    discountedSubtotal >= FREE_SHIPPING_THRESHOLD_CENTS || couponGrantsFreeShipping;
  let shippingCents = 0;
  if (lines.length > 0) {
    if (shippingMethod === 'standard' && qualifiesFreeStandard) {
      shippingCents = 0;
    } else {
      shippingCents = methodCfg.baseCents;
    }
  }

  const freeShippingRemainingCents = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD_CENTS - discountedSubtotal,
  );

  const normalizedCountry = (country || 'US').trim().toUpperCase();
  const taxRate = TAX_RATES_BY_COUNTRY[normalizedCountry] ?? 0.08;
  const taxableBase = discountedSubtotal + giftWrapCents;
  const taxCents = Math.round(taxableBase * taxRate);

  const totalCents = Math.max(0, discountedSubtotal + giftWrapCents + shippingCents + taxCents);

  return {
    lines,
    subtotalCents,
    automaticDiscountCents: finalAutoCents,
    automaticDiscountReason: finalAutoReason,
    couponDiscountCents: finalCouponCents,
    couponApplied,
    couponError,
    discountCents,
    giftWrapCents,
    shippingCents,
    freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
    freeShippingRemainingCents,
    taxRate,
    taxCents,
    totalCents,
    currency,
    estimatedDeliveryDays: methodCfg.days,
    hasOutOfStock,
  };
}

export function formatMoney(usdCents: number, currency: Currency, locale: Locale): string {
  const cfg = CURRENCY_RATES[currency] ?? CURRENCY_RATES.USD;
  const converted = (usdCents / 100) * cfg.rate;
  const intlLocale = locale === 'fa' ? 'fa-IR' : 'en-US';
  if (currency === 'IRR') {
    const rounded = Math.round(converted / 1000) * 1000;
    const formatted = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 0 }).format(rounded);
    return locale === 'fa' ? `${formatted} ریال` : `IRR ${formatted}`;
  }
  const formatted = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(converted);
  return locale === 'fa' ? `${formatted} ${cfg.symbol.trim()}` : `${cfg.symbol}${formatted}`;
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US').format(value);
}

// ---------------------------------------------------------------------------
// Search Engine (Full-text, Synonym Expansion EN/FA, Typo-Tolerant Levenshtein)
// ---------------------------------------------------------------------------
const SYNONYM_GROUPS: string[][] = [
  ['jersey', 'shirt', 'kit', 'top', 'home', 'away', 'third', 'marble', 'matchday', 'پیراهن', 'تیشرت', 'کیت', 'لباس', 'فرم', 'سوم', 'کرم'],
  ['shoe', 'shoes', 'sneaker', 'sneakers', 'runner', 'trainer', 'court', 'footwear', 'کفش', 'کتانی', 'کتونی', 'اسنیکر', 'کورت'],
  ['boot', 'boots', 'cleat', 'cleats', 'stud', 'football', 'soccer', 'futsal', 'turf', 'indoor', 'استوک', 'فوتبال', 'سالنی', 'فوتسال', 'چمن'],
  ['jacket', 'coat', 'parka', 'shell', 'raincoat', 'waterproof', 'outerwear', 'track', 'anthem', 'windbreaker', 'کاپشن', 'گرمکن', 'ژاکت', 'سوئیشرت', 'بارانی', 'ضدآب', 'بادگیر'],
  ['hoodie', 'sweatshirt', 'fleece', 'pullover', 'knit', 'knitwear', 'sweater', 'merino', 'halfzip', 'streetwear', 'هودی', 'دورس', 'سویشرت', 'بلوز', 'بافت', 'پلیور', 'مرینو'],
  ['trouser', 'trousers', 'pant', 'pants', 'jogger', 'trackpant', 'شلوار', 'اسلش'],
  ['sock', 'socks', 'care', 'cleaner', 'brush', 'accessory', 'accessories', 'جوراب', 'مراقبت', 'واکس', 'اکسسوری'],
  ['bag', 'duffle', 'duffel', 'weekender', 'luggage', 'travel', 'gym', 'ساک', 'کیف', 'مسافرتی', 'باشگاه', 'ورزشی'],
  ['red', 'crimson', 'burgundy', 'redcurrant', 'maroon', 'قرمز', 'زرشکی', 'عنابی'],
  ['black', 'obsidian', 'charcoal', 'dark', 'مشکی', 'سیاه', 'ذغالی', 'تیره'],
  ['white', 'chalk', 'ivory', 'emerald', 'سفید', 'شیری', 'عاجی', 'زمردی'],
  ['gold', 'champagne', 'gum', 'طلایی', 'عسلی'],
  ['leather', 'calfskin', 'suede', 'چرم', 'چرمی', 'جیر'],
  ['cotton', 'organic', 'wool', 'merino', 'پنبه', 'نخی', 'پشم'],
  ['arsenal', 'gunners', 'highbury', 'ashburton', 'cannon', 'آرسنال', 'ارسنال', 'توپچی'],
];

function expandSynonyms(token: string): string[] {
  const lower = token.toLowerCase();
  const out = new Set<string>([lower]);
  for (const group of SYNONYM_GROUPS) {
    if (group.some((w) => w === lower || (lower.length >= 4 && w.startsWith(lower)))) {
      for (const w of group) out.add(w);
    }
  }
  return Array.from(out);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export interface ProductFilterOptions {
  query?: string;
  category?: CategoryId | 'all';
  brand?: string;
  material?: string;
  inStockOnly?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  minRating?: number;
  sort?: 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'name_asc';
  inventoryBySku?: Record<string, InventoryRecord>;
  ratingByProductId?: Record<string, number>;
}

export function getProductTotalStock(
  product: Product,
  inventoryBySku: Record<string, InventoryRecord> = {},
): number {
  return product.variants.reduce((sum, v) => {
    const rec = inventoryBySku[v.sku];
    return sum + (rec ? Math.max(0, rec.availableStock) : Math.max(0, v.defaultStock));
  }, 0);
}

export function filterAndSortProducts(
  products: Product[],
  opts: ProductFilterOptions = {},
): Product[] {
  const active = products.filter((p) => !p.archived);
  const tokens = (opts.query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const scored: Array<{ product: Product; score: number }> = [];

  for (const p of active) {
    if (opts.category && opts.category !== 'all' && p.category !== opts.category) continue;
    if (opts.brand && opts.brand !== 'all' && p.brand !== opts.brand) continue;
    if (opts.material && opts.material !== 'all' && !p.materials.includes(opts.material)) continue;
    if (typeof opts.minPriceCents === 'number' && p.basePriceCents < opts.minPriceCents) continue;
    if (typeof opts.maxPriceCents === 'number' && p.basePriceCents > opts.maxPriceCents) continue;
    if (opts.inStockOnly && getProductTotalStock(p, opts.inventoryBySku) <= 0) continue;
    if (typeof opts.minRating === 'number' && opts.minRating > 0) {
      const avg = opts.ratingByProductId?.[p.id] ?? 0;
      if (avg < opts.minRating) continue;
    }

    let score = p.featured ? 2 : 1;
    if (tokens.length > 0) {
      const haystack = [
        p.titleEn,
        p.titleFa,
        p.summaryEn,
        p.summaryFa,
        p.brand,
        p.category,
        p.collection ?? '',
        ...p.materials,
        ...p.variants.map((v) => `${v.sku} ${v.labelEn} ${v.labelFa}`),
      ]
        .join(' ')
        .toLowerCase();
      const words = haystack.split(/[\s,·/()-]+/).filter(Boolean);

      let matchedTokens = 0;
      for (const tok of tokens) {
        const expanded = expandSynonyms(tok);
        if (expanded.some((term) => haystack.includes(term))) {
          matchedTokens++;
          score += p.titleEn.toLowerCase().includes(tok) || p.titleFa.includes(tok) ? 10 : 4;
          continue;
        }
        // Typo tolerance for words >= 4 chars
        if (tok.length >= 4 && words.some((w) => w.length >= 4 && levenshtein(tok, w) <= 1)) {
          matchedTokens++;
          score += 2;
        }
      }
      if (matchedTokens === 0) continue;
      if (matchedTokens === tokens.length) score += 6;
    }

    scored.push({ product: p, score });
  }

  const sort = opts.sort ?? 'featured';
  scored.sort((a, b) => {
    if (tokens.length > 0 && b.score !== a.score && sort === 'featured') {
      return b.score - a.score;
    }
    switch (sort) {
      case 'price_asc':
        return a.product.basePriceCents - b.product.basePriceCents;
      case 'price_desc':
        return b.product.basePriceCents - a.product.basePriceCents;
      case 'newest':
        return Number(b.product.isNew) - Number(a.product.isNew);
      case 'name_asc':
        return a.product.titleEn.localeCompare(b.product.titleEn);
      case 'featured':
      default:
        return Number(b.product.featured) - Number(a.product.featured);
    }
  });

  return scored.map((s) => s.product);
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = String(now.getUTCFullYear()).slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ARS-${y}${m}${d}-${rand}`;
}

export function sanitizeId(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 120);
}

const STATUS_LABELS: Record<string, { en: string; fa: string }> = {
  // Order statuses
  pending_payment: { en: 'Pending Payment', fa: 'در انتظار پرداخت' },
  confirmed: { en: 'Confirmed', fa: 'تأیید شده' },
  processing: { en: 'Processing', fa: 'در حال آماده‌سازی' },
  packed: { en: 'Packed', fa: 'بسته‌بندی شده' },
  shipped: { en: 'Shipped', fa: 'ارسال شده' },
  delivered: { en: 'Delivered', fa: 'تحویل داده شده' },
  cancel_requested: { en: 'Cancel Requested', fa: 'درخواست لغو' },
  cancelled: { en: 'Cancelled', fa: 'لغو شده' },
  return_requested: { en: 'Return Requested', fa: 'درخواست مرجوعی' },
  refunded: { en: 'Refunded', fa: 'مسترد شده' },
  // Payment statuses
  test_succeeded: { en: 'Paid (Test Mode)', fa: 'پرداخت شده (تستی)' },
  awaiting_verification: { en: 'Awaiting Verification', fa: 'در انتظار تأیید پرداخت' },
  cod_pending: { en: 'Cash on Delivery', fa: 'پرداخت در محل' },
  integration_pending: { en: 'Gateway Pending', fa: 'در انتظار درگاه' },
  paid: { en: 'Paid', fa: 'پرداخت شده' },
  failed: { en: 'Failed', fa: 'ناموفق' },
  // Ticket statuses
  open: { en: 'Open', fa: 'باز' },
  in_progress: { en: 'In Progress', fa: 'در حال بررسی' },
  waiting_customer: { en: 'Waiting on You', fa: 'در انتظار پاسخ شما' },
  resolved: { en: 'Resolved', fa: 'حل شده' },
  closed: { en: 'Closed', fa: 'بسته شده' },
  // Vendor / Application / Allocation statuses
  pending: { en: 'Pending Review', fa: 'در انتظار بررسی' },
  approved: { en: 'Approved', fa: 'تأیید شده' },
  rejected: { en: 'Rejected', fa: 'رد شده' },
  allocated: { en: 'Allocated', fa: 'تخصیص یافته' },
  settled: { en: 'Settled', fa: 'تسویه شده' },
  // Purchase order statuses
  draft: { en: 'Draft', fa: 'پیش‌نویس' },
  ordered: { en: 'Ordered', fa: 'سفارش داده شده' },
  received: { en: 'Received', fa: 'دریافت شده' },
  // Stock movement types
  adjustment: { en: 'Adjustment', fa: 'اصلاح موجودی' },
  transfer: { en: 'Transfer', fa: 'انتقال انبار' },
  receive: { en: 'Receive', fa: 'دریافت کالا' },
  reserve: { en: 'Reserve', fa: 'رزرو سفارش' },
  release: { en: 'Release', fa: 'آزادسازی رزرو' },
  fulfill: { en: 'Fulfill', fa: 'خروج سفارش' },
  // Ticket priorities
  low: { en: 'Low', fa: 'کم' },
  normal: { en: 'Normal', fa: 'عادی' },
  high: { en: 'High', fa: 'بالا' },
  urgent: { en: 'Urgent', fa: 'فوری' },
  // Message sender roles
  staff: { en: 'Staff', fa: 'پشتیبانی' },
  customer: { en: 'Customer', fa: 'مشتری' },
  // Subscription statuses
  active: { en: 'Active', fa: 'فعال' },
  paused: { en: 'Paused', fa: 'متوقف شده' },
};

const PAYMENT_METHOD_LABELS: Record<string, { en: string; fa: string }> = {
  card_test: { en: 'Credit / Debit Card (Test Mode)', fa: 'کارت بانکی بین‌المللی (آزمایشی)' },
  zarinpal_test: { en: 'Zarinpal Gateway IRR (Test Mode)', fa: 'درگاه زرین‌پال ریالی (آزمایشی)' },
  bank_transfer: { en: 'Direct Bank Transfer', fa: 'انتقال بانکی مستقیم' },
  cod: { en: 'Cash on Delivery', fa: 'پرداخت در محل' },
  wallet_pending: { en: 'Digital Wallet (Pending)', fa: 'کیف پول دیجیتال (غیرفعال)' },
};

const CATEGORY_TOPIC_LABELS: Record<string, { en: string; fa: string }> = {
  order: { en: 'Order', fa: 'سفارش' },
  shipping: { en: 'Shipping', fa: 'ارسال' },
  returns: { en: 'Returns', fa: 'مرجوعی' },
  product: { en: 'Product', fa: 'محصول' },
  billing: { en: 'Billing', fa: 'پرداخت و صورتحساب' },
  vendor: { en: 'Vendor', fa: 'فروشندگان' },
  other: { en: 'Other', fa: 'سایر' },
};

export function formatStatusLabel(status: string, locale: Locale): string {
  const entry = STATUS_LABELS[status];
  if (entry) return locale === 'fa' ? entry.fa : entry.en;
  return status.replace(/_/g, ' ');
}

export function formatPaymentMethodLabel(method: string, locale: Locale): string {
  const entry = PAYMENT_METHOD_LABELS[method];
  if (entry) return locale === 'fa' ? entry.fa : entry.en;
  return method.replace(/_/g, ' ');
}

export function formatTopicCategoryLabel(category: string, locale: Locale): string {
  const entry = CATEGORY_TOPIC_LABELS[category];
  if (entry) return locale === 'fa' ? entry.fa : entry.en;
  return category.replace(/_/g, ' ');
}

export function formatCouponError(error: string | null | undefined, locale: Locale): string {
  if (!error) return '';
  if (locale !== 'fa') return error;
  if (error === 'Coupon code not found.') return 'کد تخفیف یافت نشد.';
  if (error === 'This coupon is currently inactive.') return 'این کد تخفیف در حال حاضر غیرفعال است.';
  if (error === 'This coupon is not active yet.') return 'زمان شروع این کد تخفیف هنوز نرسیده است.';
  if (error === 'This coupon has expired.') return 'مهلت استفاده از این کد تخفیف به پایان رسیده است.';
  if (error === 'This coupon has reached its redemption limit.') return 'سقف استفاده از این کد تخفیف تکمیل شده است.';
  if (error === 'This private coupon is assigned to a different email address.') {
    return 'این کد تخفیف خصوصی برای ایمیل دیگری ثبت شده است.';
  }
  if (error === 'Sign in with the eligible email address to use this private coupon.') {
    return 'برای استفاده از این کد تخفیف خصوصی، با ایمیل مجاز وارد حساب خود شوید.';
  }
  if (error === 'Automatic 5% privilege saves more and cannot stack with this coupon.') {
    return 'تخفیف خودکار ۵٪ مبلغ بیشتری کم می‌کند و با این کد قابل تجمیع نیست.';
  }
  const minMatch = /^Minimum subtotal of \$(\d+) required\.$/.exec(error);
  if (minMatch) {
    const amount = Number(minMatch[1]).toLocaleString('fa-IR');
    return `حداقل مبلغ سفارش برای این کد ${amount} دلار است.`;
  }
  return error;
}


