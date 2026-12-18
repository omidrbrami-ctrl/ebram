import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { OperationType, formatFriendlyFirestoreError } from '../firebase/errors';
import { useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import {
  BASELINE_CAMPAIGNS,
  BASELINE_COUPONS,
  BASELINE_PRODUCTS,
  BASELINE_VENDORS,
  BASELINE_WAREHOUSES,
  DEFAULT_CMS_DATA,
  HERO_IMAGE_URL,
  VALID_CATEGORY_IDS,
} from '../shared/catalog';
import { calculateCartQuote } from '../shared/commerce';
import type {
  Campaign,
  CartItem,
  CartQuote,
  CmsHomepageData,
  Coupon,
  InventoryRecord,
  Product,
  ShippingMethod,
  Vendor,
  Warehouse,
} from '../types/commerce';

const LS_CART = 'arsenal_guest_cart_v1';
const LS_SAVED = 'arsenal_saved_for_later_v1';
const LS_WISHLIST = 'arsenal_wishlist_v1';
const LS_RECENT = 'arsenal_recent_v1';
const LS_COMPARE = 'arsenal_compare_v1';
const LS_SEARCH_HIST = 'arsenal_search_hist_v1';
const LS_SAVED_SEARCH = 'arsenal_saved_search_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'neutral' | 'ok' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
}

interface StoreContextValue {
  // Routing
  path: string;
  search: string;
  navigate: (to: string) => void;
  // Catalog
  products: Product[];
  allProducts: Product[];
  inventoryBySku: Record<string, InventoryRecord>;
  vendors: Vendor[];
  campaigns: Campaign[];
  cms: CmsHomepageData;
  catalogLoading: boolean;
  firestoreInitialized: boolean;
  refreshCatalog: () => Promise<void>;
  initializeCatalogInFirestore: () => Promise<void>;
  // Cart
  cart: CartItem[];
  savedForLater: CartItem[];
  couponCode: string;
  giftWrap: boolean;
  orderNote: string;
  shippingCountry: string;
  shippingMethod: ShippingMethod;
  quote: CartQuote;
  cartCount: number;
  addToCart: (item: CartItem, openDrawer?: boolean) => void;
  updateCartQty: (sku: string, quantity: number) => void;
  removeFromCart: (sku: string) => void;
  saveItemForLater: (sku: string) => void;
  moveSavedToCart: (sku: string) => void;
  removeSavedItem: (sku: string) => void;
  setCouponCode: (code: string) => Promise<void>;
  clearCoupon: () => void;
  setGiftWrap: (val: boolean) => void;
  setOrderNote: (val: string) => void;
  setShippingCountry: (code: string) => void;
  setShippingMethod: (m: ShippingMethod) => void;
  clearCart: () => void;
  // Lists & Discovery
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  recentlyViewed: string[];
  trackProductView: (productId: string) => void;
  compareIds: string[];
  toggleCompare: (productId: string) => void;
  clearCompare: () => void;
  searchHistory: string[];
  savedSearches: string[];
  recordSearch: (q: string) => void;
  toggleSavedSearch: (q: string) => void;
  // UI drawers & modals
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  conciergeOpen: boolean;
  setConciergeOpen: (open: boolean) => void;
  quickViewProductId: string | null;
  setQuickViewProductId: (id: string | null) => void;
  // Toasts
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady } = useAuth();
  const { locale, currency, t } = useI18n();

  // Client-side SPA router
  const [loc, setLoc] = useState(() => ({
    path: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  useEffect(() => {
    const onPop = () =>
      setLoc({
        path: window.location.pathname || '/',
        search: window.location.search || '',
      });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url.pathname + url.search + url.hash);
    setLoc({ path: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Catalog state
  const [allProducts, setAllProducts] = useState<Product[]>(BASELINE_PRODUCTS);
  const [inventoryBySku, setInventoryBySku] = useState<Record<string, InventoryRecord>>({});
  const [vendors, setVendors] = useState<Vendor[]>(BASELINE_VENDORS);
  const [campaigns, setCampaigns] = useState<Campaign[]>(BASELINE_CAMPAIGNS);
  const [cms, setCms] = useState<CmsHomepageData>(DEFAULT_CMS_DATA);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [firestoreInitialized, setFirestoreInitialized] = useState(false);

  // Cart & discovery state
  const [cart, setCart] = useState<CartItem[]>(() => readJson<CartItem[]>(LS_CART, []));
  const [savedForLater, setSavedForLater] = useState<CartItem[]>(() => readJson<CartItem[]>(LS_SAVED, []));
  const [couponCode, setCouponCodeState] = useState('');
  const [resolvedCoupon, setResolvedCoupon] = useState<Coupon | null>(null);
  const [giftWrap, setGiftWrap] = useState(false);
  const [orderNote, setOrderNote] = useState('');
  const [shippingCountry, setShippingCountry] = useState('IR');
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');

  const [wishlist, setWishlist] = useState<string[]>(() => readJson<string[]>(LS_WISHLIST, []));
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() => readJson<string[]>(LS_RECENT, []));
  const [compareIds, setCompareIds] = useState<string[]>(() => readJson<string[]>(LS_COMPARE, []));
  const [searchHistory, setSearchHistory] = useState<string[]>(() => readJson<string[]>(LS_SEARCH_HIST, []));
  const [savedSearches, setSavedSearches] = useState<string[]>(() => readJson<string[]>(LS_SAVED_SEARCH, []));

  // UI overlays
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [conciergeOpen, setConciergeOpen] = useState(false);
  const [quickViewProductId, setQuickViewProductId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Load public catalog (bounded one-time reads, never auto-seeds on mount)
  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [{ collection, doc, getDoc, getDocs, limit, query }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('../firebase/config'),
      ]);
      const [prodSnap, invSnap, vendSnap, campSnap, cmsSnap, seedSnap] = await Promise.allSettled([
        getDocs(query(collection(db, 'products'), limit(100))),
        getDocs(query(collection(db, 'inventory'), limit(200))),
        getDocs(query(collection(db, 'vendors'), limit(50))),
        getDocs(query(collection(db, 'campaigns'), limit(50))),
        getDoc(doc(db, 'cmsConfig', 'homepage')),
        getDoc(doc(db, 'cmsConfig', 'seedState')),
      ]);

      const mergedProd = new Map<string, Product>();
      for (const p of BASELINE_PRODUCTS) mergedProd.set(p.id, p);
      if (prodSnap.status === 'fulfilled') {
        prodSnap.value.docs.slice(0, 100).forEach((d) => {
          const data = d.data() as Product;
          if (
            data?.id &&
            Array.isArray(data.variants) &&
            VALID_CATEGORY_IDS.includes(data.category) &&
            !data.id.startsWith('kvn-')
          ) {
            const baseline = mergedProd.get(data.id);
            const resolvedImage =
              !data.imageUrl || (data.imageUrl === HERO_IMAGE_URL && baseline?.imageUrl && baseline.imageUrl !== HERO_IMAGE_URL)
                ? baseline?.imageUrl
                : data.imageUrl;
            mergedProd.set(data.id, { ...data, imageUrl: resolvedImage, isBaseline: false });
          }
        });
      }
      setAllProducts(Array.from(mergedProd.values()));

      const invMap: Record<string, InventoryRecord> = {};
      if (invSnap.status === 'fulfilled') {
        invSnap.value.docs.slice(0, 200).forEach((d) => {
          const rec = d.data() as InventoryRecord;
          if (rec?.sku) invMap[rec.sku] = rec;
        });
      }
      setInventoryBySku(invMap);

      const mergedVendors = new Map<string, Vendor>();
      for (const v of BASELINE_VENDORS) mergedVendors.set(v.id, v);
      if (vendSnap.status === 'fulfilled') {
        vendSnap.value.docs.slice(0, 50).forEach((d) => {
          const v = d.data() as Vendor;
          if (v?.id && v.id !== 'atelier-kavan' && v.id !== 'kiln-naein') mergedVendors.set(v.id, v);
        });
      }
      setVendors(Array.from(mergedVendors.values()));

      if (campSnap.status === 'fulfilled' && !campSnap.value.empty) {
        const freshCamps = campSnap.value.docs
          .slice(0, 20)
          .map((d) => d.data() as Campaign)
          .filter((c) => c.id !== 'winter-monolith' && c.discountCode !== 'KAVAN10');
        setCampaigns(freshCamps.length > 0 ? freshCamps : BASELINE_CAMPAIGNS);
      } else {
        setCampaigns(BASELINE_CAMPAIGNS);
      }

      if (cmsSnap.status === 'fulfilled' && cmsSnap.value.exists()) {
        const stored = cmsSnap.value.data()?.data as Partial<CmsHomepageData> | undefined;
        const isLegacyCms =
          stored &&
          ((stored.announcementEn ?? '').includes('KAVAN10') ||
            (stored.heroTitleEn ?? '').toLowerCase().includes('architectural') ||
            (stored.heroTitleFa ?? '').includes('معماری'));
        if (stored && !isLegacyCms) {
          setCms({
            ...DEFAULT_CMS_DATA,
            ...stored,
            sections:
              Array.isArray(stored.sections) && stored.sections.length > 0
                ? stored.sections
                : DEFAULT_CMS_DATA.sections,
            faqs: Array.isArray(stored.faqs) ? stored.faqs : DEFAULT_CMS_DATA.faqs,
          });
        } else {
          setCms(DEFAULT_CMS_DATA);
        }
      }

      if (seedSnap.status === 'fulfilled' && seedSnap.value.exists()) {
        const ver = Number(seedSnap.value.data()?.version ?? 0);
        setFirestoreInitialized(Boolean(seedSnap.value.data()?.initialized) && ver >= 2);
      }
    } catch (err) {
      console.error('Catalog load fallback to baseline:', err);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady) {
      void refreshCatalog();
    }
  }, [authReady, refreshCatalog]);

  // Explicit admin-triggered catalog initialization (guarded by sentinel doc)
  const initializeCatalogInFirestore = useCallback(async () => {
    if (!user || !isAdmin) return;
    let logFn: ((err: unknown, op: OperationType, path: string | null) => unknown) | null = null;
    try {
      const [{ doc, getDoc, serverTimestamp, writeBatch }, cfg] = await Promise.all([
        import('firebase/firestore'),
        import('../firebase/config'),
      ]);
      const { db } = cfg;
      logFn = cfg.logFirestoreError;
      const sentinelRef = doc(db, 'cmsConfig', 'seedState');
      const existing = await getDoc(sentinelRef);
      if (existing.exists() && existing.data()?.initialized && Number(existing.data()?.version ?? 0) >= 2) {
        setFirestoreInitialized(true);
        pushToast({ message: t('Arsenal catalog is already initialized in Firestore.', 'کاتالوگ آرسنال پیش‌تر در پایگاه داده ثبت شده است.') });
        return;
      }

      const batch = writeBatch(db);
      for (const wh of BASELINE_WAREHOUSES) {
        const payload: Warehouse & { updatedAt: unknown } = {
          ...wh,
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'warehouses', wh.id), payload);
      }
      for (const v of BASELINE_VENDORS) {
        batch.set(doc(db, 'vendors', v.id), { ...v, updatedAt: serverTimestamp() });
      }
      for (const p of BASELINE_PRODUCTS) {
        const { isBaseline: _ignore, ...clean } = p;
        batch.set(doc(db, 'products', p.id), { ...clean, updatedAt: serverTimestamp() });
        for (const variant of p.variants) {
          batch.set(doc(db, 'inventory', variant.sku), {
            sku: variant.sku,
            productId: p.id,
            variantId: variant.id,
            warehouseId: variant.warehouseId,
            availableStock: variant.defaultStock,
            reservedStock: 0,
            incomingStock: 0,
            lowStockThreshold: 4,
            barcode: `890${variant.sku.replace(/[^0-9A-Z]/g, '').slice(0, 10)}`,
            batchCode: 'B-2026-01',
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const c of BASELINE_COUPONS) {
        batch.set(doc(db, 'coupons', c.code), { ...c, updatedAt: serverTimestamp() });
      }
      for (const camp of BASELINE_CAMPAIGNS) {
        batch.set(doc(db, 'campaigns', camp.id), { ...camp, updatedAt: serverTimestamp() });
      }
      batch.set(doc(db, 'cmsConfig', 'homepage'), {
        data: DEFAULT_CMS_DATA,
        updatedAt: serverTimestamp(),
      });
      batch.set(sentinelRef, {
        initialized: true,
        version: 2,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFirestoreInitialized(true);
      await refreshCatalog();
      const baselineProductCount = BASELINE_PRODUCTS.length;
      const baselineSkuCount = BASELINE_PRODUCTS.reduce((sum, p) => sum + p.variants.length, 0);
      pushToast({
        tone: 'ok',
        message: t(
          `Arsenal catalog (${baselineProductCount} products, ${baselineSkuCount} SKU records), warehouses, coupons, and CMS saved to Firestore.`,
          `کاتالوگ آرسنال (${new Intl.NumberFormat('fa-IR').format(baselineProductCount)} محصول، ${new Intl.NumberFormat('fa-IR').format(baselineSkuCount)} کد موجودی)، انبارها، کدهای تخفیف و تنظیمات صفحه در پایگاه داده ذخیره شدند.`,
        ),
      });
    } catch (err) {
      logFn?.(err, OperationType.WRITE, 'cmsConfig/seedState');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    }
  }, [user, isAdmin, refreshCatalog, pushToast, locale, t]);

  // Sync guest cart into Firestore /users/{uid}/carts/active on sign-in
  const cartSyncedUid = useRef<string | null>(null);
  const cartHydratedUid = useRef<string | null>(null);
  useEffect(() => {
    if (!authReady || !user) {
      cartSyncedUid.current = null;
      cartHydratedUid.current = null;
      return;
    }
    if (cartSyncedUid.current === user.uid) return;
    const uid = user.uid;
    cartSyncedUid.current = uid;
    cartHydratedUid.current = null;

    void (async () => {
      try {
        const [{ doc, getDoc }, { db }] = await Promise.all([
          import('firebase/firestore'),
          import('../firebase/config'),
        ]);
        const ref = doc(db, 'users', uid, 'carts', 'active');
        const snap = await getDoc(ref);
        if (cartSyncedUid.current !== uid) return;
        if (snap.exists()) {
          const remote = ((snap.data()?.items as CartItem[] | undefined) ?? []).filter(
            (i) => i?.productId && !i.productId.startsWith('kvn-'),
          );
          setCart((local) => {
            const bySku = new Map<string, CartItem>();
            for (const item of remote) bySku.set(item.sku, item);
            for (const item of local) {
              const prev = bySku.get(item.sku);
              bySku.set(item.sku, prev ? { ...item, quantity: Math.min(20, Math.max(prev.quantity, item.quantity)) } : item);
            }
            return Array.from(bySku.values());
          });
          if (typeof snap.data()?.giftWrap === 'boolean') setGiftWrap(Boolean(snap.data()?.giftWrap));
          if (typeof snap.data()?.orderNote === 'string') setOrderNote(String(snap.data()?.orderNote));
        }
      } catch (err) {
        console.error('Cart load skipped:', err);
      } finally {
        if (cartSyncedUid.current === uid) {
          cartHydratedUid.current = uid;
        }
      }
    })();
  }, [authReady, user]);

  // Persist cart to localStorage and debounced to Firestore when authenticated (only after remote hydration completes)
  const syncTimer = useRef<number | null>(null);
  useEffect(() => {
    writeJson(LS_CART, cart);
    if (!user || !user.emailVerified || cartHydratedUid.current !== user.uid) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      if (cartHydratedUid.current !== user.uid) return;
      void Promise.all([import('firebase/firestore'), import('../firebase/config')])
        .then(([{ doc, serverTimestamp, setDoc }, { db }]) =>
          setDoc(doc(db, 'users', user.uid, 'carts', 'active'), {
            items: cart.slice(0, 50),
            couponCode: couponCode.slice(0, 40),
            giftWrap,
            orderNote: orderNote.slice(0, 500),
            updatedAt: serverTimestamp(),
          }),
        )
        .catch((err) => console.error('Cart sync error:', err));
    }, 1000);
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    };
  }, [cart, couponCode, giftWrap, orderNote, user]);

  useEffect(() => writeJson(LS_SAVED, savedForLater), [savedForLater]);
  useEffect(() => writeJson(LS_WISHLIST, wishlist), [wishlist]);
  useEffect(() => writeJson(LS_RECENT, recentlyViewed), [recentlyViewed]);
  useEffect(() => writeJson(LS_COMPARE, compareIds), [compareIds]);
  useEffect(() => writeJson(LS_SEARCH_HIST, searchHistory), [searchHistory]);
  useEffect(() => writeJson(LS_SAVED_SEARCH, savedSearches), [savedSearches]);

  const products = useMemo(() => allProducts.filter((p) => !p.archived), [allProducts]);

  const quote = useMemo(
    () =>
      calculateCartQuote({
        items: cart,
        products: allProducts,
        inventoryBySku,
        coupon: resolvedCoupon,
        couponCodeAttempted: couponCode,
        customerEmail: user?.email ?? null,
        country: shippingCountry,
        shippingMethod,
        giftWrap,
        currency,
      }),
    [cart, allProducts, inventoryBySku, resolvedCoupon, couponCode, user?.email, shippingCountry, shippingMethod, giftWrap, currency],
  );

  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);

  const addToCart = useCallback(
    (item: CartItem, openDrawer = true) => {
      setCart((prev) => {
        const idx = prev.findIndex((x) => x.sku === item.sku);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            quantity: Math.min(20, next[idx].quantity + Math.max(1, item.quantity)),
            isSubscription: item.isSubscription ?? next[idx].isSubscription,
            subscriptionIntervalDays: item.subscriptionIntervalDays ?? next[idx].subscriptionIntervalDays,
          };
          return next;
        }
        return [...prev, { ...item, quantity: Math.max(1, Math.min(20, item.quantity)) }];
      });
      if (openDrawer) setCartOpen(true);
      else pushToast({ message: t('Added to bag.', 'به سبد خرید اضافه شد.') });
    },
    [pushToast, t],
  );

  const updateCartQty = useCallback((sku: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((x) => x.sku !== sku);
      return prev.map((x) => (x.sku === sku ? { ...x, quantity: Math.min(20, quantity) } : x));
    });
  }, []);

  const removeFromCart = useCallback(
    (sku: string) => {
      const removed = cart.find((x) => x.sku === sku);
      setCart((prev) => prev.filter((x) => x.sku !== sku));
      if (removed) {
        pushToast({
          message: t('Removed from bag.', 'از سبد خرید حذف شد.'),
          actionLabel: t('Undo', 'بازگردانی'),
          onAction: () => {
            setCart((curr) => (curr.some((x) => x.sku === removed.sku) ? curr : [...curr, removed]));
          },
        });
      }
    },
    [cart, pushToast, t],
  );

  const saveItemForLater = useCallback(
    (sku: string) => {
      const target = cart.find((x) => x.sku === sku);
      if (!target) return;
      setCart((prev) => prev.filter((x) => x.sku !== sku));
      setSavedForLater((s) => (s.some((x) => x.sku === sku) ? s : [...s, target]));
    },
    [cart],
  );

  const moveSavedToCart = useCallback(
    (sku: string) => {
      const target = savedForLater.find((x) => x.sku === sku);
      if (!target) return;
      setSavedForLater((prev) => prev.filter((x) => x.sku !== sku));
      setCart((c) => (c.some((x) => x.sku === sku) ? c : [...c, target]));
    },
    [savedForLater],
  );

  const removeSavedItem = useCallback((sku: string) => {
    setSavedForLater((prev) => prev.filter((x) => x.sku !== sku));
  }, []);

  const couponReqSeqRef = useRef(0);
  const setCouponCode = useCallback(async (raw: string) => {
    const reqSeq = ++couponReqSeqRef.current;
    const code = raw.trim().toUpperCase();
    setCouponCodeState(code);
    if (!code) {
      setResolvedCoupon(null);
      return;
    }
    try {
      if (/^[A-Z0-9_-]{3,40}$/.test(code)) {
        const [{ doc, getDoc }, { db }] = await Promise.all([
          import('firebase/firestore'),
          import('../firebase/config'),
        ]);
        const snap = await getDoc(doc(db, 'coupons', code));
        if (couponReqSeqRef.current !== reqSeq) return;
        if (snap.exists()) {
          setResolvedCoupon(snap.data() as Coupon);
          return;
        }
      }
    } catch {
      // fall through to baseline coupons
    }
    if (couponReqSeqRef.current !== reqSeq) return;
    const base = BASELINE_COUPONS.find((c) => c.code === code) ?? null;
    setResolvedCoupon(base);
  }, []);

  const clearCoupon = useCallback(() => {
    couponReqSeqRef.current += 1;
    setCouponCodeState('');
    setResolvedCoupon(null);
  }, []);

  const clearCart = useCallback(() => {
    couponReqSeqRef.current += 1;
    setCart([]);
    setCouponCodeState('');
    setResolvedCoupon(null);
    setGiftWrap(false);
    setOrderNote('');
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      const exists = wishlist.includes(productId);
      setWishlist((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev.slice(0, 49)],
      );
      pushToast({
        message: exists
          ? t('Removed from saved items.', 'از فهرست علاقه‌مندی حذف شد.')
          : t('Saved to your list.', 'در فهرست علاقه‌مندی ذخیره شد.'),
      });
    },
    [wishlist, pushToast, t],
  );

  const trackProductView = useCallback((productId: string) => {
    setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 12));
  }, []);

  const toggleCompare = useCallback(
    (productId: string) => {
      if (compareIds.includes(productId)) {
        setCompareIds((prev) => prev.filter((id) => id !== productId));
        return;
      }
      if (compareIds.length >= 4) {
        pushToast({ message: t('Compare up to 4 items at once.', 'حداکثر ۴ محصول هم‌زمان قابل مقایسه است.') });
        return;
      }
      setCompareIds((prev) => (prev.includes(productId) || prev.length >= 4 ? prev : [...prev, productId]));
    },
    [compareIds, pushToast, t],
  );

  const clearCompare = useCallback(() => setCompareIds([]), []);

  const recordSearch = useCallback((q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    setSearchHistory((prev) => [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8));
  }, []);

  const toggleSavedSearch = useCallback(
    (q: string) => {
      const clean = q.trim();
      if (!clean) return;
      const exists = savedSearches.some((x) => x.toLowerCase() === clean.toLowerCase());
      setSavedSearches((prev) => {
        const has = prev.some((x) => x.toLowerCase() === clean.toLowerCase());
        return has ? prev.filter((x) => x.toLowerCase() !== clean.toLowerCase()) : [clean, ...prev.slice(0, 11)];
      });
      pushToast({
        message: exists ? t('Removed saved search.', 'جستجوی ذخیره‌شده حذف شد.') : t('Search saved.', 'جستجو ذخیره شد.'),
      });
    },
    [savedSearches, pushToast, t],
  );


  const value = useMemo<StoreContextValue>(
    () => ({
      path: loc.path,
      search: loc.search,
      navigate,
      products,
      allProducts,
      inventoryBySku,
      vendors,
      campaigns,
      cms,
      catalogLoading,
      firestoreInitialized,
      refreshCatalog,
      initializeCatalogInFirestore,
      cart,
      savedForLater,
      couponCode,
      giftWrap,
      orderNote,
      shippingCountry,
      shippingMethod,
      quote,
      cartCount,
      addToCart,
      updateCartQty,
      removeFromCart,
      saveItemForLater,
      moveSavedToCart,
      removeSavedItem,
      setCouponCode,
      clearCoupon,
      setGiftWrap,
      setOrderNote,
      setShippingCountry,
      setShippingMethod,
      clearCart,
      wishlist,
      toggleWishlist,
      recentlyViewed,
      trackProductView,
      compareIds,
      toggleCompare,
      clearCompare,
      searchHistory,
      savedSearches,
      recordSearch,
      toggleSavedSearch,
      cartOpen,
      setCartOpen,
      searchOpen,
      setSearchOpen,
      conciergeOpen,
      setConciergeOpen,
      quickViewProductId,
      setQuickViewProductId,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      loc,
      navigate,
      products,
      allProducts,
      inventoryBySku,
      vendors,
      campaigns,
      cms,
      catalogLoading,
      firestoreInitialized,
      refreshCatalog,
      initializeCatalogInFirestore,
      cart,
      savedForLater,
      couponCode,
      giftWrap,
      orderNote,
      shippingCountry,
      shippingMethod,
      quote,
      cartCount,
      addToCart,
      updateCartQty,
      removeFromCart,
      saveItemForLater,
      moveSavedToCart,
      removeSavedItem,
      setCouponCode,
      clearCoupon,
      clearCart,
      wishlist,
      toggleWishlist,
      recentlyViewed,
      trackProductView,
      compareIds,
      toggleCompare,
      clearCompare,
      searchHistory,
      savedSearches,
      recordSearch,
      toggleSavedSearch,
      cartOpen,
      searchOpen,
      conciergeOpen,
      quickViewProductId,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
