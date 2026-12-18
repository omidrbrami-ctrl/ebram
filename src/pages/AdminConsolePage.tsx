import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  Clock,
  Command,
  Download,
  FileText,
  LifeBuoy,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Store,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, formatFriendlyFirestoreError } from '../firebase/config';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CATEGORIES, STAFF_ROLE_LABELS } from '../shared/catalog';
import { formatStatusLabel, sanitizeId } from '../shared/commerce';
import { SeoHead } from '../components/SeoHead';
import {
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
  SpotlightBox,
  useBodyScrollLock,
  useEscapeKey,
} from '../components/MotionPrimitives';
import { AdminCatalogOps } from '../components/admin/AdminCatalogOps';
import { AdminGrowthCms } from '../components/admin/AdminGrowthCms';
import type {
  AdminMember,
  AuditLog,
  Campaign,
  Coupon,
  InventoryRecord,
  Order,
  OrderStatus,
  PaymentStatus,
  ProductQuestion,
  PurchaseOrder,
  Review,
  StockMovement,
  SupportTicket,
  UserProfile,
  VendorApplication,
  VendorOrder,
  Warehouse,
} from '../types/commerce';

type ConsoleTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'warehouses'
  | 'customers'
  | 'vendors'
  | 'marketing'
  | 'moderation'
  | 'support'
  | 'cms'
  | 'staff'
  | 'audit'
  | 'system';

interface NewsletterEntry {
  id: string;
  email: string;
  locale: 'en' | 'fa';
  createdAt?: unknown;
}

function toDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return new Date(Number((val as { seconds: number }).seconds) * 1000);
  }
  return null;
}

function downloadCsv(filename: string, rows: string[][]) {
  const escaped = rows
    .map((r) =>
      r
        .map((cell) => {
          const raw = String(cell ?? '');
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(','),
    )
    .join('\n');
  const blob = new Blob([escaped], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const ORDER_STATUSES: OrderStatus[] = [
  'pending_payment',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancel_requested',
  'cancelled',
  'return_requested',
  'refunded',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'pending',
  'test_succeeded',
  'awaiting_verification',
  'cod_pending',
  'failed',
  'refunded',
  'integration_pending',
];

export function AdminConsolePage() {
  const { user, profile, staffRole, isStaff, isAdmin, isSuperAdmin, authReady, signingIn, signInWithGoogle } = useAuth();
  const { t, locale, isRtl, setLocale, money, num, formatDate } = useI18n();
  const {
    navigate,
    allProducts,
    vendors,
    cms,
    firestoreInitialized,
    refreshCatalog,
    initializeCatalogInFirestore,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<ConsoleTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Operational collections
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [applications, setApplications] = useState<VendorApplication[]>([]);
  const [vendorOrders, setVendorOrders] = useState<VendorOrder[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [newsletter, setNewsletter] = useState<NewsletterEntry[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Overview filters
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 365>(30);

  // Orders filters & drawer
  const [orderQuery, setOrderQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderPage, setOrderPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState('');

  // Customers adjust modal
  const [custTarget, setCustTarget] = useState<UserProfile | null>(null);
  const [custPoints, setCustPoints] = useState('0');
  const [custCreditUsd, setCustCreditUsd] = useState('0');

  // Vendor approval commission
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});

  // Role capabilities (mirror firestore.rules)
  const canManageProducts = isAdmin || staffRole === 'product_manager';
  const canManageInventory = isAdmin || staffRole === 'inventory_manager';
  const canManageOrders = isAdmin || staffRole === 'finance_operator' || staffRole === 'support_agent';
  const canManageMarketing = isAdmin || staffRole === 'marketing_manager';
  const canManageSupport = isAdmin || staffRole === 'support_agent';

  const notify = useCallback(
    (message: string, tone: 'neutral' | 'ok' | 'danger' = 'neutral') => pushToast({ message, tone }),
    [pushToast],
  );

  const addAuditLog = useCallback(
    async (action: string, entityType: string, entityId: string, summary: string) => {
      if (!user || !isStaff) return;
      try {
        await addDoc(collection(db, 'auditLogs'), {
          actorUid: user.uid,
          actorEmail: (user.email || '').slice(0, 254),
          action: action.slice(0, 100),
          entityType: entityType.slice(0, 60),
          entityId: entityId.slice(0, 128),
          summary: summary.slice(0, 400),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Audit log skipped:', err);
      }
    },
    [user, isStaff],
  );

  const loadConsoleData = useCallback(async () => {
    if (!user || !isStaff) return;
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        getDocs(query(collection(db, 'orders'), limit(250))),
        getDocs(query(collection(db, 'inventory'), limit(250))),
        getDocs(query(collection(db, 'warehouses'), limit(250))),
        getDocs(query(collection(db, 'purchaseOrders'), limit(250))),
        getDocs(query(collection(db, 'stockMovements'), limit(250))),
        getDocs(query(collection(db, 'users'), limit(250))),
        getDocs(query(collection(db, 'vendorApplications'), limit(250))),
        getDocs(query(collection(db, 'vendorOrders'), limit(250))),
        getDocs(query(collection(db, 'coupons'), limit(250))),
        getDocs(query(collection(db, 'campaigns'), limit(250))),
        getDocs(query(collection(db, 'newsletter'), limit(250))),
        getDocs(query(collection(db, 'reviews'), limit(250))),
        getDocs(query(collection(db, 'questions'), limit(250))),
        getDocs(query(collection(db, 'supportTickets'), limit(250))),
        getDocs(query(collection(db, 'admins'), limit(250))),
        getDocs(query(collection(db, 'auditLogs'), limit(250))),
      ]);

      const read = <T,>(idx: number): T[] => {
        const res = results[idx];
        if (res.status !== 'fulfilled') return [];
        return res.value.docs.slice(0, 250).map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
      };

      const byNewest = <T extends { createdAt?: unknown }>(list: T[]) =>
        [...list].sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0));

      setOrders(byNewest(read<Order>(0)));
      setInventory(read<InventoryRecord>(1));
      setWarehouses(read<Warehouse>(2));
      setPurchaseOrders(byNewest(read<PurchaseOrder>(3)));
      setStockMovements(byNewest(read<StockMovement>(4)));
      setCustomers(byNewest(read<UserProfile>(5)));
      setApplications(byNewest(read<VendorApplication>(6)));
      setVendorOrders(byNewest(read<VendorOrder>(7)));
      setCoupons(read<Coupon>(8));
      setCampaigns(read<Campaign>(9));
      setNewsletter(byNewest(read<NewsletterEntry>(10)));
      setReviews(byNewest(read<Review>(11)));
      setQuestions(byNewest(read<ProductQuestion>(12)));
      setTickets(byNewest(read<SupportTicket>(13)));
      setAdmins(read<AdminMember>(14));
      setAuditLogs(byNewest(read<AuditLog>(15)));
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setLoading(false);
    }
  }, [user, isStaff, notify]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadConsoleData(), refreshCatalog()]);
  }, [loadConsoleData, refreshCatalog]);

  useEffect(() => {
    if (authReady && isStaff) {
      void loadConsoleData();
    }
  }, [authReady, isStaff, loadConsoleData]);

  // Global Cmd+K / Ctrl+K command palette shortcut for staff
  useEffect(() => {
    if (!isStaff) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdQuery('');
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStaff]);

  useEscapeKey(cmdOpen, () => setCmdOpen(false));
  useEscapeKey(sidebarOpen, () => setSidebarOpen(false));
  useEscapeKey(Boolean(selectedOrderId), () => setSelectedOrderId(null));
  useEscapeKey(Boolean(custTarget), () => setCustTarget(null));
  useBodyScrollLock(cmdOpen || sidebarOpen || Boolean(selectedOrderId) || Boolean(custTarget));

  const catalogProductCount = allProducts.length;
  const catalogSkuCount = useMemo(
    () => allProducts.reduce((sum, p) => sum + p.variants.length, 0),
    [allProducts],
  );

  const exportOrdersCsv = useCallback(() => {
    downloadCsv('arsenal-orders.csv', [
      ['OrderNumber', 'Email', 'Status', 'PaymentStatus', 'TestMode', 'TotalUSD', 'Currency'],
      ...orders.map((o) => [
        o.orderNumber,
        o.customerEmail,
        o.status,
        o.paymentStatus,
        String(o.isTestMode),
        (o.totalCents / 100).toFixed(2),
        o.currency,
      ]),
    ]);
  }, [orders]);

  // -------------------- Analytics (Strictly Measured from Firestore) --------------------
  const analytics = useMemo(() => {
    const cutoff = Date.now() - rangeDays * 86400 * 1000;
    const inRange = orders.filter((o) => {
      const d = toDate(o.createdAt);
      return !d || d.getTime() >= cutoff;
    });
    const nonCancelled = inRange.filter((o) => o.status !== 'cancelled' && o.status !== 'refunded');
    const grossCents = nonCancelled.reduce((s, o) => s + (o.totalCents || 0), 0);
    const aovCents = nonCancelled.length > 0 ? Math.round(grossCents / nonCancelled.length) : 0;
    const testOrderCount = inRange.filter((o) => o.isTestMode).length;
    const openTickets = tickets.filter((tk) => tk.status !== 'resolved' && tk.status !== 'closed').length;
    const lowStock = inventory.filter((r) => r.availableStock <= r.lowStockThreshold).length;
    const pendingApps = applications.filter((a) => a.status === 'pending').length;
    const awaitingPayment = orders.filter(
      (o) => o.paymentStatus === 'awaiting_verification' || o.paymentStatus === 'pending',
    ).length;

    // Order status distribution (from orders in range)
    const statusColors: Record<string, string> = {
      delivered: '#135D3B',
      confirmed: '#111214',
      processing: '#8C723C',
      shipped: '#2E3239',
      pending_payment: '#8F5B00',
      cancel_requested: '#C8102E',
      cancelled: '#55585E',
      return_requested: '#A20C24',
      refunded: '#787C82',
    };
    const statusMap = new Map<string, number>();
    for (const o of inRange) {
      statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);
    }
    const statusBreakdown = Array.from(statusMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({
        status,
        count,
        color: statusColors[status] ?? '#55585E',
      }));

    // Revenue by day (skip orders without valid timestamps to prevent malformed axis labels)
    const dayMap = new Map<string, number>();
    for (const o of nonCancelled) {
      const d = toDate(o.createdAt);
      if (!d) continue;
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, (dayMap.get(key) ?? 0) + o.totalCents / 100);
    }
    const revenueByDay = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, usd]) => ({ date: date.slice(5), usd: Number(usd.toFixed(2)) }));

    // Revenue by category
    const prodCat = new Map<string, string>();
    for (const p of allProducts) prodCat.set(p.id, p.category);
    const catMap = new Map<string, number>();
    for (const o of nonCancelled) {
      for (const item of o.items ?? []) {
        const cat = prodCat.get(item.productId) ?? 'other';
        catMap.set(cat, (catMap.get(cat) ?? 0) + (item.lineTotalCents || 0) / 100);
      }
    }
    const revenueByCategory = Array.from(catMap.entries()).map(([category, usd]) => {
      const catMeta = CATEGORIES.find((c) => c.id === category);
      const label = catMeta
        ? locale === 'fa'
          ? catMeta.labelFa
          : catMeta.labelEn
        : category === 'other'
        ? locale === 'fa'
          ? 'سایر'
          : 'Other'
        : category;
      return {
        category,
        label,
        usd: Number(usd.toFixed(2)),
      };
    });

    return {
      orderCount: inRange.length,
      nonCancelledCount: nonCancelled.length,
      grossCents,
      aovCents,
      testOrderCount,
      openTickets,
      lowStock,
      pendingApps,
      awaitingPayment,
      statusBreakdown,
      revenueByDay,
      revenueByCategory,
    };
  }, [orders, rangeDays, tickets, inventory, applications, allProducts, locale]);

  // -------------------- Orders filtering --------------------
  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q)
      );
    });
  }, [orders, orderQuery, orderStatusFilter]);

  const pageSize = 10;
  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safeOrderPage = Math.min(orderPage, totalOrderPages);
  const pagedOrders = filteredOrders.slice((safeOrderPage - 1) * pageSize, safeOrderPage * pageSize);
  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

  const handleUpdateOrder = async (
    order: Order,
    patch: Partial<Pick<Order, 'status' | 'paymentStatus' | 'trackingCode'>>,
  ) => {
    if (!canManageOrders) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      await addAuditLog('order.update', 'order', order.id, `Updated ${order.orderNumber}: ${JSON.stringify(patch)}`);
      await loadConsoleData();
      notify(t('Order updated.', 'سفارش به‌روزرسانی شد.'), 'ok');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Customer loyalty/credit --------------------
  const handleSaveCustomerBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custTarget || !isAdmin) return;
    const loyaltyPoints = Math.max(0, Math.min(10000000, Math.trunc(Number(custPoints) || 0)));
    const storeCreditCents = Math.max(0, Math.min(100000000, Math.round(Number(custCreditUsd || 0) * 100)));
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', custTarget.uid), {
        loyaltyPoints,
        storeCreditCents,
        updatedAt: serverTimestamp(),
      });
      await addAuditLog(
        'customer.balance',
        'user',
        custTarget.uid,
        `Set ${custTarget.email} loyalty=${loyaltyPoints} pts, credit=$${(storeCreditCents / 100).toFixed(2)}`,
      );
      setCustTarget(null);
      await loadConsoleData();
      notify(t('Customer balance updated.', 'موجودی مشتری به‌روزرسانی شد.'), 'ok');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Vendor approval --------------------
  const handleReviewApplication = async (app: VendorApplication, decision: 'approved' | 'rejected') => {
    if (!isAdmin || app.status !== 'pending') return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'vendorApplications', app.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      if (decision === 'approved') {
        const rawSlug = sanitizeId(app.studioName.toLowerCase().replace(/\s+/g, '-'));
        const baseId = rawSlug.length >= 2 ? rawSlug : `vendor-${app.id.slice(0, 8)}`;
        const vendorId = vendors.some((v) => v.id === baseId)
          ? `${baseId.slice(0, 110)}-${app.id.slice(0, 6)}`
          : baseId;
        const commission = Math.max(0, Math.min(60, Number(commissionDrafts[app.id] ?? 12)));
        const country = (app.country || 'US').trim().toUpperCase().slice(0, 2);
        batch.set(doc(db, 'vendors', vendorId), {
          id: vendorId,
          ownerUid: app.applicantUid,
          nameEn: app.studioName.slice(0, 120),
          nameFa: app.studioName.slice(0, 120),
          slug: vendorId,
          country: country.length === 2 ? country : 'US',
          verified: true,
          status: 'active',
          commissionRatePct: Number.isFinite(commission) ? commission : 12,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await addAuditLog(`vendor_app.${decision}`, 'vendorApplication', app.id, `${decision} application for ${app.studioName}`);
      await refreshAll();
      notify(
        decision === 'approved' ? t('Vendor approved and created.', 'فروشنده تأیید و فعال شد.') : t('Application rejected.', 'درخواست رد شد.'),
        'ok',
      );
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleSettleVendorOrder = async (vo: VendorOrder) => {
    if (!canManageOrders) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'vendorOrders', vo.id), {
        status: 'settled',
        updatedAt: serverTimestamp(),
      });
      await addAuditLog('vendor_order.settle', 'vendorOrder', vo.id, `Marked allocation ${vo.orderNumber} (${vo.vendorId}) settled`);
      await loadConsoleData();
      notify(t('Allocation marked settled.', 'تسویه فروشنده ثبت شد.'), 'ok');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Auth Gate --------------------
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0B0D] bg-grid-dark text-xs text-white/70">
        {t('Verifying session...', 'در حال بررسی نشست...')}
      </div>
    );
  }

  if (!user || !isStaff) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0B0D] bg-grid-dark p-6 relative overflow-hidden">
        <SeoHead title={t('Operations Console — Arsenal', 'پنل عملیات — آرسنال')} />
        <div className="corner-tick relative w-full max-w-md bg-[#111317] border border-white/15 p-8 md:p-10 space-y-6 text-center text-white shadow-2xl">
          <div className="space-y-3">
            <p className="font-display text-2xl font-bold uppercase tracking-[0.2em] text-[#C8102E]">
              {t('ARSENAL.', 'آرسنال.')}
            </p>
            <div className="w-10 h-10 mx-auto border border-white/15 bg-white/[0.04] flex items-center justify-center">
              <Shield className="w-5 h-5 text-[#C8102E]" />
            </div>
            <h1 className="font-display text-2xl font-bold uppercase text-white">
              {t('Operations Console', 'پنل مدیریت عملیات')}
            </h1>
            <p className="text-xs text-[#A9ADB6] leading-relaxed">
              {!user
                ? t('Sign in with an authorized staff Google account to access orders, inventory, CMS, and analytics.', 'برای دسترسی به سفارش‌ها، انبار، محتوا و گزارش‌ها با حساب کارمندی مجاز وارد شوید.')
                : t('Your current account does not hold a staff role. Request assignment from a Super Administrator.', 'حساب فعلی شما نقش کارمندی ندارد. از مدیر کل درخواست دسترسی نمایید.')}
            </p>
          </div>
          {!user ? (
            <div className="space-y-3">
              <AuthErrorNotice className="text-start" />
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="btn-sheen w-full py-3 text-xs font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:opacity-60 transition-colors"
              >
                {signingIn ? t('Signing in...', 'در حال اتصال به گوگل...') : t('Sign in with Google', 'ورود با گوگل')}
              </button>
            </div>
          ) : (
            <p className="text-[11px] font-mono-num text-[#A9ADB6] border-y border-white/10 py-2">{user.email}</p>
          )}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs text-[#A9ADB6] hover:text-white underline underline-offset-4 transition-colors"
          >
            {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            {t('Return to storefront', 'بازگشت به فروشگاه')}
          </button>
        </div>
      </div>
    );
  }

  type NavGroup = 'operations' | 'catalog' | 'growth' | 'system';
  const navGroups: Array<{ id: NavGroup; label: string }> = [
    { id: 'operations', label: t('Operations', 'عملیات') },
    { id: 'catalog', label: t('Catalog & Stock', 'کاتالوگ و انبار') },
    { id: 'growth', label: t('Growth & CX', 'رشد و مشتریان') },
    { id: 'system', label: t('System', 'سیستم') },
  ];

  const navItems: Array<{
    id: ConsoleTab;
    group: NavGroup;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    alert?: boolean;
  }> = [
    { id: 'overview', group: 'operations', label: t('Overview', 'نمای کلی'), icon: BarChart3 },
    { id: 'orders', group: 'operations', label: t('Orders', 'سفارش‌ها'), icon: ClipboardList, count: orders.length },
    { id: 'vendors', group: 'operations', label: t('Vendors', 'فروشندگان'), icon: Store, count: analytics.pendingApps || undefined, alert: analytics.pendingApps > 0 },
    { id: 'products', group: 'catalog', label: t('Products', 'محصولات'), icon: Package, count: allProducts.length },
    { id: 'inventory', group: 'catalog', label: t('Inventory', 'موجودی'), icon: Boxes, count: analytics.lowStock || undefined, alert: analytics.lowStock > 0 },
    { id: 'warehouses', group: 'catalog', label: t('Warehouses', 'انبارها'), icon: Building2 },
    { id: 'customers', group: 'growth', label: t('Customers', 'مشتریان'), icon: Users, count: customers.length },
    { id: 'marketing', group: 'growth', label: t('Marketing', 'بازاریابی'), icon: Megaphone },
    { id: 'moderation', group: 'growth', label: t('Reviews & Q&A', 'دیدگاه‌ها'), icon: MessageSquare },
    { id: 'support', group: 'growth', label: t('Support Desk', 'پشتیبانی'), icon: LifeBuoy, count: analytics.openTickets || undefined, alert: analytics.openTickets > 0 },
    { id: 'cms', group: 'system', label: t('CMS & Home', 'صفحه اصلی'), icon: FileText },
    { id: 'staff', group: 'system', label: t('Staff & RBAC', 'دسترسی‌ها'), icon: Shield },
    { id: 'audit', group: 'system', label: t('Audit Logs', 'گزارش رویداد'), icon: FileText },
    { id: 'system', group: 'system', label: t('Integrations', 'یکپارچه‌سازی'), icon: Settings },
  ];

  const activeNav = navItems.find((n) => n.id === tab);

  const normalizedCmd = cmdQuery.trim().toLowerCase();
  const cmdTabs = navItems.filter(
    (item) => !normalizedCmd || item.label.toLowerCase().includes(normalizedCmd) || item.id.includes(normalizedCmd),
  );
  const cmdOrders = normalizedCmd
    ? orders
        .filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(normalizedCmd) ||
            o.customerEmail.toLowerCase().includes(normalizedCmd) ||
            o.customerName.toLowerCase().includes(normalizedCmd),
        )
        .slice(0, 5)
    : [];
  const cmdProducts = normalizedCmd
    ? allProducts
        .filter(
          (p) =>
            p.titleEn.toLowerCase().includes(normalizedCmd) ||
            p.titleFa.toLowerCase().includes(normalizedCmd) ||
            p.variants.some((v) => v.sku.toLowerCase().includes(normalizedCmd)),
        )
        .slice(0, 5)
    : [];

  const renderSidebarNav = (mobile: boolean) => (
    <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto admin-scroll text-xs">
      {navGroups.map((group) => {
        const items = navItems.filter((n) => n.group === group.id);
        return (
          <div key={group.id} className="space-y-1">
            <p className="px-3 text-[10px] tracking-[0.14em] uppercase text-[#787C82] font-medium">
              {group.label}
            </p>
            {items.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (mobile) setSidebarOpen(false);
                  }}
                  className={`relative w-full flex items-center justify-between px-3 py-2 text-start transition-colors ${
                    active
                      ? 'bg-white/[0.08] text-white font-medium'
                      : 'text-[#A9ADB6] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {active && !mobile && (
                    <motion.span
                      layoutId="admin-nav-rail"
                      transition={SPRING_SNAPPY}
                      className="absolute start-0 inset-y-0 w-[3px] bg-[#C8102E]"
                    />
                  )}
                  {active && mobile && (
                    <span className="absolute start-0 inset-y-0 w-[3px] bg-[#C8102E]" />
                  )}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#C8102E]' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`font-mono-num text-[11px] ${
                        item.alert ? 'text-[#F0566F] font-medium' : active ? 'text-white/80' : 'text-[#787C82]'
                      }`}
                    >
                      {num(item.count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const tooltipStyle = {
    contentStyle: {
      backgroundColor: '#0A0B0D',
      border: '1px solid rgba(255,255,255,0.14)',
      borderRadius: 0,
      color: '#FFFFFF',
      fontSize: '12px',
    },
    labelStyle: { color: '#A9ADB6', marginBottom: 4 },
    itemStyle: { color: '#FFFFFF' },
  };

  return (
    <div className="min-h-screen flex bg-[#F5F5F2] text-[#141517]">
      <SeoHead title={`${activeNav?.label ?? 'Console'} — ${t('Arsenal Operations', 'مدیریت آرسنال')}`} />

      {/* Sidebar (Desktop Obsidian Pro) */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#0A0B0D] text-white border-e border-white/10 sticky top-0 h-screen">
        <div className="h-14 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-bold uppercase tracking-[0.14em] text-white hover:text-[#C8102E] transition-colors"
          >
            {t('ARSENAL', 'آرسنال')}
            <span className="text-[#C8102E]">.</span>
          </button>
          <span className="text-[10px] tracking-[0.14em] uppercase text-[#787C82]">
            {t('Console', 'عملیات')}
          </span>
        </div>
        {renderSidebarNav(false)}
        <div className="p-4 border-t border-white/10 text-xs space-y-2 shrink-0 bg-white/[0.02]">
          <p className="font-medium text-white truncate">{profile?.displayName || user.email}</p>
          <p className="text-[11px] text-[#787C82] truncate">
            {staffRole ? (locale === 'fa' ? STAFF_ROLE_LABELS[staffRole].fa : STAFF_ROLE_LABELS[staffRole].en) : ''}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-[11px] text-[#F0566F] hover:text-white transition-colors pt-0.5"
          >
            {isRtl ? <ArrowRight className="w-3 h-3" /> : <ArrowLeft className="w-3 h-3" />}
            {t('Back to storefront', 'بازگشت به فروشگاه')}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-[#0A0B0D]/70"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '100%' : '-100%' }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="relative z-10 w-64 bg-[#0A0B0D] text-white h-full border-e border-white/10 flex flex-col"
            >
              <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
                <span className="font-display text-xl font-bold uppercase tracking-[0.14em] text-white">
                  {t('ARSENAL', 'آرسنال')}
                  <span className="text-[#C8102E]">.</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label={t('Close menu', 'بستن منو')}
                  className="text-[#A9ADB6] hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarNav(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Workspace Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-md border-b border-[#E3E3DF] px-4 md:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-[#111214]"
              aria-label={t('Menu', 'منو')}
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-[#787C82] hidden sm:inline">{t('Operations', 'عملیات')}</span>
            <span className="text-[#C9CBC6] hidden sm:inline">/</span>
            <span className="font-medium text-[#111214] truncate">{activeNav?.label}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 text-xs">
            <button
              type="button"
              onClick={() => {
                setCmdQuery('');
                setCmdOpen(true);
              }}
              className="inline-flex items-center justify-between gap-3 px-3 py-1.5 border border-[#E3E3DF] bg-[#F8F8F6] hover:border-[#111214] text-[#55585E] hover:text-[#111214] transition-colors sm:min-w-[200px]"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">{t('Quick jump...', 'جستجوی سریع...')}</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-0.5 font-mono-num text-[10px] text-[#787C82] border border-[#D8DAD7] bg-white px-1.5 py-0.5">
                <Command className="w-2.5 h-2.5" />K
              </span>
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E3E3DF] bg-white hover:border-[#111214] whitespace-nowrap transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">{t('Refresh', 'بروزرسانی')}</span>
            </button>
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'fa' : 'en')}
              className="px-3 py-1.5 border border-[#E3E3DF] bg-white hover:border-[#111214] whitespace-nowrap transition-colors"
            >
              {locale === 'en' ? 'فارسی' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hidden sm:inline-flex px-3 py-1.5 bg-[#0A0B0D] text-white hover:bg-[#C8102E] whitespace-nowrap transition-colors"
            >
              {t('Storefront', 'فروشگاه')}
            </button>
          </div>
        </header>

        <div className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#E3E3DF]">
                <div>
                  <h1 className="font-display text-3xl md:text-4xl font-bold uppercase text-[#111214] leading-none">
                    {t('Executive Overview', 'نمای اجرایی و تحلیل‌ها')}
                  </h1>
                  <p className="text-xs text-[#55585E] mt-2">
                    {t(
                      'All figures below are computed strictly from live Firestore records. Conversion rate & storefront traffic are unmeasured without an analytics tracker.',
                      'تمامی ارقام زیر مستقیماً از رکوردهای واقعی پایگاه داده محاسبه می‌شوند. نرخ تبدیل و ترافیک بدون ابزار تحلیل مجزا اندازه‌گیری نمی‌شوند.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <div className="inline-flex border border-[#E3E3DF] bg-white p-0.5">
                    {(
                      [
                        [7, t('7D', '۷ روز')],
                        [30, t('30D', '۳۰ روز')],
                        [90, t('90D', '۹۰ روز')],
                        [365, t('12M', '۱۲ ماه')],
                      ] as const
                    ).map(([days, label]) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setRangeDays(days)}
                        className={`relative px-3 py-1.5 font-mono-num transition-colors ${
                          rangeDays === days ? 'text-white font-medium' : 'text-[#55585E] hover:text-[#111214]'
                        }`}
                      >
                        {rangeDays === days && (
                          <motion.span
                            layoutId="admin-range-tab"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 bg-[#0A0B0D]"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={exportOrdersCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#111214] bg-white hover:bg-[#0A0B0D] hover:text-white whitespace-nowrap transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('Export CSV', 'خروجی CSV')}
                  </button>
                </div>
              </div>

              {!firestoreInitialized && isAdmin && (
                <div className="bg-white border border-[#C8102E] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span>
                    {t(
                      `Arsenal catalog is serving from baseline files. Initialize Firestore once to sync all ${catalogProductCount} products (${catalogSkuCount} apparel & footwear SKUs) and enable live edits.`,
                      `کاتالوگ آرسنال از فایل پایه نمایش داده می‌شود. برای همگام‌سازی ${num(catalogProductCount)} محصول (${num(catalogSkuCount)} کد موجودی) و فعال‌سازی ویرایش زنده، پایگاه داده را یک‌بار راه‌اندازی کنید.`,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('system')}
                    className="px-3.5 py-2 bg-[#C8102E] text-white hover:bg-[#A20C24] whitespace-nowrap transition-colors"
                  >
                    {t('Open System Setup', 'رفتن به راه‌اندازی')}
                  </button>
                </div>
              )}

              {/* Architectural KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <SpotlightBox
                  tone="dark"
                  className="corner-tick bg-[#0A0B0D] text-white border border-white/15 p-5 space-y-2.5"
                >
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#A9ADB6]">
                    {t('Measured Gross Orders', 'مجموع سفارش‌های ثبت‌شده')}
                  </p>
                  <p className="text-3xl font-semibold font-mono-num text-white">
                    {money(analytics.grossCents)}
                  </p>
                  <p className="text-[11px] text-[#A9ADB6]">
                    {num(analytics.nonCancelledCount)} {t('active orders', 'سفارش فعال')} · {num(analytics.testOrderCount)}{' '}
                    {t('test mode', 'آزمایشی')}
                  </p>
                </SpotlightBox>

                {[
                  {
                    label: t('Average Order Value', 'میانگین ارزش سفارش'),
                    value: money(analytics.aovCents),
                    sub: `${num(analytics.orderCount)} ${t('total in window', 'کل در بازه')}`,
                    accent: 'border-t-[#111214]',
                  },
                  {
                    label: t('Registered Customers', 'مشتریان ثبت‌نام‌شده'),
                    value: num(customers.length),
                    sub: `${num(newsletter.length)} ${t('newsletter subscribers', 'عضو خبرنامه')}`,
                    accent: 'border-t-[#8C723C]',
                  },
                  {
                    label: t('Operational Attention', 'موارد نیازمند بررسی'),
                    value: num(analytics.openTickets + analytics.lowStock + analytics.pendingApps),
                    sub: `${num(analytics.openTickets)} ${t('tickets', 'تیکت')} · ${num(analytics.lowStock)} ${t('low stock', 'کمبود')} · ${num(analytics.pendingApps)} ${t('apps', 'درخواست')}`,
                    accent: 'border-t-[#C8102E]',
                  },
                ].map((kpi) => (
                  <SpotlightBox
                    key={kpi.label}
                    tone="light"
                    className={`bg-white border border-[#E3E3DF] border-t-2 ${kpi.accent} p-5 space-y-2.5`}
                  >
                    <p className="text-[11px] uppercase tracking-[0.06em] text-[#55585E]">{kpi.label}</p>
                    <p className="text-3xl font-semibold font-mono-num text-[#111214]">{kpi.value}</p>
                    <p className="text-[11px] text-[#787C82]">{kpi.sub}</p>
                  </SpotlightBox>
                ))}
              </div>

              {/* Action Queue Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    label: t('Awaiting Verification', 'در انتظار تأیید پرداخت'),
                    count: analytics.awaitingPayment,
                    icon: Clock,
                    onClick: () => {
                      setOrderStatusFilter('all');
                      setTab('orders');
                    },
                  },
                  {
                    label: t('Low Stock SKUs', 'کدهای رو به اتمام'),
                    count: analytics.lowStock,
                    icon: AlertTriangle,
                    onClick: () => setTab('inventory'),
                  },
                  {
                    label: t('Open Support Tickets', 'تیکت‌های باز پشتیبانی'),
                    count: analytics.openTickets,
                    icon: LifeBuoy,
                    onClick: () => setTab('support'),
                  },
                  {
                    label: t('Pending Vendor Apps', 'درخواست‌های فروشندگی'),
                    count: analytics.pendingApps,
                    icon: Store,
                    onClick: () => setTab('vendors'),
                  },
                ].map((q) => {
                  const Icon = q.icon;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={q.onClick}
                      className="bg-white border border-[#E3E3DF] hover:border-[#111214] px-4 py-3 flex items-center justify-between gap-3 text-start transition-colors group"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${q.count > 0 ? 'text-[#C8102E]' : 'text-[#787C82]'}`} />
                        <span className="text-xs text-[#55585E] group-hover:text-[#111214] truncate">{q.label}</span>
                      </span>
                      <span
                        className={`font-mono-num text-sm font-semibold shrink-0 ${
                          q.count > 0 ? 'text-[#C8102E]' : 'text-[#787C82]'
                        }`}
                      >
                        {num(q.count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Analytics Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 bg-white border border-[#E3E3DF] p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <h2 className="font-medium text-sm text-[#111214]">
                      {t('Order Volume by Day (USD)', 'حجم سفارش روزانه (دلار)')}
                    </h2>
                    <span className="text-[#787C82]">{t('Measured · last 14 active days', 'اندازه‌گیری‌شده')}</span>
                  </div>
                  <div className="h-64">
                    {analytics.revenueByDay.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <AreaChart data={analytics.revenueByDay}>
                          <defs>
                            <linearGradient id="arsenalRevGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#C8102E" stopOpacity={0.32} />
                              <stop offset="95%" stopColor="#C8102E" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#55585E' }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 11, fill: '#55585E' }} axisLine={false} tickLine={false} />
                          <Tooltip {...tooltipStyle} />
                          <Area
                            type="monotone"
                            dataKey="usd"
                            stroke="#C8102E"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#arsenalRevGrad)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-[#787C82]">
                        {t('No orders placed in this window yet.', 'در این بازه سفارشی ثبت نشده است.')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E3E3DF] p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <h2 className="font-medium text-sm text-[#111214]">
                      {t('Order Status Distribution', 'توزیع وضعیت سفارش‌ها')}
                    </h2>
                    <span className="text-[#787C82] font-mono-num">
                      {num(analytics.orderCount)} {t('orders', 'سفارش')}
                    </span>
                  </div>
                  <div className="h-64 flex flex-col sm:flex-row items-center gap-4">
                    {analytics.statusBreakdown.length > 0 ? (
                      <>
                        <div className="w-full sm:w-1/2 h-44 sm:h-full">
                          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <PieChart>
                              <Pie
                                data={analytics.statusBreakdown}
                                dataKey="count"
                                nameKey="status"
                                innerRadius={48}
                                outerRadius={76}
                                paddingAngle={2}
                                stroke="none"
                              >
                                {analytics.statusBreakdown.map((entry) => (
                                  <Cell key={entry.status} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip {...tooltipStyle} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="w-full sm:w-1/2 space-y-1.5 text-xs overflow-y-auto max-h-48">
                          {analytics.statusBreakdown.map((entry) => (
                            <div key={entry.status} className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 shrink-0"
                                  style={{ backgroundColor: entry.color }}
                                />
                                <span className="truncate text-[#55585E]">
                                  {formatStatusLabel(entry.status, locale)}
                                </span>
                              </span>
                              <span className="font-mono-num font-medium text-[#111214]">
                                {num(entry.count)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#787C82]">
                        {t('Status mix will appear once orders exist.', 'با ثبت سفارش، نمودار وضعیت نمایش داده می‌شود.')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#E3E3DF] p-5 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <h2 className="font-medium text-sm text-[#111214]">
                    {t('Sales by Category (USD)', 'فروش بر اساس دسته‌بندی (دلار)')}
                  </h2>
                  <span className="text-[#787C82]">{t('Measured', 'اندازه‌گیری‌شده')}</span>
                </div>
                <div className="h-60">
                  {analytics.revenueByCategory.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart data={analytics.revenueByCategory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#55585E' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#55585E' }} axisLine={false} tickLine={false} />
                        <Tooltip {...tooltipStyle} />
                        <Bar dataKey="usd" radius={[2, 2, 0, 0]} maxBarSize={64}>
                          {analytics.revenueByCategory.map((entry, idx) => (
                            <Cell key={entry.category} fill={idx === 0 ? '#C8102E' : '#111214'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-[#787C82]">
                      {t('Category revenue will appear once orders exist.', 'با ثبت سفارش، سهم هر دسته‌بندی نمایش داده می‌شود.')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-medium">{t('Orders & Fulfillment', 'سفارش‌ها و ارسال')}</h1>
                <p className="text-xs text-[#585B60] mt-1">{t('Update fulfillment statuses, verify bank transfers, and add tracking codes.', 'به‌روزرسانی وضعیت ارسال، تأیید انتقال بانکی و ثبت کد رهگیری.')}</p>
              </div>
              <div className="bg-white border border-[#E2E3E0] p-4 flex flex-wrap gap-3 text-xs">
                <input
                  type="search"
                  value={orderQuery}
                  onChange={(e) => {
                    setOrderQuery(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder={t('Search order #, customer, email...', 'جستجو شماره سفارش، نام، ایمیل...')}
                  className="flex-1 min-w-[200px] px-3 py-2 border border-[#E2E3E0] bg-[#F7F7F5]"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value);
                    setOrderPage(1);
                  }}
                  className="px-3 py-2 border border-[#E2E3E0] bg-white"
                >
                  <option value="all">{t('All statuses', 'همه وضعیت‌ها')}</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{formatStatusLabel(s, locale)}</option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                    <tr>
                      <th className="py-3 px-4 font-medium text-start">{t('Order', 'سفارش')}</th>
                      <th className="py-3 px-4 font-medium text-start">{t('Customer', 'مشتری')}</th>
                      <th className="py-3 px-4 font-medium text-start">{t('Date', 'تاریخ')}</th>
                      <th className="py-3 px-4 font-medium text-start">{t('Payment', 'پرداخت')}</th>
                      <th className="py-3 px-4 font-medium text-start">{t('Fulfillment', 'وضعیت')}</th>
                      <th className="py-3 px-4 font-medium text-end">{t('Total', 'مبلغ کل')}</th>
                      <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E3E0]">
                    {pagedOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#F7F7F5]/60">
                        <td className="py-3 px-4 font-mono-num font-medium">
                          {o.orderNumber}{o.isTestMode ? ` · ${t('test', 'آزمایشی')}` : ''}
                        </td>
                        <td className="py-3 px-4">
                          <p>{o.customerName}</p>
                          <p className="text-[11px] text-[#787C82]">{o.customerEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-[#787C82] whitespace-nowrap">{formatDate(o.createdAt)}</td>
                        <td className="py-3 px-4 text-[#585B60]">{formatStatusLabel(o.paymentStatus, locale)}</td>
                        <td className="py-3 px-4 text-[#141517]">{formatStatusLabel(o.status, locale)}</td>
                        <td className="py-3 px-4 text-end font-mono-num">{money(o.totalCents)}</td>
                        <td className="py-3 px-4 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrderId(o.id);
                              setTrackingDraft(o.trackingCode ?? '');
                            }}
                            className="underline underline-offset-2 text-[#141517]"
                          >
                            {t('Inspect', 'مشاهده')}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {pagedOrders.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-[#787C82]">{t('No orders found.', 'سفارشی یافت نشد.')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {totalOrderPages > 1 && (
                <div className="flex items-center justify-end gap-2 text-xs">
                  <button type="button" disabled={safeOrderPage <= 1} onClick={() => setOrderPage(Math.max(1, safeOrderPage - 1))} className="px-3 py-1.5 border border-[#E2E3E0] disabled:opacity-40">{t('Prev', 'قبلی')}</button>
                  <span className="font-mono-num text-[#585B60]">{num(safeOrderPage)} / {num(totalOrderPages)}</span>
                  <button type="button" disabled={safeOrderPage >= totalOrderPages} onClick={() => setOrderPage(Math.min(totalOrderPages, safeOrderPage + 1))} className="px-3 py-1.5 border border-[#E2E3E0] disabled:opacity-40">{t('Next', 'بعدی')}</button>
                </div>
              )}

              {/* Order detail drawer */}
              {selectedOrder && (
                <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
                  <div className="fixed inset-0 bg-[#141517]/40" onClick={() => setSelectedOrderId(null)} />
                  <div className="relative z-10 w-full max-w-lg bg-white h-full overflow-y-auto border-s border-[#E2E3E0] p-6 space-y-5 text-xs">
                    <div className="flex items-center justify-between border-b border-[#E2E3E0] pb-3">
                      <div>
                        <h2 className="text-base font-medium font-mono-num">{selectedOrder.orderNumber}</h2>
                        <p className="text-[#787C82]">{selectedOrder.customerName} · {selectedOrder.customerEmail}</p>
                      </div>
                      <button type="button" onClick={() => setSelectedOrderId(null)} aria-label={t('Close', 'بستن')}><X className="w-4 h-4" /></button>
                    </div>

                    {selectedOrder.isTestMode && (
                      <p className="p-3 bg-[#EFEFED] border border-[#8F5B00]/40 text-[#8F5B00]">
                        {t('Safe Test Mode order — no live card was charged.', 'سفارش حالت آزمایشی ایمن — هیچ مبلغ واقعی کسر نشده است.')}
                      </p>
                    )}

                    {canManageOrders && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="text-[#585B60]">{t('Order status', 'وضعیت سفارش')}</span>
                          <select
                            disabled={busy}
                            value={selectedOrder.status}
                            onChange={(e) => void handleUpdateOrder(selectedOrder, { status: e.target.value as OrderStatus })}
                            className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>{formatStatusLabel(s, locale)}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#585B60]">{t('Payment status', 'وضعیت پرداخت')}</span>
                          <select
                            disabled={busy}
                            value={selectedOrder.paymentStatus}
                            onChange={(e) => void handleUpdateOrder(selectedOrder, { paymentStatus: e.target.value as PaymentStatus })}
                            className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                          >
                            {PAYMENT_STATUSES.map((s) => (
                              <option key={s} value={s}>{formatStatusLabel(s, locale)}</option>
                            ))}
                          </select>
                        </label>
                        <div className="sm:col-span-2 flex gap-2">
                          <input
                            value={trackingDraft}
                            onChange={(e) => setTrackingDraft(e.target.value)}
                            placeholder={t('Carrier tracking code...', 'کد رهگیری مرسوله...')}
                            className="flex-1 px-3 py-2 border border-[#E2E3E0] font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateOrder(selectedOrder, { trackingCode: trackingDraft.trim().slice(0, 80) })}
                            className="px-4 py-2 bg-[#141517] text-white whitespace-nowrap"
                          >
                            {t('Save tracking', 'ذخیره کد')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-[#E2E3E0] pt-4">
                      <h3 className="font-medium">{t('Line Items', 'اقلام سفارش')}</h3>
                      {selectedOrder.items.map((item, i) => (
                        <div key={i} className="flex justify-between gap-3 py-2 border-b border-[#E2E3E0]">
                          <div>
                            <p className="font-medium">{locale === 'fa' ? item.titleFa : item.titleEn}</p>
                            <p className="text-[#787C82] font-mono-num">{item.sku} × {num(item.quantity)}</p>
                          </div>
                          <span className="font-mono-num">{money(item.lineTotalCents)}</span>
                        </div>
                      ))}
                      <div className="space-y-1 pt-2 font-mono-num">
                        <div className="flex justify-between text-[#585B60]"><span>{t('Subtotal', 'جمع جزء')}</span><span>{money(selectedOrder.subtotalCents)}</span></div>
                        <div className="flex justify-between text-[#585B60]"><span>{t('Discount', 'تخفیف')}</span><span>−{money(selectedOrder.discountCents)}</span></div>
                        {(selectedOrder.giftWrapCents ?? 0) > 0 && (
                          <div className="flex justify-between text-[#585B60]"><span>{t('Gift box', 'بسته‌بندی هدیه')}</span><span>{money(selectedOrder.giftWrapCents ?? 0)}</span></div>
                        )}
                        <div className="flex justify-between text-[#585B60]"><span>{t('Shipping', 'ارسال')}</span><span>{money(selectedOrder.shippingCents)}</span></div>
                        <div className="flex justify-between text-[#585B60]"><span>{t('Tax', 'مالیات')}</span><span>{money(selectedOrder.taxCents)}</span></div>
                        <div className="flex justify-between font-medium text-[#141517] pt-1 border-t border-[#E2E3E0]"><span>{t('Total', 'جمع کل')}</span><span>{money(selectedOrder.totalCents)}</span></div>
                      </div>
                    </div>

                    <div className="space-y-1 border-t border-[#E2E3E0] pt-4 text-[#585B60]">
                      <h3 className="font-medium text-[#141517]">{t('Shipping Address', 'نشانی ارسال')}</h3>
                      <p>{selectedOrder.shippingAddress.fullName}</p>
                      <p>{selectedOrder.shippingAddress.line1}{selectedOrder.shippingAddress.line2 ? `, ${selectedOrder.shippingAddress.line2}` : ''}</p>
                      <p>{selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.postalCode}, {selectedOrder.shippingAddress.country}</p>
                      <p className="font-mono-num">{selectedOrder.shippingAddress.phone}</p>
                      {selectedOrder.returnReason && (
                        <p className="pt-2 text-[#B42318]">{t('Customer reason:', 'علت درخواست:')} {selectedOrder.returnReason}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PRODUCTS / INVENTORY / WAREHOUSES */}
          {(tab === 'products' || tab === 'inventory' || tab === 'warehouses') && (
            <AdminCatalogOps
              tab={tab}
              actorUid={user.uid}
              canManageProducts={canManageProducts}
              canManageInventory={canManageInventory}
              isAdmin={isAdmin}
              products={allProducts}
              inventory={inventory}
              warehouses={warehouses}
              purchaseOrders={purchaseOrders}
              stockMovements={stockMovements}
              vendors={vendors}
              onAudit={addAuditLog}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {/* CUSTOMERS */}
          {tab === 'customers' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-medium">{t('Customers & Loyalty', 'مشتریان و امتیاز وفاداری')}</h1>
                <p className="text-xs text-[#585B60] mt-1">{t('Only administrators can adjust loyalty points and store credit.', 'تنها مدیران مجاز به تغییر امتیاز وفاداری و اعتبار فروشگاه هستند.')}</p>
              </div>
              <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                    <tr>
                      <th className="py-3 px-4 font-medium text-start">{t('Customer', 'مشتری')}</th>
                      <th className="py-3 px-4 font-medium text-start">UID</th>
                      <th className="py-3 px-4 font-medium text-end">{t('Loyalty Pts', 'امتیاز')}</th>
                      <th className="py-3 px-4 font-medium text-end">{t('Store Credit', 'اعتبار')}</th>
                      <th className="py-3 px-4 font-medium text-start">{t('Joined', 'عضویت')}</th>
                      <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E3E0]">
                    {customers.map((c) => (
                      <tr key={c.uid}>
                        <td className="py-3 px-4">
                          <p className="font-medium">{c.displayName}</p>
                          <p className="text-[11px] text-[#787C82]">{c.email}</p>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[11px] text-[#787C82]">{c.uid}</td>
                        <td className="py-3 px-4 text-end font-mono-num">{num(c.loyaltyPoints ?? 0)}</td>
                        <td className="py-3 px-4 text-end font-mono-num">{money(c.storeCreditCents ?? 0)}</td>
                        <td className="py-3 px-4 text-[#787C82]">{formatDate(c.createdAt)}</td>
                        <td className="py-3 px-4 text-end">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustTarget(c);
                                setCustPoints(String(c.loyaltyPoints ?? 0));
                                setCustCreditUsd(((c.storeCreditCents ?? 0) / 100).toFixed(2));
                              }}
                              className="underline underline-offset-2 text-[#141517]"
                            >
                              {t('Adjust', 'ویرایش')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {customers.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-[#787C82]">{t('No customer profiles yet.', 'مشتری ثبت‌نام‌شده‌ای وجود ندارد.')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {custTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
                  <div className="fixed inset-0 bg-[#141517]/40" onClick={() => setCustTarget(null)} />
                  <form onSubmit={(e) => void handleSaveCustomerBalance(e)} className="relative z-10 w-full max-w-sm bg-white border border-[#141517] p-6 space-y-4 text-xs">
                    <h2 className="text-sm font-medium">{custTarget.displayName}</h2>
                    <label className="block space-y-1">
                      <span className="text-[#585B60]">{t('Loyalty Points', 'امتیاز وفاداری')}</span>
                      <input type="number" min="0" value={custPoints} onChange={(e) => setCustPoints(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[#585B60]">{t('Store Credit (USD)', 'اعتبار فروشگاه (دلار)')}</span>
                      <input type="number" min="0" step="0.01" value={custCreditUsd} onChange={(e) => setCustCreditUsd(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setCustTarget(null)} className="px-4 py-2 border border-[#E2E3E0]">{t('Cancel', 'انصراف')}</button>
                      <button type="submit" disabled={busy} className="px-4 py-2 bg-[#141517] text-white">{t('Save', 'ذخیره')}</button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* VENDORS & APPLICATIONS */}
          {tab === 'vendors' && (
            <div className="space-y-8">
              <div>
                <h1 className="text-xl font-medium">{t('Vendors & Marketplace', 'فروشندگان و بازارگاه')}</h1>
                <p className="text-xs text-[#585B60] mt-1">{t('Review onboarding applications, inspect verified studios, and settle allocations.', 'بررسی درخواست‌های فروشندگی، استودیوهای تأییدشده و تسویه سفارش‌ها.')}</p>
              </div>

              <section className="space-y-3">
                <h2 className="text-sm font-medium">{t('Onboarding Applications', 'درخواست‌های عضویت')} · {num(applications.length)}</h2>
                <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0]">
                  {applications.map((app) => (
                    <div key={app.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-medium text-[#141517]">{app.studioName} · {app.country}</p>
                        <p className="text-[#585B60]">{app.applicantEmail}{app.categoryFocus ? ` · ${app.categoryFocus}` : ''}</p>
                        {app.notes && <p className="text-[#787C82]">{app.notes}</p>}
                        <p className="text-[11px] text-[#787C82]">{formatStatusLabel(app.status, locale)} · {formatDate(app.createdAt)}</p>
                      </div>
                      {isAdmin && app.status === 'pending' && (
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-[#585B60]">
                            <span>{t('Comm %', 'کمیسیون ٪')}</span>
                            <input
                              type="number"
                              min="0"
                              max="60"
                              value={commissionDrafts[app.id] ?? '12'}
                              onChange={(e) => setCommissionDrafts({ ...commissionDrafts, [app.id]: e.target.value })}
                              className="w-16 px-2 py-1 border border-[#E2E3E0] font-mono-num"
                            />
                          </label>
                          <button type="button" disabled={busy} onClick={() => void handleReviewApplication(app, 'approved')} className="px-3 py-1.5 bg-[#135D3B] text-white">{t('Approve', 'تأیید')}</button>
                          <button type="button" disabled={busy} onClick={() => void handleReviewApplication(app, 'rejected')} className="px-3 py-1.5 border border-[#B42318] text-[#B42318]">{t('Reject', 'رد')}</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {applications.length === 0 && <p className="p-6 text-xs text-center text-[#787C82]">{t('No applications submitted.', 'درخواستی ثبت نشده است.')}</p>}
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-sm font-medium">{t('Vendor Order Allocations & Settlements', 'تخصیص و تسویه سفارش فروشندگان')}</h2>
                <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                      <tr>
                        <th className="py-3 px-4 font-medium text-start">{t('Order', 'سفارش')}</th>
                        <th className="py-3 px-4 font-medium text-start">{t('Vendor', 'فروشنده')}</th>
                        <th className="py-3 px-4 font-medium text-end">{t('Gross', 'ناخالص')}</th>
                        <th className="py-3 px-4 font-medium text-end">{t('Commission', 'کمیسیون')}</th>
                        <th className="py-3 px-4 font-medium text-end">{t('Net Payout', 'خالص پرداختی')}</th>
                        <th className="py-3 px-4 font-medium text-start">{t('Status', 'وضعیت')}</th>
                        <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E3E0]">
                      {vendorOrders.map((vo) => (
                        <tr key={vo.id}>
                          <td className="py-3 px-4 font-mono-num">{vo.orderNumber}</td>
                          <td className="py-3 px-4">
                            {(() => {
                              const v = vendors.find((x) => x.id === vo.vendorId);
                              return v ? (locale === 'fa' ? v.nameFa : v.nameEn) : vo.vendorId;
                            })()}
                          </td>
                          <td className="py-3 px-4 text-end font-mono-num">{money(vo.grossCents)}</td>
                          <td className="py-3 px-4 text-end font-mono-num text-[#585B60]">{money(vo.commissionCents)}</td>
                          <td className="py-3 px-4 text-end font-mono-num font-medium">{money(vo.netPayoutCents)}</td>
                          <td className="py-3 px-4">{formatStatusLabel(vo.status, locale)}</td>
                          <td className="py-3 px-4 text-end">
                            {canManageOrders && vo.status !== 'settled' && vo.status !== 'cancelled' && (
                              <button type="button" disabled={busy} onClick={() => void handleSettleVendorOrder(vo)} className="underline underline-offset-2 text-[#135D3B]">
                                {t('Mark settled', 'ثبت تسویه')}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {vendorOrders.length === 0 && (
                        <tr><td colSpan={7} className="py-6 text-center text-[#787C82]">{t('No vendor allocations yet.', 'تخصیص فروشنده‌ای ثبت نشده است.')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* MARKETING / MODERATION / SUPPORT / CMS / STAFF / AUDIT / SYSTEM */}
          {(tab === 'marketing' ||
            tab === 'moderation' ||
            tab === 'support' ||
            tab === 'cms' ||
            tab === 'staff' ||
            tab === 'audit' ||
            tab === 'system') && (
            <AdminGrowthCms
              tab={tab}
              actorUid={user.uid}
              actorName={profile?.displayName || user.displayName || user.email || 'Staff'}
              canManageMarketing={canManageMarketing}
              canManageSupport={canManageSupport}
              canManageProducts={canManageProducts}
              isAdmin={isAdmin}
              isSuperAdmin={isSuperAdmin}
              coupons={coupons}
              campaigns={campaigns}
              newsletter={newsletter}
              reviews={reviews}
              questions={questions}
              tickets={tickets}
              cms={cms}
              admins={admins}
              auditLogs={auditLogs}
              firestoreInitialized={firestoreInitialized}
              catalogProductCount={catalogProductCount}
              catalogSkuCount={catalogSkuCount}
              onInitializeCatalog={initializeCatalogInFirestore}
              onAudit={addAuditLog}
              onRefresh={loadConsoleData}
              onRefreshStoreCatalog={refreshCatalog}
              onNotify={notify}
            />
          )}
        </div>
      </div>

      {/* Admin Command Palette (Cmd+K / Ctrl+K) */}
      <AnimatePresence>
        {cmdOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t('Quick command palette', 'جستجوی سریع پنل')}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-[#0A0B0D]/65 backdrop-blur-[2px]"
              onClick={() => setCmdOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              className="relative z-10 w-full max-w-xl bg-white border border-[#111214]/25 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E3E3DF]">
                <Search className="w-4 h-4 text-[#787C82] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder={t(
                    'Jump to tab, search order #, email, product, or SKU...',
                    'رفتن به بخش، جستجوی شماره سفارش، ایمیل، محصول یا SKU...',
                  )}
                  className="flex-1 text-sm bg-transparent focus:outline-none text-[#111214]"
                />
                <button
                  type="button"
                  onClick={() => setCmdOpen(false)}
                  className="text-[11px] font-mono-num text-[#787C82] hover:text-[#111214] border border-[#E3E3DF] px-1.5 py-0.5"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#EFEFED] text-xs">
                {cmdOrders.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#787C82]">
                      {t('Orders', 'سفارش‌ها')}
                    </p>
                    {cmdOrders.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setTab('orders');
                          setSelectedOrderId(o.id);
                          setTrackingDraft(o.trackingCode ?? '');
                          setCmdOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[#F5F5F2] text-start"
                      >
                        <span className="truncate">
                          <span className="font-mono-num font-medium text-[#111214]">{o.orderNumber}</span>
                          <span className="text-[#787C82] ms-2">{o.customerEmail}</span>
                        </span>
                        <span className="font-mono-num text-[#111214] shrink-0">{money(o.totalCents)}</span>
                      </button>
                    ))}
                  </div>
                )}

                {cmdProducts.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#787C82]">
                      {t('Products', 'محصولات')}
                    </p>
                    {cmdProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setTab('products');
                          setCmdOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[#F5F5F2] text-start"
                      >
                        <span className="truncate text-[#111214]">
                          {locale === 'fa' ? p.titleFa : p.titleEn}
                        </span>
                        <span className="font-mono-num text-[#787C82] shrink-0">
                          {money(p.basePriceCents)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="p-2">
                  <p className="px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#787C82]">
                    {t('Sections', 'بخش‌های پنل')}
                  </p>
                  {cmdTabs.length === 0 ? (
                    <p className="px-2.5 py-3 text-[#787C82]">{t('No matching sections.', 'بخشی یافت نشد.')}</p>
                  ) : (
                    cmdTabs.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setTab(item.id);
                            setCmdOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 hover:bg-[#F5F5F2] text-start"
                        >
                          <span className="inline-flex items-center gap-2.5 text-[#111214]">
                            <Icon className="w-3.5 h-3.5 text-[#55585E]" />
                            {item.label}
                          </span>
                          {tab === item.id && (
                            <span className="text-[10px] uppercase tracking-wider text-[#C8102E]">
                              {t('Active', 'فعال')}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {!normalizedCmd && (
                  <div className="p-2">
                    <p className="px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#787C82]">
                      {t('Quick Actions', 'عملیات سریع')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        void refreshAll();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-[#F5F5F2] text-start text-[#111214]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#55585E]" />
                      {t('Refresh live Firestore data', 'بروزرسانی داده‌های زنده')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        exportOrdersCsv();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-[#F5F5F2] text-start text-[#111214]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#55585E]" />
                      {t('Export orders to CSV', 'خروجی اکسل (CSV) سفارش‌ها')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        setLocale(locale === 'en' ? 'fa' : 'en');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 hover:bg-[#F5F5F2] text-start text-[#111214]"
                    >
                      <Command className="w-3.5 h-3.5 text-[#55585E]" />
                      {locale === 'en' ? 'تغییر زبان به فارسی' : 'Switch interface to English'}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
