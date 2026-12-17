import assert from 'node:assert/strict';
import test from 'node:test';
import { BASELINE_COUPONS, BASELINE_PRODUCTS } from '../src/shared/catalog.ts';
import { calculateCartQuote, filterAndSortProducts, formatMoney } from '../src/shared/commerce.ts';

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
