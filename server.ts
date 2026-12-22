import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import compression from 'compression';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  BASELINE_COUPONS,
  BASELINE_PRODUCTS,
  CATEGORIES,
  DEFAULT_CMS_DATA,
  HERO_IMAGE_URL,
  STORE_POLICIES_TEXT,
  VALID_CATEGORY_IDS,
} from './src/shared/catalog.ts';
import { calculateCartQuote, filterAndSortProducts } from './src/shared/commerce.ts';
import type { CategoryId, Coupon, InventoryRecord, Product } from './src/types/commerce.ts';

const PORT = process.env.RENDER ? Number(process.env.PORT) || 3000 : 3000;
const ROOT_DIR = process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

// Load Firebase public client config (never contains admin secrets)
interface FirebaseWebConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseWebConfig | null {
  try {
    const raw = fs.readFileSync(path.resolve(ROOT_DIR, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseWebConfig;
  } catch {
    return null;
  }
}

const fbConfig = loadFirebaseConfig();

// Shared Gemini AI client (server-side only, never exposed to browser)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || 'missing-key',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// ---------------------------------------------------------------------------
// Lightweight in-memory sliding-window rate limiter (per IP + bucket)
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, number[]>();
function rateLimit(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucket}:${ip}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ error: 'Too many requests. Please wait briefly and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    if (rateBuckets.size > 1000) {
      for (const [k, stamps] of rateBuckets.entries()) {
        if (stamps.length === 0 || now - stamps[stamps.length - 1] > 300_000) {
          rateBuckets.delete(k);
        }
      }
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Firebase Auth ID token verification (via Identity Toolkit lookup, no IAM)
// ---------------------------------------------------------------------------
interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyBearerToken(authHeader: string | undefined): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !fbConfig?.apiKey) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      uid: user.localId,
      email: user.email ?? '',
      emailVerified: Boolean(user.emailVerified),
      idToken,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Firestore REST API read helpers (enforces firestore.rules via caller token)
// ---------------------------------------------------------------------------
function fromFirestoreValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] }).values ?? [];
    return arr.map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields ?? {};
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) obj[k] = fromFirestoreValue(v);
    return obj;
  }
  return undefined;
}

async function fetchFirestoreDoc<T>(docPath: string, idToken?: string): Promise<T | null> {
  if (!fbConfig) return null;
  const cleanPath = docPath.replace(/^\/+/, '');
  if (!/^[a-zA-Z0-9_/-]+$/.test(cleanPath)) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId,
  )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/${cleanPath}`;
  try {
    const headers: Record<string, string> = {};
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const resp = await fetch(url, { headers, signal: AbortSignal.timeout(4000) });
    if (!resp.ok) return null;
    const raw = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
    if (!raw.fields) return null;
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw.fields)) obj[k] = fromFirestoreValue(v);
    return obj as T;
  } catch {
    return null;
  }
}

async function loadAuthoritativeCatalog(idToken?: string): Promise<{
  products: Product[];
  inventoryBySku: Record<string, InventoryRecord>;
}> {
  const merged = new Map<string, Product>();
  for (const p of BASELINE_PRODUCTS) merged.set(p.id, p);

  const inventoryBySku: Record<string, InventoryRecord> = {};
  if (!fbConfig) return { products: Array.from(merged.values()), inventoryBySku };

  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId,
  )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents`;

  const runBoundedQuery = async (collectionId: string, maxRows: number) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const resp = await fetch(`${base}:runQuery`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit: maxRows,
        },
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return [] as Array<Record<string, unknown>>;
    const rows = (await resp.json()) as Array<{
      document?: { fields?: Record<string, Record<string, unknown>> };
    }>;
    const docs: Array<Record<string, unknown>> = [];
    for (const row of rows) {
      const fields = row.document?.fields;
      if (!fields) continue;
      const obj: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) obj[k] = fromFirestoreValue(v);
      docs.push(obj);
    }
    return docs;
  };

  const [prodRes, invRes] = await Promise.allSettled([
    runBoundedQuery('products', 100),
    runBoundedQuery('inventory', 200),
  ]);

  if (prodRes.status === 'fulfilled') {
    for (const obj of prodRes.value) {
      const p = obj as unknown as Product;
      if (
        p?.id &&
        Array.isArray(p.variants) &&
        VALID_CATEGORY_IDS.includes(p.category) &&
        !p.id.startsWith('kvn-')
      ) {
        const baseline = merged.get(p.id);
        const resolvedImage =
          !p.imageUrl || (p.imageUrl === HERO_IMAGE_URL && baseline?.imageUrl && baseline.imageUrl !== HERO_IMAGE_URL)
            ? baseline?.imageUrl
            : p.imageUrl;
        merged.set(p.id, { ...p, imageUrl: resolvedImage });
      }
    }
  }

  if (invRes.status === 'fulfilled') {
    for (const obj of invRes.value) {
      const rec = obj as unknown as InventoryRecord;
      if (rec?.sku) inventoryBySku[rec.sku] = rec;
    }
  }

  return { products: Array.from(merged.values()), inventoryBySku };
}

async function resolveCoupon(code: string | undefined, idToken?: string): Promise<Coupon | null> {
  const normalized = (code ?? '').trim().toUpperCase();
  if (!normalized || !/^[A-Z0-9_-]{3,40}$/.test(normalized)) return null;
  const fromDb = await fetchFirestoreDoc<Coupon>(`coupons/${normalized}`, idToken);
  if (fromDb) return fromDb;
  return BASELINE_COUPONS.find((c) => c.code === normalized) ?? null;
}

// ---------------------------------------------------------------------------
// Payment Intent Ledger (In-memory idempotency store; never charges live cards)
// ---------------------------------------------------------------------------
interface PaymentIntentRecord {
  id: string;
  userId: string;
  idempotencyKey: string;
  method: string;
  amountCents: number;
  currency: string;
  status:
    | 'requires_confirmation'
    | 'test_succeeded'
    | 'awaiting_verification'
    | 'cod_pending'
    | 'failed'
    | 'integration_pending';
  isTestMode: boolean;
  providerMessage: string;
  createdAt: string;
  updatedAt: string;
}

const intentsById = new Map<string, PaymentIntentRecord>();
const intentIdByIdempotency = new Map<string, string>();

// ---------------------------------------------------------------------------
// Validation Schemas
// ---------------------------------------------------------------------------
const CartItemSchema = z.object({
  productId: z.string().min(1).max(128),
  variantId: z.string().min(1).max(64),
  sku: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(20),
  isSubscription: z.boolean().optional(),
  subscriptionIntervalDays: z.number().int().min(14).max(365).optional(),
});

const QuoteRequestSchema = z.object({
  items: z.array(CartItemSchema).max(50),
  couponCode: z.string().max(40).optional(),
  country: z.string().length(2).optional(),
  shippingMethod: z.enum(['standard', 'express', 'white_glove']).optional(),
  giftWrap: z.boolean().optional(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'AED', 'IRR']).optional(),
});

const CreateIntentSchema = QuoteRequestSchema.extend({
  paymentMethod: z.enum([
    'card_test',
    'zarinpal_test',
    'wallet_pending',
    'bank_transfer',
    'cod',
    'store_credit',
  ]),
  testOutcome: z.enum(['succeed', 'fail']).optional(),
});

const AssistantSchema = z.object({
  message: z.string().min(1).max(1500),
  locale: z.enum(['en', 'fa']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(2000),
      }),
    )
    .max(12)
    .default([]),
});

// ---------------------------------------------------------------------------
// Express App
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);

// Capture raw body for HMAC webhook verification on the webhook route
app.use(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json', limit: '256kb' }),
);
app.use(express.json({ limit: '512kb' }));

// Minimal security headers (no X-Frame-Options so iframe preview works)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Health
app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true });
});

// Integrations status (booleans only — NEVER returns secrets)
app.get('/api/v1/integrations/status', (_req, res) => {
  res.json({
    geminiAi: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim().length > 5),
    zarinpal: Boolean(
      process.env.ZARINPAL_MERCHANT_ID && process.env.ZARINPAL_MERCHANT_ID.trim().length > 5,
    ),
    paymentWebhook: Boolean(
      process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.trim().length > 5,
    ),
    smtp: Boolean(process.env.SMTP_URL && process.env.SMTP_URL.trim().length > 5),
    sms: Boolean(process.env.SMS_API_KEY && process.env.SMS_API_KEY.trim().length > 5),
  });
});

// Authoritative server-side cart quote (never trusts client prices/discounts)
app.post('/api/v1/cart/quote', rateLimit('quote', 90, 60_000), async (req, res) => {
  const parsed = QuoteRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart payload.' });
    return;
  }
  const auth = await verifyBearerToken(req.headers.authorization);
  const { products, inventoryBySku } = await loadAuthoritativeCatalog(auth?.idToken);
  const coupon = await resolveCoupon(parsed.data.couponCode, auth?.idToken);
  const quote = calculateCartQuote({
    items: parsed.data.items,
    products,
    inventoryBySku,
    coupon,
    couponCodeAttempted: parsed.data.couponCode,
    customerEmail: auth?.email ?? null,
    country: parsed.data.country,
    shippingMethod: parsed.data.shippingMethod,
    giftWrap: parsed.data.giftWrap,
    currency: parsed.data.currency,
  });
  res.json({ quote });
});

// Create Payment Intent with idempotency & authoritative recalculation
app.post('/api/v1/payments/intents', rateLimit('payments', 30, 60_000), async (req, res) => {
  const user = await verifyBearerToken(req.headers.authorization);
  if (!user || !user.emailVerified) {
    res.status(401).json({ error: 'Verified sign-in is required to create a payment intent.' });
    return;
  }
  const idempotencyKey = String(req.headers['idempotency-key'] ?? '').trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    res.status(400).json({ error: 'Valid Idempotency-Key header is required.' });
    return;
  }

  const scopedKey = `${user.uid}:${idempotencyKey}`;
  const existingId = intentIdByIdempotency.get(scopedKey);
  if (existingId && intentsById.has(existingId)) {
    res.json({ intent: intentsById.get(existingId), idempotentReplay: true });
    return;
  }

  const parsed = CreateIntentSchema.safeParse(req.body);
  if (!parsed.success || parsed.data.items.length === 0) {
    res.status(400).json({ error: 'Invalid checkout request.' });
    return;
  }

  const { products, inventoryBySku } = await loadAuthoritativeCatalog(user.idToken);
  const coupon = await resolveCoupon(parsed.data.couponCode, user.idToken);
  const quote = calculateCartQuote({
    items: parsed.data.items,
    products,
    inventoryBySku,
    coupon,
    couponCodeAttempted: parsed.data.couponCode,
    customerEmail: user.email ?? null,
    country: parsed.data.country,
    shippingMethod: parsed.data.shippingMethod,
    giftWrap: parsed.data.giftWrap,
    currency: parsed.data.currency,
  });

  if (quote.lines.length === 0) {
    res.status(400).json({ error: 'No valid catalog items found in cart.' });
    return;
  }
  if (quote.hasOutOfStock) {
    res.status(409).json({ error: 'One or more items exceed available stock.', quote });
    return;
  }

  const method = parsed.data.paymentMethod;
  const now = new Date().toISOString();
  const id = `pi_${crypto.randomBytes(12).toString('hex')}`;

  let status: PaymentIntentRecord['status'] = 'requires_confirmation';
  let isTestMode = true;
  let providerMessage = '';

  if (method === 'card_test') {
    const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);
    isTestMode = true;
    providerMessage = hasStripe
      ? 'Stripe secret detected; confirm test intent to finalize.'
      : 'Stripe integration is pending merchant credentials. Safe Test Mode creates a non-charged test intent.';
  } else if (method === 'zarinpal_test') {
    const hasZp = Boolean(process.env.ZARINPAL_MERCHANT_ID);
    isTestMode = true;
    providerMessage = hasZp
      ? 'Zarinpal merchant configured; confirm test intent to finalize.'
      : 'Zarinpal integration is pending ZARINPAL_MERCHANT_ID. Safe Test Mode records a non-charged test intent.';
  } else if (method === 'wallet_pending') {
    status = 'integration_pending';
    isTestMode = true;
    providerMessage = 'Digital wallet (Apple Pay / Google Pay) requires a configured payment processor.';
  } else if (method === 'bank_transfer') {
    status = 'awaiting_verification';
    isTestMode = false;
    providerMessage = 'Order recorded awaiting manual bank transfer verification by Finance.';
  } else if (method === 'cod') {
    status = 'cod_pending';
    isTestMode = false;
    providerMessage = 'Cash on Delivery selected. Payment is collected by the courier upon handoff.';
  } else if (method === 'store_credit') {
    status = 'integration_pending';
    isTestMode = true;
    providerMessage = 'Store credit deduction requires server-side ledger approval; choose Bank Transfer, COD, or Safe Test Mode.';
  }

  const intent: PaymentIntentRecord = {
    id,
    userId: user.uid,
    idempotencyKey,
    method,
    amountCents: quote.totalCents,
    currency: quote.currency,
    status,
    isTestMode,
    providerMessage,
    createdAt: now,
    updatedAt: now,
  };

  intentsById.set(id, intent);
  intentIdByIdempotency.set(scopedKey, id);
  if (intentsById.size > 2000) {
    let removed = 0;
    for (const [oldId, oldIntent] of intentsById.entries()) {
      intentsById.delete(oldId);
      intentIdByIdempotency.delete(`${oldIntent.userId}:${oldIntent.idempotencyKey}`);
      if (++removed >= 500) break;
    }
  }
  res.status(201).json({ intent, quote });
});

// Confirm / simulate test outcome on an existing Payment Intent
app.post('/api/v1/payments/intents/:id/confirm', rateLimit('payments', 30, 60_000), async (req, res) => {
  const user = await verifyBearerToken(req.headers.authorization);
  if (!user || !user.emailVerified) {
    res.status(401).json({ error: 'Verified sign-in required.' });
    return;
  }
  const intent = intentsById.get(String(req.params.id ?? ''));
  if (!intent || intent.userId !== user.uid) {
    res.status(404).json({ error: 'Payment intent not found.' });
    return;
  }
  const outcome = req.body?.outcome === 'fail' ? 'fail' : 'succeed';
  if (intent.method === 'card_test' || intent.method === 'zarinpal_test') {
    if (intent.status !== 'requires_confirmation') {
      res.status(409).json({
        error: 'Payment intent has already been finalized.',
        intent,
      });
      return;
    }
    intent.status = outcome === 'fail' ? 'failed' : 'test_succeeded';
    intent.updatedAt = new Date().toISOString();
    res.json({ intent });
    return;
  }
  if (intent.method === 'wallet_pending' || intent.method === 'store_credit') {
    res.status(501).json({ error: intent.providerMessage, intent });
    return;
  }
  res.json({ intent });
});

// Inbound payment webhook with HMAC-SHA256 timing-safe verification
app.post('/api/v1/payments/webhook', rateLimit('webhook', 60, 60_000), (req, res) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    res.status(503).json({ error: 'Webhook endpoint is pending PAYMENT_WEBHOOK_SECRET configuration.' });
    return;
  }
  const signature = String(req.headers['x-arsenal-signature'] ?? '');
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }
  res.json({ received: true });
});

// ---------------------------------------------------------------------------
// AI Shopping Assistant (Gemini Interactions API + Function Calling)
// ---------------------------------------------------------------------------
const assistantTools = [
  {
    type: 'function' as const,
    name: 'search_catalog',
    description: 'Search the live Arsenal apparel and footwear catalog by keyword, category, and optional maximum USD price.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords in English or Persian.' },
        category: {
          type: 'string',
          enum: ['all', 'jerseys', 'footwear', 'outerwear', 'streetwear', 'accessories'],
        },
        maxPriceUsd: { type: 'number', description: 'Optional maximum price in USD.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'get_product_details',
    description: 'Fetch exact specifications, variants, SKUs, USD prices, and live stock for a product ID or slug.',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string', description: 'Product id or slug.' },
      },
      required: ['productId'],
    },
  },
  {
    type: 'function' as const,
    name: 'compare_products',
    description: 'Compare 2 to 4 products side by side using real catalog data.',
    parameters: {
      type: 'object',
      properties: {
        productIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of product IDs to compare.',
        },
      },
      required: ['productIds'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_store_policies',
    description: 'Return verified shipping, return, warranty, payment mode, and coupon policies.',
    parameters: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Topic such as shipping, returns, warranty, payment, or coupons.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'get_order_status',
    description: 'Look up the status of an order belonging strictly to the currently signed-in customer.',
    parameters: {
      type: 'object',
      properties: {
        orderId: { type: 'string', description: 'Order document ID.' },
      },
      required: ['orderId'],
    },
  },
];

app.post('/api/v1/ai/assistant', rateLimit('ai', 20, 60_000), async (req, res) => {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length < 6) {
    res.status(503).json({
      error: 'AI shopping assistant is currently unavailable because GEMINI_API_KEY is not configured.',
    });
    return;
  }

  const parsed = AssistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assistant message.' });
    return;
  }

  const user = await verifyBearerToken(req.headers.authorization);
  const { products, inventoryBySku } = await loadAuthoritativeCatalog(user?.idToken);
  const recommendedIds = new Set<string>();

  const summarizeProduct = (p: Product) => ({
    id: p.id,
    slug: p.slug,
    titleEn: p.titleEn,
    titleFa: p.titleFa,
    brand: p.brand,
    category: p.category,
    priceUsd: Number((p.basePriceCents / 100).toFixed(2)),
    variants: p.variants.map((v) => ({
      sku: v.sku,
      labelEn: v.labelEn,
      labelFa: v.labelFa,
      priceUsd: Number((v.priceCents / 100).toFixed(2)),
      availableStock: inventoryBySku[v.sku]?.availableStock ?? v.defaultStock,
    })),
    warrantyMonths: p.warrantyMonths,
    materials: p.materials,
  });

  const systemInstruction = [
    'You are the Arsenal Styling & Shopping Concierge — concise, sharp, stylish, honest, and helpful.',
    'You specialize in Arsenal clothing and footwear: matchday home, away, and marble third jerseys, leather runners, suede court lows, football boots, indoor turf trainers, anthem track jackets, waterproof storm parkas, heavyweight hoodies, merino half-zip knitwear, tailored track trousers, weekender duffle bags, and sneaker care.',
    parsed.data.locale === 'fa'
      ? 'Respond in natural, refined Persian (فارسی) unless the user asks in English.'
      : 'Respond in clear, modern English unless the user writes in Persian.',
    'STRICT GROUNDING RULES:',
    '- Always call search_catalog, get_product_details, compare_products, get_store_policies, or get_order_status before stating prices, sizes, stock, specs, or policies.',
    '- NEVER invent product names, prices, sizes, availability, discounts, delivery guarantees, or order statuses.',
    '- If a product is not in the catalog, explicitly say so and offer the closest real alternatives returned by search_catalog.',
    '- For direct inquiries or portfolio contact, you may share creator Omidreza Ebrahimzadeh (امیدرضا ابراهیم زاده) at 09033185559.',
    '- Never execute or claim to have placed an order, charged a card, or cancelled an order. Remind the user that sensitive actions require their explicit confirmation on the product, cart, or account page.',
    '- Keep replies concise (under 180 words unless comparing multiple items). Do not use emojis or filler.',
  ].join('\n');

  const priorSteps = parsed.data.history.map((h) =>
    h.role === 'user'
      ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: h.text }] }
      : { type: 'model_output' as const, content: [{ type: 'text' as const, text: h.text }] },
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conversation: any[] = [
    ...priorSteps,
    { type: 'user_input', content: [{ type: 'text', text: parsed.data.message }] },
  ];

  const toolsUsed: string[] = [];

  try {
    let interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: conversation,
      system_instruction: systemInstruction,
      tools: assistantTools,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    for (let round = 0; round < 3; round++) {
      const steps = interaction.steps ?? [];
      const calls = steps.filter(
        (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call',
      );
      if (calls.length === 0) break;

      const results = await Promise.all(
        calls.map(async (call) => {
          toolsUsed.push(call.name);
          const args = (call.arguments ?? {}) as Record<string, unknown>;
          let output: unknown = { error: 'Unknown tool' };

          if (call.name === 'search_catalog') {
            const maxUsd = typeof args.maxPriceUsd === 'number' ? args.maxPriceUsd : undefined;
            const found = filterAndSortProducts(products, {
              query: typeof args.query === 'string' ? args.query : undefined,
              category:
                typeof args.category === 'string' &&
                (args.category === 'all' || VALID_CATEGORY_IDS.includes(args.category as CategoryId))
                  ? (args.category as 'all' | CategoryId)
                  : 'all',
              maxPriceCents: maxUsd ? Math.round(maxUsd * 100) : undefined,
              inventoryBySku,
            }).slice(0, 6);
            for (const f of found) recommendedIds.add(f.id);
            output = { count: found.length, products: found.map(summarizeProduct) };
          } else if (call.name === 'get_product_details') {
            const needle = String(args.productId ?? '').trim();
            const found = products.find((p) => !p.archived && (p.id === needle || p.slug === needle));
            if (found) {
              recommendedIds.add(found.id);
              output = {
                ...summarizeProduct(found),
                descriptionEn: found.descriptionEn,
                specs: found.specs,
                highlightsEn: found.highlightsEn,
                returnDays: found.returnDays,
                subscriptionEligible: found.subscriptionEligible,
                subscriptionDiscountPct: found.subscriptionDiscountPct,
              };
            } else {
              output = { error: 'Product not found in catalog.' };
            }
          } else if (call.name === 'compare_products') {
            const ids = Array.isArray(args.productIds) ? args.productIds.map(String).slice(0, 4) : [];
            const found = products.filter((p) => !p.archived && (ids.includes(p.id) || ids.includes(p.slug)));
            for (const f of found) recommendedIds.add(f.id);
            output = { products: found.map((p) => ({ ...summarizeProduct(p), specs: p.specs })) };
          } else if (call.name === 'get_store_policies') {
            output = { policies: STORE_POLICIES_TEXT };
          } else if (call.name === 'get_order_status') {
            if (!user) {
              output = { error: 'Customer must be signed in to inspect personal order status.' };
            } else {
              const oid = String(args.orderId ?? '').trim();
              const order = /^[a-zA-Z0-9_-]{1,128}$/.test(oid)
                ? await fetchFirestoreDoc<Record<string, unknown>>(`orders/${oid}`, user.idToken)
                : null;
              if (!order || order.userId !== user.uid) {
                output = { error: 'Order not found for the signed-in account.' };
              } else {
                output = {
                  orderNumber: order.orderNumber,
                  status: order.status,
                  paymentStatus: order.paymentStatus,
                  trackingCode: order.trackingCode ?? null,
                  isTestMode: Boolean(order.isTestMode),
                };
              }
            }
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        }),
      );

      conversation.push(...steps, ...results);
      interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: conversation,
        system_instruction: systemInstruction,
        tools: assistantTools,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    }

    const reply = interaction.output_text?.trim() || 'I could not formulate a response. Please rephrase your question.';
    res.json({
      reply,
      recommendedProductIds: Array.from(recommendedIds).slice(0, 4),
      toolsUsed: Array.from(new Set(toolsUsed)),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Assistant request failed.';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'AI service quota reached. Please try again later or check Settings > Secrets.' });
      return;
    }
    if (message.includes('403') || message.includes('API_KEY_INVALID') || message.includes('400')) {
      res.status(502).json({ error: 'AI service rejected the request. Verify the Gemini API key in Settings > Secrets.' });
      return;
    }
    res.status(502).json({ error: 'AI shopping assistant is temporarily unavailable.' });
  }
});

// ---------------------------------------------------------------------------
// SEO: robots.txt & dynamic sitemap.xml
// ---------------------------------------------------------------------------
app.get('/robots.txt', (req, res) => {
  const origin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /console\nDisallow: /account\nDisallow: /checkout\nSitemap: ${origin}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const origin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const urls = [
    '/',
    '/shop',
    '/collections',
    '/vendors',
    '/support',
    ...CATEGORIES.map((c) => `/shop?category=${c.id}`),
    ...BASELINE_PRODUCTS.map((p) => `/product/${p.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${origin}${u.replace(/&/g, '&amp;')}</loc></url>`)
    .join('\n')}\n</urlset>`;
  res.type('application/xml').send(xml);
});

// ---------------------------------------------------------------------------
// Response header helpers & Static / Vite Dev Middleware
// ---------------------------------------------------------------------------
function appendVary(res: Response, value: string) {
  const existing = res.getHeader('Vary');
  if (!existing) {
    res.setHeader('Vary', value);
    return;
  }
  const list = String(existing)
    .split(',')
    .map((v) => v.trim().toLowerCase());
  if (!list.includes(value.toLowerCase())) {
    res.setHeader('Vary', `${existing}, ${value}`);
  }
}

const IMAGE_BASE_DIR = path.join(DIST_DIR, 'src', 'assets', 'images');
const SAFE_IMAGE_RE = /^\/src\/assets\/images\/([a-zA-Z0-9_-]+)\.jpg$/;

async function startServer() {
  app.disable('x-powered-by');
  const isProd =
    (process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER)) &&
    fs.existsSync(DIST_DIR);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Provide a silent no-op HMR transport in preview mode so Vite opens zero unreachable WebSockets
    // while keeping CSS/hot helpers and import.meta.hot.send() error-free
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const noopTransport = 'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };';
        const cleanCode = result.code.replace(
          /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
          noopTransport,
        );
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript; charset=utf-8').send(cleanCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    // Express compression handles Brotli/Gzip with proper drain backpressure & Range/304 guards
    app.use(compression({ threshold: 1024 }));

    // Serve WebP sibling transparently when browser advertises Accept: image/webp
    app.get(SAFE_IMAGE_RE, (req, res, next) => {
      if (!String(req.headers.accept ?? '').includes('image/webp')) {
        next();
        return;
      }
      const match = SAFE_IMAGE_RE.exec(req.path);
      if (!match) {
        next();
        return;
      }
      const webpPath = path.resolve(IMAGE_BASE_DIR, `${match[1]}.webp`);
      if (!webpPath.startsWith(IMAGE_BASE_DIR + path.sep) || !fs.existsSync(webpPath)) {
        next();
        return;
      }
      appendVary(res, 'Accept');
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
      res.sendFile(webpPath);
    });

    app.use(
      express.static(DIST_DIR, {
        index: false,
        etag: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/registerSW.js') ||
            normalized.endsWith('/manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
            if (normalized.endsWith('/manifest.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            }
          } else if (normalized.includes('/assets/')) {
            if (normalized.includes('/src/assets/images/')) {
              appendVary(res, 'Accept');
              res.setHeader(
                'Cache-Control',
                'public, max-age=2592000, stale-while-revalidate=86400',
              );
            } else {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          }
        },
      }),
    );

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const buildHomeShell = (lang: 'fa' | 'en') => {
      const isFa = lang === 'fa';
      const stem = '/src/assets/images/hero_arsenal_flagship_1797537141864';
      const heroSrcSet = `${stem}-480.webp 480w, ${stem}-640.webp 640w, ${stem}-960.webp 960w, ${stem}.webp 1376w`;
      const announcement = isFa ? DEFAULT_CMS_DATA.announcementFa : DEFAULT_CMS_DATA.announcementEn;
      const title = isFa ? DEFAULT_CMS_DATA.heroTitleFa : DEFAULT_CMS_DATA.heroTitleEn;
      const subtitle = isFa ? DEFAULT_CMS_DATA.heroSubtitleFa : DEFAULT_CMS_DATA.heroSubtitleEn;
      const cta = isFa ? DEFAULT_CMS_DATA.heroCtaFa : DEFAULT_CMS_DATA.heroCtaEn;
      const eyebrow = isFa ? 'شمال لندن · تهران · کلکسیون فصل ۲۶' : 'North London · Tehran · Season 26';
      const stylist = isFa ? 'دستیار خرید' : 'Ask Stylist';
      const searchLabel = isFa
        ? 'جستجوی پیراهن، کتانی چرمی، استوک یا کد کالا...'
        : 'Search jerseys, leather runners, boots, or SKU...';
      const slideTag = isFa ? 'ویرایش اصلی · فصل ۲۶' : 'Flagship Edit · Season 26';
      const slideTitle = isFa
        ? 'بافت فنی مسابقه، چرم طبیعی و دورس سنگین'
        : 'Matchday Knit, Leather & Heavyweight Fleece';
      const explore = isFa ? 'مشاهده' : 'Explore';
      const brand = isFa ? 'آرسنال' : 'ARSENAL';
      const bagLabel = isFa ? 'سبد · ۰' : 'Bag · 0';
      const navLabels = isFa
        ? ['فروشگاه', 'استودیوها', 'پشتیبانی', 'حساب کاربری', 'مقایسه']
        : ['Shop', 'Studios', 'Support', 'Account', 'Compare'];
      const navHrefs = ['/shop', '/vendors', '/support', '/account', '/compare'];
      const navHtml = navLabels
        .map(
          (lbl, i) =>
            `<a href="${navHrefs[i]}" class="relative py-2 whitespace-nowrap shrink-0">${escapeHtml(lbl)}</a>`,
        )
        .join('');
      const slideTitles = isFa
        ? [
            'بافت فنی مسابقه، چرم طبیعی و دورس سنگین',
            'کتانی جیر و چرم کورت هایبوری F-03',
            'کاپشن بارانی ضدآب آرسنال O-02',
            'پیراهن سوم کرم و سبز زمردی J-03',
          ]
        : [
            'Matchday Knit, Leather & Heavyweight Fleece',
            'F-03 Charcoal Suede Court Low',
            'O-02 Storm Seam-Sealed Parka',
            'J-03 Marble Heritage Third Jersey',
          ];
      const barHtml = slideTitles
        .map(
          (st, i) =>
            `<div class="py-1.5 text-start space-y-1.5"><div class="h-[2px] w-full bg-white/22 overflow-hidden">${
              i === 0
                ? '<div class="h-full w-full bg-[#C8102E] origin-left rtl:origin-right" style="transform:scaleX(0)"></div>'
                : ''
            }</div><span class="hidden sm:block text-[10px] font-mono-num truncate ${
              i === 0 ? 'text-white' : 'text-white/50'
            }">0${i + 1} · ${escapeHtml(st)}</span></div>`,
        )
        .join('');

      return `<div class="min-h-screen flex flex-col text-[#111214] site-backdrop relative"><div class="bg-[#060708] text-[#D8DCE3] text-xs h-9 px-4 md:px-8 flex items-center justify-between gap-4 border-b border-white/10"><div class="flex items-center gap-2.5 min-w-0"><p class="truncate">${escapeHtml(announcement)}</p></div></div><header class="sticky top-0 z-40 border-b bg-[#0A0B0D] border-white/10"><div class="max-w-[1440px] mx-auto h-14 md:h-16 px-4 md:px-8 flex items-center justify-between gap-8"><a href="/" class="font-display text-2xl md:text-[28px] font-bold tracking-[0.08em] uppercase text-white whitespace-nowrap shrink-0">${escapeHtml(brand)}</a><nav class="hidden md:flex items-center gap-7 text-sm text-[#B4B8C0]">${navHtml}</nav><div class="flex items-center gap-2 shrink-0"><span class="px-4 py-2 text-xs font-medium bg-[#C8102E] text-white whitespace-nowrap shrink-0 font-mono-num inline-flex items-center gap-1.5">${escapeHtml(bagLabel)}</span></div></div><div aria-hidden="true" class="h-[2px] w-full bg-[#C8102E] origin-left rtl:origin-right pointer-events-none" style="transform:scaleX(0)"></div></header><main class="relative z-[1] flex-1"><section class="obsidian-stage relative text-[#F8F8F6] overflow-hidden border-b border-white/10"><div aria-hidden="true" class="absolute inset-0 bg-grid-dark pointer-events-none"></div><div aria-hidden="true" class="absolute inset-0 hero-atmosphere pointer-events-none"></div><div aria-hidden="true" class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none"></div><div class="relative z-10 max-w-[1440px] mx-auto border-x border-white/10"><div class="grid grid-cols-1 lg:grid-cols-12 items-stretch"><div class="lg:col-span-5 px-5 sm:px-8 lg:px-11 py-12 sm:py-16 lg:py-20 flex flex-col justify-between gap-12 border-b lg:border-b-0 lg:border-e border-white/10"><div class="space-y-7"><p class="text-xs font-medium text-[#F0566F] tracking-[0.14em] uppercase">${escapeHtml(eyebrow)}</p><div><h1 class="font-display text-[clamp(2.85rem,5.2vw,5.25rem)] font-bold text-white text-balance ${
        isFa ? 'leading-[1.15]' : 'leading-[0.94] tracking-[-0.015em] uppercase'
      }">${escapeHtml(title)}</h1></div><p class="text-sm md:text-base text-[#B8BCC4] leading-relaxed max-w-md">${escapeHtml(subtitle)}</p><div class="pt-2 flex flex-wrap items-center gap-3"><span class="inline-flex items-center gap-2.5 px-7 py-4 text-sm font-medium bg-[#C8102E] text-white whitespace-nowrap">${escapeHtml(cta)}<span class="w-4 h-4 inline-block shrink-0" aria-hidden="true"></span></span><span class="inline-flex items-center gap-2 px-5 py-4 text-sm font-medium border border-white/22 text-white whitespace-nowrap"><span class="w-4 h-4 inline-block shrink-0" aria-hidden="true"></span>${escapeHtml(stylist)}</span></div></div><div><div class="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-xs text-[#A9ADB6] bg-white/[0.035] border border-white/14"><span class="inline-flex items-center gap-2.5 truncate"><span class="w-4 h-4 inline-block shrink-0" aria-hidden="true"></span><span class="truncate">${escapeHtml(searchLabel)}</span></span><kbd dir="ltr" class="font-mono-num text-[10px] text-[#B4B8C0] border border-white/18 bg-white/[0.05] px-1.5 py-0.5 hidden sm:inline shrink-0">⌘K</kbd></div></div></div><div class="lg:col-span-7 p-4 sm:p-6 lg:p-8 flex items-stretch"><div class="corner-tick w-full relative min-h-[380px] sm:min-h-[480px] lg:min-h-[620px] bg-[#121418] border border-white/15 overflow-hidden"><div class="absolute inset-0"><picture class="block w-full h-full" style="transform:translate3d(0,-3%,0) scale(1.06)"><source srcset="${heroSrcSet}" sizes="(max-width: 1023px) calc(100vw - 32px), 54vw" type="image/webp" /><img src="${HERO_IMAGE_URL}" width="1376" height="768" loading="eager" decoding="sync" fetchpriority="high" alt="${escapeHtml(slideTitle)}" referrerpolicy="no-referrer" class="w-full h-full object-cover object-center" /></picture></div><div aria-hidden="true" class="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0A0B0D]/92 via-[#0A0B0D]/42 to-transparent pointer-events-none z-[1]"></div><div class="absolute inset-x-5 sm:inset-x-8 bottom-5 sm:bottom-7 z-10 space-y-5"><div class="flex items-end justify-between gap-4"><div class="space-y-1"><p class="text-[11px] font-mono-num text-[#F0566F] tracking-wide uppercase">${escapeHtml(slideTag)}</p><p class="text-base sm:text-xl font-semibold text-white">${escapeHtml(slideTitle)}</p></div><span class="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-white border-b border-white/45 pb-0.5 whitespace-nowrap shrink-0">${escapeHtml(explore)}</span></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">${barHtml}</div></div></div></div></div></div></section></main></div>`;
    };

    const rawIndexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
    const homeHtmlFa = rawIndexHtml.replace('<div id="root"></div>', `<div id="root">${buildHomeShell('fa')}</div>`);
    const homeHtmlEn = rawIndexHtml
      .replace('<html lang="fa" dir="rtl">', '<html lang="en" dir="ltr">')
      .replace('<div id="root"></div>', `<div id="root">${buildHomeShell('en')}</div>`);
    const innerHtml = rawIndexHtml.replace(/<link data-hero-preload="1"[^>]*>\s*/g, '');

    app.use((req, res, next) => {
      if (
        (req.method !== 'GET' && req.method !== 'HEAD') ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        req.path === '/sw.js' ||
        req.path === '/registerSW.js' ||
        req.path === '/manifest.webmanifest'
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      if (req.path === '/') {
        const cookie = String(req.headers.cookie ?? '');
        const wantsEn = /(?:^|;\s*)arsenal_locale=en(?:;|$)/.test(cookie);
        appendVary(res, 'Cookie');
        res.type('text/html; charset=utf-8').send(wantsEn ? homeHtmlEn : homeHtmlFa);
        return;
      }
      res.type('text/html; charset=utf-8').send(innerHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arsenal server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
