import assert from 'node:assert/strict';
import test from 'node:test';
import { BASELINE_COUPONS, BASELINE_PRODUCTS } from '../src/shared/catalog.ts';
import {
  calculateCartQuote,
  filterAndSortProducts,
  formatCouponError,
  formatMoney,
  formatPaymentMethodLabel,
  formatStatusLabel,
  formatTopicCategoryLabel,
  sanitizeId,
} from '../src/shared/commerce.ts';

test('calculates integer-cent subtotal, tax, and free shipping threshold accurately', () => {
  const boot = BASELINE_PRODUCTS.find((p) => p.id === 'ars-f02-cannon-boot')!; // $240
  const quote = calculateCartQuote({
    items: [{ productId: boot.id, variantId: boot.variants[0].id, sku: boot.variants[0].sku, quantity: 1 }],
    products: BASELINE_PRODUCTS,
    country: 'US',
    shippingMethod: 'standard',
  });
  assert.equal(quote.subtotalCents, 24000);
  assert.equal(quote.shippingCents, 0); // >= $200
  assert.equal(quote.freeShippingRemainingCents, 0);
  assert.equal(quote.taxCents, Math.round(24000 * 0.0825));
  assert.equal(quote.totalCents, 24000 + Math.round(24000 * 0.0825));
});

test('prevents discount stacking and picks the higher discount (coupon vs automatic 5%)', () => {
  const jersey = BASELINE_PRODUCTS.find((p) => p.id === 'ars-j01-home-jersey')!; // $110
  const arsenal10 = BASELINE_COUPONS.find((c) => c.code === 'ARSENAL10')!; // 10%, noStacking
  const quote = calculateCartQuote({
    items: [{ productId: jersey.id, variantId: jersey.variants[0].id, sku: jersey.variants[0].sku, quantity: 3 }],
    products: BASELINE_PRODUCTS,
    coupon: arsenal10,
    couponCodeAttempted: 'arsenal10',
    country: 'DE',
  });
  // 3 * $110 = $330; 10% ($33) > 5% ($16.50), must NOT stack to 15%
  assert.equal(quote.subtotalCents, 33000);
  assert.equal(quote.discountCents, 3300);
  assert.equal(quote.automaticDiscountCents, 0);
  assert.equal(quote.couponApplied, 'ARSENAL10');
});

test('rejects coupon below minimum subtotal and charges standard shipping', () => {
  const kit = BASELINE_PRODUCTS.find((p) => p.id === 'ars-a01-sneaker-care-kit')!; // $38
  const arsenal10 = BASELINE_COUPONS.find((c) => c.code === 'ARSENAL10')!; // min $100
  const quote = calculateCartQuote({
    items: [{ productId: kit.id, variantId: kit.variants[0].id, sku: kit.variants[0].sku, quantity: 1 }],
    products: BASELINE_PRODUCTS,
    coupon: arsenal10,
    couponCodeAttempted: 'ARSENAL10',
    country: 'US',
    shippingMethod: 'standard',
  });
  assert.equal(quote.couponApplied, null);
  assert.ok(quote.couponError?.includes('100'));
  assert.equal(quote.shippingCents, 1400);
});

test('detects out-of-stock quantities via inventory map and clamps invalid quantities', () => {
  const runner = BASELINE_PRODUCTS.find((p) => p.id === 'ars-f01-highbury-runner')!;
  const sku = runner.variants[0].sku;
  const quote = calculateCartQuote({
    items: [{ productId: runner.id, variantId: runner.variants[0].id, sku, quantity: 5 }],
    products: BASELINE_PRODUCTS,
    inventoryBySku: {
      [sku]: {
        sku,
        productId: runner.id,
        variantId: runner.variants[0].id,
        warehouseId: 'wh-tehran',
        availableStock: 2,
        reservedStock: 0,
        incomingStock: 0,
        lowStockThreshold: 3,
      },
    },
  });
  assert.equal(quote.hasOutOfStock, true);
  assert.equal(quote.lines[0].inStock, false);
  assert.equal(quote.lines[0].availableStock, 2);
});

test('applies subscription discount only on eligible products', () => {
  const kit = BASELINE_PRODUCTS.find((p) => p.id === 'ars-a01-sneaker-care-kit')!;
  const jersey = BASELINE_PRODUCTS[0];
  const quote = calculateCartQuote({
    items: [
      { productId: kit.id, variantId: kit.variants[0].id, sku: kit.variants[0].sku, quantity: 1, isSubscription: true },
      { productId: jersey.id, variantId: jersey.variants[0].id, sku: jersey.variants[0].sku, quantity: 1, isSubscription: true },
    ],
    products: BASELINE_PRODUCTS,
  });
  assert.equal(quote.lines[0].isSubscription, true);
  assert.equal(quote.lines[0].unitPriceCents, 3800 - Math.round(3800 * 0.15));
  assert.equal(quote.lines[1].isSubscription, false);
  assert.equal(quote.lines[1].unitPriceCents, 11000);
});

test('search supports synonyms, Persian keywords, and single-character typos', () => {
  const persian = filterAndSortProducts(BASELINE_PRODUCTS, { query: 'کفش' });
  assert.ok(persian.some((p) => p.id === 'ars-f01-highbury-runner'));

  const typo = filterAndSortProducts(BASELINE_PRODUCTS, { query: 'hodie' });
  assert.ok(typo.some((p) => p.id === 'ars-s01-burgundy-hoodie'));

  const synonym = filterAndSortProducts(BASELINE_PRODUCTS, { query: 'sneaker' });
  assert.ok(synonym.some((p) => p.id === 'ars-f01-highbury-runner'));
});

test('formats currency with Persian digits for fa-IR locale', () => {
  const formatted = formatMoney(10000, 'USD', 'fa');
  assert.ok(formatted.includes('۱۰۰'));
  const usd = formatMoney(12550, 'USD', 'en');
  assert.equal(usd, '$125.50');
});

test('detects cumulative stock overflow across duplicate SKU cart lines', () => {
  const court = BASELINE_PRODUCTS.find((p) => p.id === 'ars-f03-court-low')!;
  const sku = court.variants[0].sku;
  const quote = calculateCartQuote({
    items: [
      { productId: court.id, variantId: court.variants[0].id, sku, quantity: 3 },
      { productId: court.id, variantId: court.variants[0].id, sku, quantity: 3 },
    ],
    products: BASELINE_PRODUCTS,
    inventoryBySku: {
      [sku]: {
        sku,
        productId: court.id,
        variantId: court.variants[0].id,
        warehouseId: 'wh-tehran',
        availableStock: 4,
        reservedStock: 0,
        incomingStock: 0,
        lowStockThreshold: 2,
      },
    },
  });
  assert.equal(quote.hasOutOfStock, true);
  assert.equal(quote.lines[0].inStock, true);
  assert.equal(quote.lines[1].inStock, false);
});

test('handles expired/inactive coupons, free-shipping coupons, and gift wrap tax', () => {
  const kit = BASELINE_PRODUCTS.find((p) => p.id === 'ars-a01-sneaker-care-kit')!;
  const expired = calculateCartQuote({
    items: [{ productId: kit.id, variantId: kit.variants[0].id, sku: kit.variants[0].sku, quantity: 1 }],
    products: BASELINE_PRODUCTS,
    coupon: {
      code: 'OLD10',
      type: 'percent',
      value: 10,
      minSubtotalCents: 0,
      active: true,
      noStacking: true,
      usedCount: 0,
      expiresAt: '2020-01-01T00:00:00.000Z',
    },
    couponCodeAttempted: 'OLD10',
  });
  assert.equal(expired.couponApplied, null);
  assert.ok(expired.couponError?.includes('expired'));

  const freeShip = calculateCartQuote({
    items: [{ productId: kit.id, variantId: kit.variants[0].id, sku: kit.variants[0].sku, quantity: 1 }],
    products: BASELINE_PRODUCTS,
    coupon: {
      code: 'FREESHIP',
      type: 'free_shipping',
      value: 0,
      minSubtotalCents: 0,
      active: true,
      noStacking: false,
      usedCount: 0,
    },
    couponCodeAttempted: 'FREESHIP',
    giftWrap: true,
    country: 'US',
    shippingMethod: 'standard',
  });
  assert.equal(freeShip.shippingCents, 0);
  assert.ok(freeShip.giftWrapCents > 0);
  assert.equal(freeShip.taxCents, Math.round((freeShip.subtotalCents + freeShip.giftWrapCents) * 0.0825));
});

test('sanitizes IDs safely and formats localized Persian/English labels', () => {
  assert.equal(sanitizeId('---Arsenal  Drop!! #26---'), 'Arsenal-Drop-26');
  assert.equal(sanitizeId('آرسنال ۲۰۲۵'), '');
  assert.equal(formatStatusLabel('waiting_customer', 'fa'), 'در انتظار پاسخ شما');
  assert.equal(formatPaymentMethodLabel('bank_transfer', 'fa'), 'انتقال بانکی مستقیم');
  assert.equal(formatTopicCategoryLabel('vendor', 'fa'), 'فروشندگان');
});

test('excludes archived products from quotes and catalog search', () => {
  const archived = { ...BASELINE_PRODUCTS[0], archived: true };
  const quote = calculateCartQuote({
    items: [{ productId: archived.id, variantId: archived.variants[0].id, sku: archived.variants[0].sku, quantity: 1 }],
    products: [archived],
  });
  assert.equal(quote.lines.length, 0);
  assert.equal(quote.totalCents, 0);
  const found = filterAndSortProducts([archived], { query: archived.titleEn });
  assert.equal(found.length, 0);
});

test('enforces coupon start date, end-of-day expiry, email lock, and maxUses limit', () => {
  const jersey = BASELINE_PRODUCTS.find((p) => p.id === 'ars-j01-home-jersey')!; // $110
  const item = [{ productId: jersey.id, variantId: jersey.variants[0].id, sku: jersey.variants[0].sku, quantity: 1 }];
  const now = new Date('2026-12-20T18:00:00.000Z').getTime();

  // Not started yet
  const future = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: {
      code: 'YALDA25',
      type: 'percent',
      value: 25,
      minSubtotalCents: 0,
      noStacking: true,
      active: true,
      visibility: 'public',
      startsAt: '2026-12-21',
      expiresAt: '2026-12-25',
    },
    couponCodeAttempted: 'YALDA25',
  });
  assert.equal(future.couponApplied, null);
  assert.ok(future.couponError?.includes('not active yet'));

  // Valid throughout the expiry day (YYYY-MM-DD treated as 23:59:59.999Z)
  const sameDayExpiry = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: {
      code: 'LASTDAY20',
      type: 'percent',
      value: 20,
      minSubtotalCents: 0,
      noStacking: true,
      active: true,
      visibility: 'public',
      startsAt: '2026-12-18',
      expiresAt: '2026-12-20',
    },
    couponCodeAttempted: 'LASTDAY20',
  });
  assert.equal(sameDayExpiry.couponApplied, 'LASTDAY20');
  assert.equal(sameDayExpiry.discountCents, 2200);

  // Private email-locked coupon: signed out, wrong email, matching email (case-insensitive)
  const privateCoupon = {
    code: 'VIP-REZA',
    type: 'fixed' as const,
    value: 3000,
    minSubtotalCents: 0,
    noStacking: true,
    active: true,
    visibility: 'private' as const,
    allowedEmail: 'Reza@Example.com',
    maxUses: 1,
    usedCount: 0,
  };
  const anon = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: privateCoupon,
    couponCodeAttempted: 'VIP-REZA',
    customerEmail: null,
  });
  assert.equal(anon.couponApplied, null);
  assert.ok(anon.couponError?.includes('Sign in'));

  const wrongEmail = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: privateCoupon,
    couponCodeAttempted: 'VIP-REZA',
    customerEmail: 'other@example.com',
  });
  assert.equal(wrongEmail.couponApplied, null);
  assert.ok(wrongEmail.couponError?.includes('different email'));

  const rightEmail = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: privateCoupon,
    couponCodeAttempted: 'VIP-REZA',
    customerEmail: 'reza@example.com',
  });
  assert.equal(rightEmail.couponApplied, 'VIP-REZA');
  assert.equal(rightEmail.discountCents, 3000);

  // Exhausted maxUses
  const exhausted = calculateCartQuote({
    items: item,
    products: BASELINE_PRODUCTS,
    nowMs: now,
    coupon: { ...privateCoupon, usedCount: 1 },
    couponCodeAttempted: 'VIP-REZA',
    customerEmail: 'reza@example.com',
  });
  assert.equal(exhausted.couponApplied, null);
  assert.ok(exhausted.couponError?.includes('redemption limit'));
  assert.equal(formatCouponError(exhausted.couponError, 'fa'), 'سقف استفاده از این کد تخفیف تکمیل شده است.');
  assert.ok(formatCouponError('Minimum subtotal of $100 required.', 'fa').includes('۱۰۰'));
});

