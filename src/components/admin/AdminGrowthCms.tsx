import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Megaphone,
  Plus,
  Send,
  Shield,
  Shuffle,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, db, formatFriendlyFirestoreError } from '../../firebase/config';
import { useI18n } from '../../i18n';
import { STAFF_ROLE_LABELS } from '../../shared/catalog';
import { formatStatusLabel, formatTopicCategoryLabel, sanitizeId } from '../../shared/commerce';
import type {
  AdminMember,
  AuditLog,
  Campaign,
  CmsHomepageData,
  Coupon,
  FaqItem,
  IntegrationStatus,
  ProductQuestion,
  Review,
  StaffRole,
  SupportTicket,
  TicketMessage,
} from '../../types/commerce';

export type GrowthCmsTab =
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

interface AdminGrowthCmsProps {
  tab: GrowthCmsTab;
  actorUid: string;
  actorName: string;
  canManageMarketing: boolean;
  canManageSupport: boolean;
  canManageProducts: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  coupons: Coupon[];
  campaigns: Campaign[];
  newsletter: NewsletterEntry[];
  reviews: Review[];
  questions: ProductQuestion[];
  tickets: SupportTicket[];
  cms: CmsHomepageData;
  admins: AdminMember[];
  auditLogs: AuditLog[];
  firestoreInitialized: boolean;
  catalogProductCount?: number;
  catalogSkuCount?: number;
  onInitializeCatalog: () => Promise<void>;
  onAudit: (action: string, entityType: string, entityId: string, summary: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onRefreshStoreCatalog: () => Promise<void>;
  onNotify: (message: string, tone?: 'neutral' | 'ok' | 'danger') => void;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' || typeof val === 'number') return new Date(val).getTime() || 0;
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

const ALL_ROLES: StaffRole[] = [
  'super_admin',
  'store_admin',
  'product_manager',
  'inventory_manager',
  'marketing_manager',
  'support_agent',
  'finance_operator',
  'analyst',
];

export function AdminGrowthCms({
  tab,
  actorUid,
  actorName,
  canManageMarketing,
  canManageSupport,
  canManageProducts,
  isAdmin,
  isSuperAdmin,
  coupons,
  campaigns,
  newsletter,
  reviews,
  questions,
  tickets,
  cms,
  admins,
  auditLogs,
  firestoreInitialized,
  catalogProductCount = 14,
  catalogSkuCount = 56,
  onInitializeCatalog,
  onAudit,
  onRefresh,
  onRefreshStoreCatalog,
  onNotify,
}: AdminGrowthCmsProps) {
  const { t, locale, money, num, formatDate } = useI18n();
  const [busy, setBusy] = useState(false);

  // Marketing: Coupon form
  const [cpEditingCode, setCpEditingCode] = useState<string | null>(null);
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<Coupon['type']>('percent');
  const [cpValue, setCpValue] = useState('15');
  const [cpMinUsd, setCpMinUsd] = useState('0');
  const [cpMaxUses, setCpMaxUses] = useState('');
  const [cpVisibility, setCpVisibility] = useState<'private' | 'public'>('private');
  const [cpAllowedEmail, setCpAllowedEmail] = useState('');
  const [cpStartsAt, setCpStartsAt] = useState('');
  const [cpExpiresAt, setCpExpiresAt] = useState('');
  const [cpNote, setCpNote] = useState('');
  const [cpNoStack, setCpNoStack] = useState(true);
  const [cpActive, setCpActive] = useState(true);
  const [cpPublishBanner, setCpPublishBanner] = useState(false);
  const [cpBannerFa, setCpBannerFa] = useState('');
  const [cpBannerEn, setCpBannerEn] = useState('');
  const [confirmDeleteCoupon, setConfirmDeleteCoupon] = useState<string | null>(null);

  // Marketing: Campaign form
  const [campId, setCampId] = useState('');
  const [campTitleEn, setCampTitleEn] = useState('');
  const [campTitleFa, setCampTitleFa] = useState('');
  const [campSubEn, setCampSubEn] = useState('');
  const [campSubFa, setCampSubFa] = useState('');
  const [campCode, setCampCode] = useState('');
  const [campAudience, setCampAudience] = useState('All customers');

  // Moderation: Q&A inline answers
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  // Support desk
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyInternal, setReplyInternal] = useState(false);

  // CMS builder
  const [cmsDraft, setCmsDraft] = useState<CmsHomepageData>(cms);
  const [newFaqQEn, setNewFaqQEn] = useState('');
  const [newFaqQFa, setNewFaqQFa] = useState('');
  const [newFaqAEn, setNewFaqAEn] = useState('');
  const [newFaqAFa, setNewFaqAFa] = useState('');
  const [newFaqCat, setNewFaqCat] = useState('shipping');

  // Staff RBAC
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('support_agent');

  // Integrations
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [intError, setIntError] = useState<string | null>(null);

  useEffect(() => {
    setCmsDraft(cms);
  }, [cms]);

  useEffect(() => {
    if (tab !== 'system') return;
    let active = true;
    void (async () => {
      try {
        setIntError(null);
        const res = await fetch('/api/v1/integrations/status');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as IntegrationStatus;
        if (active) setIntegrations(data);
      } catch {
        if (active) setIntError(t('Unable to read live server integration status.', 'دریافت وضعیت یکپارچه‌سازی سرور ممکن نشد.'));
      }
    })();
    return () => {
      active = false;
    };
  }, [tab, t]);

  useEffect(() => {
    if (tab !== 'support' || !selectedTicketId) {
      setTicketMessages([]);
      return;
    }
    let active = true;
    void (async () => {
      setLoadingMsgs(true);
      try {
        const snap = await getDocs(query(collection(db, 'supportTickets', selectedTicketId, 'messages'), limit(100)));
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TicketMessage, 'id'>) }))
          .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
        if (active) setTicketMessages(list);
      } catch (err) {
        onNotify(formatFriendlyFirestoreError(err), 'danger');
      } finally {
        if (active) setLoadingMsgs(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [tab, selectedTicketId, onNotify]);

  // -------------------- Marketing Handlers --------------------
  const resetCouponForm = () => {
    setCpEditingCode(null);
    setCpCode('');
    setCpType('percent');
    setCpValue('15');
    setCpMinUsd('0');
    setCpMaxUses('');
    setCpVisibility('private');
    setCpAllowedEmail('');
    setCpStartsAt('');
    setCpExpiresAt('');
    setCpNote('');
    setCpNoStack(true);
    setCpActive(true);
    setCpPublishBanner(false);
    setCpBannerFa('');
    setCpBannerEn('');
  };

  const generateRandomCouponCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    let suffix = '';
    for (let i = 0; i < bytes.length; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    setCpEditingCode(null);
    setCpCode(`ARS-${suffix}`);
  };

  const buildDefaultBannerCopy = (params: {
    code: string;
    type: Coupon['type'];
    value: number;
    minSubtotalCents: number;
    expiresAt?: string;
  }) => {
    const minNoteEn = params.minSubtotalCents > 0 ? ` on orders $${(params.minSubtotalCents / 100).toFixed(0)}+` : '';
    const minNoteFa =
      params.minSubtotalCents > 0
        ? ` برای سفارش‌های بالای ${num(Math.round(params.minSubtotalCents / 100))} دلار`
        : '';
    const benefitEn =
      params.type === 'percent'
        ? `${params.value}% off`
        : params.type === 'fixed'
        ? `$${(params.value / 100).toFixed(params.value % 100 === 0 ? 0 : 2)} off`
        : 'free standard shipping';
    const benefitFa =
      params.type === 'percent'
        ? `${num(params.value)}٪ تخفیف`
        : params.type === 'fixed'
        ? `${num(Math.round(params.value / 100))} دلار تخفیف`
        : 'ارسال استاندارد رایگان';
    return {
      en: `Special offer: Use ${params.code} for ${benefitEn}${minNoteEn}.`,
      fa: `پیشنهاد ویژه: با کد ${params.code}، ${benefitFa}${minNoteFa} بگیرید.`,
    };
  };

  const getCouponLiveStatus = (c: Coupon): { label: string; className: string } => {
    if (!c.active) return { label: t('Paused', 'متوقف'), className: 'text-[#787C82]' };
    const now = Date.now();
    if (c.startsAt) {
      const sMs = /^\d{4}-\d{2}-\d{2}$/.test(c.startsAt.trim())
        ? new Date(`${c.startsAt.trim()}T00:00:00.000Z`).getTime()
        : new Date(c.startsAt).getTime();
      if (!Number.isNaN(sMs) && sMs > now) {
        return { label: t('Scheduled', 'زمان‌بندی‌شده'), className: 'text-[#9A6700]' };
      }
    }
    if (c.expiresAt) {
      const eMs = /^\d{4}-\d{2}-\d{2}$/.test(c.expiresAt.trim())
        ? new Date(`${c.expiresAt.trim()}T23:59:59.999Z`).getTime()
        : new Date(c.expiresAt).getTime();
      if (!Number.isNaN(eMs) && eMs < now) {
        return { label: t('Expired', 'منقضی‌شده'), className: 'text-[#B42318]' };
      }
    }
    if (c.maxUses && c.maxUses > 0 && (c.usedCount ?? 0) >= c.maxUses) {
      return { label: t('Exhausted', 'تکمیل ظرفیت'), className: 'text-[#B42318]' };
    }
    return { label: t('Active', 'فعال'), className: 'text-[#135D3B]' };
  };

  const handleEditCoupon = (c: Coupon) => {
    setCpEditingCode(c.code);
    setCpCode(c.code);
    setCpType(c.type);
    setCpValue(c.type === 'fixed' ? String(c.value / 100) : String(c.value));
    setCpMinUsd(String(c.minSubtotalCents / 100));
    setCpMaxUses(c.maxUses ? String(c.maxUses) : '');
    setCpVisibility(c.visibility ?? 'private');
    setCpAllowedEmail(c.allowedEmail ?? '');
    setCpStartsAt(c.startsAt ? c.startsAt.slice(0, 10) : '');
    setCpExpiresAt(c.expiresAt ? c.expiresAt.slice(0, 10) : '');
    setCpNote(c.note ?? '');
    setCpNoStack(Boolean(c.noStacking));
    setCpActive(Boolean(c.active));
    setCpPublishBanner(cms.announcementCode === c.code && cms.announcementEnabled);
    setCpBannerFa(cms.announcementCode === c.code ? cms.announcementFa : '');
    setCpBannerEn(cms.announcementCode === c.code ? cms.announcementEn : '');
  };

  const handleCopyCouponCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onNotify(t(`Copied ${code}.`, `کد ${code} کپی شد.`), 'ok');
    } catch {
      onNotify(t(`Code: ${code}`, `کد تخفیف: ${code}`), 'neutral');
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMarketing) return;
    const code = (cpEditingCode ?? cpCode).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3 || code.length > 40) {
      onNotify(t('Coupon code must be 3–40 uppercase characters.', 'کد تخفیف باید ۳ تا ۴۰ کاراکتر انگلیسی باشد.'), 'danger');
      return;
    }
    const rawVal = Number(cpValue);
    if (cpType !== 'free_shipping' && (!Number.isFinite(rawVal) || rawVal <= 0)) {
      onNotify(t('Enter a discount value greater than zero.', 'مقدار تخفیف باید بیشتر از صفر باشد.'), 'danger');
      return;
    }
    const allowedEmail = cpAllowedEmail.trim().toLowerCase();
    if (allowedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(allowedEmail)) {
      onNotify(t('Enter a valid customer email address or leave blank.', 'یک ایمیل معتبر وارد کنید یا فیلد را خالی بگذارید.'), 'danger');
      return;
    }
    const startsAt = cpStartsAt.trim();
    const expiresAt = cpExpiresAt.trim();
    if (startsAt && expiresAt && startsAt > expiresAt) {
      onNotify(t('Expiry date must be on or after the start date.', 'تاریخ انقضا باید هم‌زمان یا بعد از تاریخ شروع باشد.'), 'danger');
      return;
    }
    const value =
      cpType === 'free_shipping'
        ? 0
        : cpType === 'fixed'
        ? Math.max(0, Math.round(rawVal * 100))
        : Math.max(1, Math.min(80, Math.round(rawVal)));
    const minSubtotalCents = Math.max(0, Math.round(Number(cpMinUsd || 0) * 100));
    const maxUses = cpMaxUses.trim() ? Math.max(0, Math.trunc(Number(cpMaxUses))) : undefined;
    const note = cpNote.trim().slice(0, 240);

    const shouldPublishBanner = cpVisibility === 'public' && cpPublishBanner && cpActive;
    const defaults = buildDefaultBannerCopy({ code, type: cpType, value, minSubtotalCents, expiresAt: expiresAt || undefined });

    setBusy(true);
    try {
      const existing = coupons.find((c) => c.code === code);
      const couponPayload = stripUndefined({
        code,
        type: cpType,
        value,
        minSubtotalCents,
        maxUses,
        usedCount: existing?.usedCount ?? 0,
        noStacking: cpNoStack,
        active: cpActive,
        visibility: cpVisibility,
        allowedEmail: allowedEmail || undefined,
        startsAt: startsAt || undefined,
        expiresAt: expiresAt || undefined,
        note: note || undefined,
        updatedAt: serverTimestamp(),
      });

      const wasOnBanner = cms.announcementCode === code;
      const shouldClearBanner = wasOnBanner && !shouldPublishBanner;

      if (shouldPublishBanner) {
        const nextCms: CmsHomepageData = {
          ...cms,
          announcementEnabled: true,
          announcementCode: code,
          announcementEn: (cpBannerEn.trim() || defaults.en).slice(0, 200),
          announcementFa: (cpBannerFa.trim() || defaults.fa).slice(0, 200),
        };
        const batch = writeBatch(db);
        batch.set(doc(db, 'coupons', code), couponPayload);
        batch.set(doc(db, 'cmsConfig', 'homepage'), {
          data: stripUndefined(nextCms as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setCmsDraft(nextCms);
        await onRefreshStoreCatalog();
        await onAudit(
          'coupon.save',
          'coupon',
          code,
          `Saved public coupon ${code} (${cpType}: ${value}) and published to top announcement bar`,
        );
      } else if (shouldClearBanner) {
        const nextCms: CmsHomepageData = {
          ...cms,
          announcementEnabled: false,
          announcementCode: '',
        };
        const batch = writeBatch(db);
        batch.set(doc(db, 'coupons', code), couponPayload);
        batch.set(doc(db, 'cmsConfig', 'homepage'), {
          data: stripUndefined(nextCms as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setCmsDraft(nextCms);
        await onRefreshStoreCatalog();
        await onAudit(
          'coupon.save',
          'coupon',
          code,
          `Saved ${cpVisibility} coupon ${code} and removed it from top announcement bar`,
        );
      } else {
        await setDoc(doc(db, 'coupons', code), couponPayload);
        await onAudit(
          'coupon.save',
          'coupon',
          code,
          `Saved ${cpVisibility} coupon ${code} (${cpType}: ${value}, noStacking=${cpNoStack})`,
        );
      }

      resetCouponForm();
      await onRefresh();
      onNotify(
        shouldPublishBanner
          ? t('Coupon saved and published to the top banner.', 'کد تخفیف ذخیره شد و در نوار بالای سایت نمایش داده می‌شود.')
          : t('Coupon saved.', 'کد تخفیف ذخیره شد.'),
        'ok',
      );
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishCouponToBanner = async (c: Coupon) => {
    if (!canManageMarketing) return;
    if (c.allowedEmail) {
      onNotify(t('Remove the email restriction before publishing a coupon publicly.', 'قبل از نمایش عمومی، محدودیت ایمیل خصوصی را بردارید.'), 'danger');
      return;
    }
    const defaults = buildDefaultBannerCopy({
      code: c.code,
      type: c.type,
      value: c.value,
      minSubtotalCents: c.minSubtotalCents,
      expiresAt: c.expiresAt,
    });
    const nextCms: CmsHomepageData = {
      ...cms,
      announcementEnabled: true,
      announcementCode: c.code,
      announcementEn: defaults.en,
      announcementFa: defaults.fa,
    };
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'coupons', c.code), {
        visibility: 'public',
        active: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'cmsConfig', 'homepage'), {
        data: stripUndefined(nextCms as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setCmsDraft(nextCms);
      await onRefreshStoreCatalog();
      await onRefresh();
      await onAudit('coupon.publish_banner', 'coupon', c.code, `Published coupon ${c.code} to storefront announcement bar`);
      onNotify(t(`${c.code} is now live in the top banner.`, `کد ${c.code} در نوار بالای سایت منتشر شد.`), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    if (!canManageMarketing) return;
    const nextActive = !c.active;
    const shouldClearBanner = !nextActive && cms.announcementCode === c.code;
    setBusy(true);
    try {
      if (shouldClearBanner) {
        const nextCms: CmsHomepageData = {
          ...cms,
          announcementEnabled: false,
          announcementCode: '',
        };
        const batch = writeBatch(db);
        batch.update(doc(db, 'coupons', c.code), {
          active: false,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'cmsConfig', 'homepage'), {
          data: stripUndefined(nextCms as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setCmsDraft(nextCms);
        await onRefreshStoreCatalog();
        await onAudit('coupon.toggle', 'coupon', c.code, `Paused coupon ${c.code} and removed it from top banner`);
      } else {
        await updateDoc(doc(db, 'coupons', c.code), {
          active: nextActive,
          updatedAt: serverTimestamp(),
        });
        await onAudit('coupon.toggle', 'coupon', c.code, `Set coupon ${c.code} active=${nextActive}`);
      }
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    if (!canManageMarketing) return;
    setBusy(true);
    try {
      if (cms.announcementCode === code) {
        const nextCms: CmsHomepageData = {
          ...cms,
          announcementEnabled: false,
          announcementCode: '',
        };
        const batch = writeBatch(db);
        batch.delete(doc(db, 'coupons', code));
        batch.set(doc(db, 'cmsConfig', 'homepage'), {
          data: stripUndefined(nextCms as unknown as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setCmsDraft(nextCms);
        await onRefreshStoreCatalog();
      } else {
        await deleteDoc(doc(db, 'coupons', code));
      }
      if (cpEditingCode === code) resetCouponForm();
      setConfirmDeleteCoupon(null);
      await onAudit('coupon.delete', 'coupon', code, `Deleted coupon ${code}`);
      await onRefresh();
      onNotify(t(`Deleted coupon ${code}.`, `کد تخفیف ${code} حذف شد.`), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMarketing) return;
    const slug = sanitizeId((campId || campTitleEn).toLowerCase().trim());
    const id = slug.length >= 2 ? slug : `camp-${Date.now().toString(36)}`;
    if (campTitleEn.trim().length < 2 || campTitleFa.trim().length < 1) {
      onNotify(t('Provide campaign titles in English and Persian.', 'عنوان انگلیسی و فارسی کمپین الزامی است.'), 'danger');
      return;
    }
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'campaigns', id),
        stripUndefined({
          id,
          titleEn: campTitleEn.trim().slice(0, 140),
          titleFa: campTitleFa.trim().slice(0, 140),
          subtitleEn: campSubEn.trim().slice(0, 300) || undefined,
          subtitleFa: campSubFa.trim().slice(0, 300) || undefined,
          audience: campAudience.trim().slice(0, 60) || undefined,
          discountCode: campCode.trim().toUpperCase().slice(0, 40) || undefined,
          active: true,
          updatedAt: serverTimestamp(),
        }),
      );
      await onAudit('campaign.save', 'campaign', id, `Saved campaign "${campTitleEn.trim()}"`);
      setCampId('');
      setCampTitleEn('');
      setCampTitleFa('');
      setCampSubEn('');
      setCampSubFa('');
      setCampCode('');
      await Promise.all([onRefresh(), onRefreshStoreCatalog()]);
      onNotify(t('Campaign saved.', 'کمپین ذخیره شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCampaign = async (camp: Campaign) => {
    if (!canManageMarketing) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'campaigns', camp.id), {
        active: !camp.active,
        updatedAt: serverTimestamp(),
      });
      await onAudit('campaign.toggle', 'campaign', camp.id, `Set campaign ${camp.id} active=${!camp.active}`);
      await Promise.all([onRefresh(), onRefreshStoreCatalog()]);
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Moderation Handlers --------------------
  const handleToggleReview = async (rev: Review) => {
    if (!canManageSupport) return;
    const next = rev.status === 'published' ? 'hidden' : 'published';
    setBusy(true);
    try {
      await updateDoc(doc(db, 'reviews', rev.id), { status: next });
      await onAudit('review.moderate', 'review', rev.id, `Set review status to ${next}`);
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleAnswerQuestion = async (q: ProductQuestion) => {
    if (!canManageSupport && !canManageProducts) return;
    const answer = (answerDrafts[q.id] ?? '').trim();
    if (answer.length < 2) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'questions', q.id), {
        answer: answer.slice(0, 1600),
        answeredBy: actorName.slice(0, 80) || 'Arsenal Team',
        updatedAt: serverTimestamp(),
      });
      await onAudit('question.answer', 'question', q.id, `Answered customer question on ${q.productId}`);
      await onRefresh();
      onNotify(t('Answer published.', 'پاسخ منتشر شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Support Handlers --------------------
  const selectedTicket = tickets.find((tk) => tk.id === selectedTicketId) ?? null;

  const handleUpdateTicket = async (
    ticketId: string,
    patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'assignedTo'>>,
  ) => {
    if (!canManageSupport) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'supportTickets', ticketId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      await onAudit('ticket.update', 'supportTicket', ticketId, `Updated ticket: ${JSON.stringify(patch)}`);
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !canManageSupport || !replyBody.trim()) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const msgRef = doc(collection(db, 'supportTickets', selectedTicket.id, 'messages'));
      batch.set(msgRef, {
        senderUid: actorUid,
        senderName: actorName.slice(0, 120) || 'Support',
        senderRole: 'staff',
        body: replyBody.trim().slice(0, 3000),
        isInternal: replyInternal,
        createdAt: serverTimestamp(),
      });
      if (!replyInternal && selectedTicket.status === 'open') {
        batch.update(doc(db, 'supportTickets', selectedTicket.id), {
          status: 'waiting_customer',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await onAudit(
        replyInternal ? 'ticket.note' : 'ticket.reply',
        'supportTicket',
        selectedTicket.id,
        replyInternal ? 'Added internal staff note' : 'Sent reply to customer',
      );
      setReplyBody('');
      setReplyInternal(false);
      const snap = await getDocs(query(collection(db, 'supportTickets', selectedTicket.id, 'messages'), limit(100)));
      setTicketMessages(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TicketMessage, 'id'>) }))
          .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt)),
      );
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- CMS Handlers --------------------
  const moveSection = (idx: number, dir: -1 | 1) => {
    const next = [...cmsDraft.sections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setCmsDraft({ ...cmsDraft, sections: next });
  };

  const handleAddFaq = () => {
    const qEn = newFaqQEn.trim();
    const qFa = newFaqQFa.trim();
    const aEn = newFaqAEn.trim();
    const aFa = newFaqAFa.trim();
    if ((!qEn && !qFa) || (!aEn && !aFa)) {
      onNotify(
        t('Enter a question and answer in at least one language.', 'پرسش و پاسخ را حداقل به یک زبان وارد کنید.'),
        'danger',
      );
      return;
    }
    const item: FaqItem = {
      id: `faq-${Date.now()}`,
      category: newFaqCat,
      questionEn: qEn || qFa,
      questionFa: qFa || qEn,
      answerEn: aEn || aFa,
      answerFa: aFa || aEn,
    };
    setCmsDraft({ ...cmsDraft, faqs: [...cmsDraft.faqs, item] });
    setNewFaqQEn('');
    setNewFaqQFa('');
    setNewFaqAEn('');
    setNewFaqAFa('');
  };

  const handleSaveCms = async () => {
    if (!canManageMarketing) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'cmsConfig', 'homepage'), {
        data: stripUndefined(cmsDraft as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
      await onAudit('cms.update', 'cmsConfig', 'homepage', 'Updated homepage sections, announcement, hero, and FAQs');
      await onRefreshStoreCatalog();
      onNotify(t('Homepage & CMS published.', 'تغییرات صفحه اصلی و محتوا منتشر شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Staff Handlers --------------------
  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const uid = staffUid.trim();
    const email = staffEmail.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      onNotify(t('Enter a valid Firebase UID and email address.', 'شناسه UID و ایمیل معتبر وارد کنید.'), 'danger');
      return;
    }
    setBusy(true);
    try {
      const existingMember = admins.find((a) => a.uid === uid);
      if (existingMember) {
        await updateDoc(
          doc(db, 'admins', uid),
          stripUndefined({
            role: staffRole,
            displayName: staffName.trim().slice(0, 120) || undefined,
            updatedAt: serverTimestamp(),
          }),
        );
      } else {
        await setDoc(
          doc(db, 'admins', uid),
          stripUndefined({
            uid,
            email,
            displayName: staffName.trim().slice(0, 120) || undefined,
            role: staffRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }
      await onAudit('staff.assign', 'admin', uid, `Assigned ${email} role ${staffRole}`);
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      await onRefresh();
      onNotify(t('Staff role saved.', 'نقش کارمند ثبت شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStaffRole = async (member: AdminMember, role: StaffRole) => {
    if (!isSuperAdmin) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'admins', member.uid), {
        role,
        updatedAt: serverTimestamp(),
      });
      await onAudit('staff.role_change', 'admin', member.uid, `Changed ${member.email} to ${role}`);
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveStaff = async (member: AdminMember) => {
    if (!isSuperAdmin || member.uid === actorUid) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'admins', member.uid));
      await onAudit('staff.remove', 'admin', member.uid, `Removed staff access for ${member.email}`);
      await onRefresh();
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // ==================== MARKETING ====================
  if (tab === 'marketing') {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-xl font-medium">{t('Marketing & Promotions', 'بازاریابی و تخفیف‌ها')}</h1>
          <p className="text-xs text-[#585B60] mt-1">
            {t('Coupons (with anti-stacking), promotional campaigns, and newsletter signups.', 'کدهای تخفیف با کنترل عدم تجمیع، کمپین‌ها و فهرست خبرنامه.')}
          </p>
        </div>

        {/* Coupons */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium">{t('Coupon Codes', 'کدهای تخفیف')}</h2>
              <p className="text-[11px] text-[#787C82] mt-0.5">
                {t(
                  'Create private personal codes (optional email lock & usage cap) or public occasion codes published to the top banner.',
                  'کدهای خصوصی برای ارسال شخصی (با قفل ایمیل و سقف مصرف اختیاری) یا کدهای عمومی مناسبتی برای نمایش در نوار بالای سایت بسازید.',
                )}
              </p>
            </div>
            {cms.announcementEnabled && cms.announcementCode && (
              <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 bg-[#141517] text-white font-mono-num">
                <Megaphone className="w-3 h-3" />
                {t('Live banner:', 'روی نوار بالا:')} {cms.announcementCode}
              </span>
            )}
          </div>
          {canManageMarketing && (
            <form onSubmit={(e) => void handleSaveCoupon(e)} className="bg-white border border-[#E2E3E0] p-4 space-y-4 text-xs">
              {cpEditingCode && (
                <div className="flex items-center justify-between bg-[#F7F7F5] border border-[#E2E3E0] px-3 py-2">
                  <span>
                    {t('Editing coupon', 'در حال ویرایش کد')}: <strong className="font-mono-num">{cpEditingCode}</strong>
                  </span>
                  <button type="button" onClick={resetCouponForm} className="underline underline-offset-2 text-[#585B60] hover:text-[#141517]">
                    {t('Cancel edit', 'لغو ویرایش')}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#585B60]">{t('Code', 'کد')}</span>
                  <div className="flex gap-1.5">
                    <input
                      required
                      disabled={Boolean(cpEditingCode)}
                      value={cpCode}
                      onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                      placeholder="YALDA20"
                      className="w-full px-3 py-2 border border-[#E2E3E0] uppercase font-mono-num disabled:bg-[#F7F7F5]"
                    />
                    {!cpEditingCode && (
                      <button
                        type="button"
                        onClick={generateRandomCouponCode}
                        title={t('Generate random code', 'تولید کد تصادفی')}
                        className="px-2.5 py-2 border border-[#E2E3E0] hover:border-[#141517] text-[#141517] inline-flex items-center gap-1 shrink-0"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">{t('Random', 'تصادفی')}</span>
                      </button>
                    )}
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Type', 'نوع')}</span>
                  <select value={cpType} onChange={(e) => setCpType(e.target.value as Coupon['type'])} className="w-full px-3 py-2 border border-[#E2E3E0] bg-white">
                    <option value="percent">{t('Percent (%)', 'درصدی (٪)')}</option>
                    <option value="fixed">{t('Fixed (USD)', 'مبلغ ثابت ($)')}</option>
                    <option value="free_shipping">{t('Free shipping', 'ارسال رایگان')}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{cpType === 'fixed' ? t('Amount ($)', 'مبلغ ($)') : t('Value (1–80)', 'مقدار (۱ تا ۸۰)')}</span>
                  <input
                    type="number"
                    min="0"
                    max={cpType === 'percent' ? '80' : undefined}
                    step={cpType === 'fixed' ? '0.01' : '1'}
                    disabled={cpType === 'free_shipping'}
                    value={cpValue}
                    onChange={(e) => setCpValue(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num disabled:bg-[#F7F7F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Min Order ($)', 'حداقل سفارش ($)')}</span>
                  <input type="number" min="0" value={cpMinUsd} onChange={(e) => setCpMinUsd(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Max uses', 'سقف استفاده')}</span>
                  <input type="number" min="0" value={cpMaxUses} onChange={(e) => setCpMaxUses(e.target.value)} placeholder="∞" className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Audience', 'نوع انتشار')}</span>
                  <select
                    value={cpVisibility}
                    onChange={(e) => {
                      const next = e.target.value as 'private' | 'public';
                      setCpVisibility(next);
                      if (next === 'private') setCpPublishBanner(false);
                      if (next === 'public') setCpAllowedEmail('');
                    }}
                    className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                  >
                    <option value="private">{t('Private (personal)', 'خصوصی (شخصی)')}</option>
                    <option value="public">{t('Public (occasion)', 'عمومی (مناسبتی)')}</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#585B60]">{t('Lock to email (optional)', 'محدود به ایمیل خاص (اختیاری)')}</span>
                  <input
                    type="email"
                    value={cpAllowedEmail}
                    disabled={cpVisibility === 'public'}
                    onChange={(e) => setCpAllowedEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full px-3 py-2 border border-[#E2E3E0] disabled:bg-[#F7F7F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Start date', 'تاریخ شروع')}</span>
                  <input type="date" value={cpStartsAt} onChange={(e) => setCpStartsAt(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Expiry date', 'تاریخ انقضا')}</span>
                  <input type="date" value={cpExpiresAt} onChange={(e) => setCpExpiresAt(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Internal note', 'یادداشت داخلی')}</span>
                  <input value={cpNote} onChange={(e) => setCpNote(e.target.value)} placeholder={t('VIP / Yalda', 'مثلاً هدیه رضا')} className="w-full px-3 py-2 border border-[#E2E3E0]" />
                </label>
              </div>

              {cpVisibility === 'public' && (
                <div className="bg-[#F7F7F5] border border-[#E2E3E0] p-3 space-y-2">
                  <label className="inline-flex items-center gap-2 font-medium text-[#141517]">
                    <input
                      type="checkbox"
                      checked={cpPublishBanner}
                      onChange={(e) => setCpPublishBanner(e.target.checked)}
                    />
                    <Megaphone className="w-3.5 h-3.5 text-[#C8102E]" />
                    {t('Publish immediately in top announcement bar', 'نمایش همزمان در نوار بالای سایت برای همه بازدیدکنندگان')}
                  </label>
                  {cpPublishBanner && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        dir="rtl"
                        value={cpBannerFa}
                        onChange={(e) => setCpBannerFa(e.target.value)}
                        placeholder={t('Custom Persian banner text (optional — auto-filled if blank)', 'متن فارسی نوار بالا (اختیاری — در صورت خالی بودن خودکار ساخته می‌شود)')}
                        className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                      />
                      <input
                        value={cpBannerEn}
                        onChange={(e) => setCpBannerEn(e.target.value)}
                        placeholder={t('Custom English banner text (optional)', 'متن انگلیسی نوار بالا (اختیاری)')}
                        className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-5 text-[#585B60]">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={cpNoStack} onChange={(e) => setCpNoStack(e.target.checked)} />
                    {t('Prevent stacking with automatic 5% volume discount', 'جلوگیری از تجمیع با تخفیف خودکار ۵٪')}
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={cpActive} onChange={(e) => setCpActive(e.target.checked)} />
                    {t('Active', 'فعال')}
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  {cpEditingCode && (
                    <button type="button" onClick={resetCouponForm} className="px-4 py-2 border border-[#E2E3E0] text-[#585B60] hover:text-[#141517]">
                      {t('Reset', 'بازنشانی')}
                    </button>
                  )}
                  <button type="submit" disabled={busy} className="px-5 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50 whitespace-nowrap">
                    {cpEditingCode ? t('Update coupon', 'بروزرسانی کد') : t('Save coupon', 'ذخیره کد')}
                  </button>
                </div>
              </div>
            </form>
          )}
          <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                <tr>
                  <th className="py-3 px-4 font-medium text-start">{t('Code', 'کد')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Benefit', 'مقدار')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Audience', 'انتشار و یادداشت')}</th>
                  <th className="py-3 px-4 font-medium text-end">{t('Usage', 'مصرف')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Schedule', 'بازه زمانی')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('State', 'وضعیت')}</th>
                  <th className="py-3 px-4 font-medium text-end">{t('Actions', 'عملیات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E3E0]">
                {coupons.map((c) => {
                  const status = getCouponLiveStatus(c);
                  const isOnBanner = cms.announcementEnabled && cms.announcementCode === c.code;
                  return (
                    <tr key={c.code} className={isOnBanner ? 'bg-[#FAF8F8]' : undefined}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num font-medium">{c.code}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCouponCode(c.code)}
                            title={t('Copy code', 'کپی کد')}
                            className="text-[#787C82] hover:text-[#141517]"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                        {c.minSubtotalCents > 0 && (
                          <div className="text-[10px] text-[#787C82] font-mono-num mt-0.5">
                            {t('Min:', 'حداقل:')} {money(c.minSubtotalCents)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        <div>{c.type === 'percent' ? `${num(c.value)}%` : c.type === 'fixed' ? money(c.value) : t('Free shipping', 'ارسال رایگان')}</div>
                        <div className="text-[10px] text-[#787C82]">
                          {c.noStacking ? t('No stacking', 'غیرقابل تجمیع') : t('Stackable', 'قابل تجمیع')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={c.visibility === 'public' ? 'text-[#141517] font-medium' : 'text-[#585B60]'}>
                            {c.visibility === 'public' ? t('Public', 'عمومی') : t('Private', 'خصوصی')}
                          </span>
                          {isOnBanner && (
                            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 bg-[#C8102E] text-white">
                              <Megaphone className="w-2.5 h-2.5" />
                              {t('Top bar', 'نوار بالا')}
                            </span>
                          )}
                        </div>
                        {c.allowedEmail && (
                          <div className="text-[10px] text-[#585B60] mt-0.5 inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            {c.allowedEmail}
                          </div>
                        )}
                        {c.note && <div className="text-[10px] text-[#787C82] mt-0.5 truncate max-w-[180px]" title={c.note}>{c.note}</div>}
                      </td>
                      <td className="py-3 px-4 text-end font-mono-num whitespace-nowrap">
                        {num(c.usedCount ?? 0)} / {c.maxUses && c.maxUses > 0 ? num(c.maxUses) : '∞'}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#585B60] font-mono-num whitespace-nowrap">
                        {c.startsAt || c.expiresAt ? (
                          <>
                            <div>{c.startsAt ? c.startsAt.slice(0, 10) : '—'}</div>
                            <div className="text-[#787C82]">→ {c.expiresAt ? c.expiresAt.slice(0, 10) : '∞'}</div>
                          </>
                        ) : (
                          t('Always', 'بدون محدودیت')
                        )}
                      </td>
                      <td className={`py-3 px-4 whitespace-nowrap ${status.className}`}>{status.label}</td>
                      <td className="py-3 px-4 text-end whitespace-nowrap">
                        {canManageMarketing && (
                          <div className="inline-flex items-center gap-2.5">
                            {!c.allowedEmail && !isOnBanner && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePublishCouponToBanner(c)}
                                title={t('Show in top banner', 'نمایش در نوار بالای سایت')}
                                className="text-[#585B60] hover:text-[#C8102E]"
                              >
                                <Megaphone className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleEditCoupon(c)}
                              title={t('Edit', 'ویرایش')}
                              className="text-[#585B60] hover:text-[#141517]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" disabled={busy} onClick={() => void handleToggleCoupon(c)} className="underline underline-offset-2 text-[#141517]">
                              {c.active ? t('Pause', 'توقف') : t('Activate', 'فعال')}
                            </button>
                            {confirmDeleteCoupon === c.code ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteCoupon(c.code)}
                                  className="text-[#B42318] font-medium underline underline-offset-2"
                                >
                                  {t('Confirm', 'تایید')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCoupon(null)}
                                  className="text-[#787C82]"
                                >
                                  {t('No', 'لغو')}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteCoupon(c.code)}
                                title={t('Delete', 'حذف')}
                                className="text-[#787C82] hover:text-[#B42318]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {coupons.length === 0 && (
                  <tr><td colSpan={7} className="py-6 text-center text-[#787C82]">{t('No coupons in Firestore yet.', 'کد تخفیفی در پایگاه داده نیست.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Campaigns */}
        <section className="space-y-4">
          <h2 className="text-sm font-medium">{t('Campaigns', 'کمپین‌ها')}</h2>
          {canManageMarketing && (
            <form onSubmit={(e) => void handleSaveCampaign(e)} className="bg-white border border-[#E2E3E0] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input required placeholder={t('Title (EN)', 'عنوان انگلیسی')} value={campTitleEn} onChange={(e) => setCampTitleEn(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input required dir="rtl" placeholder={t('Title (FA)', 'عنوان فارسی')} value={campTitleFa} onChange={(e) => setCampTitleFa(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input placeholder={t('Subtitle (EN)', 'زیرعنوان انگلیسی')} value={campSubEn} onChange={(e) => setCampSubEn(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input dir="rtl" placeholder={t('Subtitle (FA)', 'زیرعنوان فارسی')} value={campSubFa} onChange={(e) => setCampSubFa(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input placeholder={t('Promo code (optional)', 'کد تخفیف مرتبط')} value={campCode} onChange={(e) => setCampCode(e.target.value.toUpperCase())} className="px-3 py-2 border border-[#E2E3E0] font-mono-num" />
              <div className="flex gap-2">
                <input placeholder={t('Audience', 'مخاطب')} value={campAudience} onChange={(e) => setCampAudience(e.target.value)} className="flex-1 px-3 py-2 border border-[#E2E3E0]" />
                <button type="submit" disabled={busy} className="px-4 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] whitespace-nowrap">{t('Save campaign', 'ثبت کمپین')}</button>
              </div>
            </form>
          )}
          <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0]">
            {campaigns.map((camp) => (
              <div key={camp.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-medium text-[#141517]">{locale === 'fa' ? camp.titleFa : camp.titleEn}</p>
                  <p className="text-[#585B60]">{locale === 'fa' ? camp.subtitleFa : camp.subtitleEn}</p>
                  <p className="text-[11px] text-[#787C82] mt-1">{camp.audience}{camp.discountCode ? ` · ${camp.discountCode}` : ''}</p>
                </div>
                {canManageMarketing && (
                  <button type="button" disabled={busy} onClick={() => void handleToggleCampaign(camp)} className="px-3 py-1.5 border border-[#E2E3E0] whitespace-nowrap">
                    {camp.active ? t('Active · Pause', 'فعال · توقف') : t('Inactive · Enable', 'غیرفعال · فعال‌سازی')}
                  </button>
                )}
              </div>
            ))}
            {campaigns.length === 0 && <p className="p-6 text-xs text-center text-[#787C82]">{t('No campaigns yet.', 'کمپینی ثبت نشده است.')}</p>}
          </div>
        </section>

        {/* Newsletter */}
        <section className="space-y-3">
          <h2 className="text-sm font-medium">{t('Newsletter Subscribers', 'اعضای خبرنامه')} · {num(newsletter.length)}</h2>
          <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                <tr>
                  <th className="py-2.5 px-4 font-medium text-start">{t('Email', 'ایمیل')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('Locale', 'زبان')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('Subscribed', 'تاریخ عضویت')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E3E0]">
                {newsletter.map((n) => (
                  <tr key={n.id}>
                    <td className="py-2.5 px-4">{n.email}</td>
                    <td className="py-2.5 px-4 uppercase text-[#585B60]">{n.locale}</td>
                    <td className="py-2.5 px-4 text-[#787C82]">{formatDate(n.createdAt)}</td>
                  </tr>
                ))}
                {newsletter.length === 0 && (
                  <tr><td colSpan={3} className="py-6 text-center text-[#787C82]">{t('No subscribers yet.', 'هنوز عضوی ثبت نشده است.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ==================== MODERATION ====================
  if (tab === 'moderation') {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-xl font-medium">{t('Reviews & Q&A Moderation', 'مدیریت دیدگاه‌ها و پرسش‌ها')}</h1>
          <p className="text-xs text-[#585B60] mt-1">{t('Only authentic customer-submitted records appear here.', 'تنها دیدگاه‌ها و پرسش‌های واقعی ثبت‌شده توسط کاربران نمایش داده می‌شوند.')}</p>
        </div>

        <section className="space-y-3">
          <h2 className="text-sm font-medium">{t('Customer Reviews', 'دیدگاه مشتریان')} · {num(reviews.length)}</h2>
          <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0]">
            {reviews.map((r) => (
              <div key={r.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-medium text-[#141517]">
                    {r.title} · <span className="font-mono-num">{r.rating}/5</span>
                    {r.verifiedPurchase && <span className="text-[#135D3B]"> · {t('Verified', 'خریدار تأییدشده')}</span>}
                  </p>
                  <p className="text-[#585B60]">{r.body}</p>
                  <p className="text-[11px] text-[#787C82]">{r.authorName} · {r.productId} · {formatDate(r.createdAt)}</p>
                </div>
                {canManageSupport && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleReview(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E3E0] whitespace-nowrap"
                  >
                    {r.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {r.status === 'published' ? t('Hide', 'مخفی‌سازی') : t('Publish', 'انتشار')}
                  </button>
                )}
              </div>
            ))}
            {reviews.length === 0 && <p className="p-6 text-xs text-center text-[#787C82]">{t('No customer reviews submitted yet.', 'هنوز دیدگاهی ثبت نشده است.')}</p>}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium">{t('Product Questions', 'پرسش‌های محصولات')} · {num(questions.length)}</h2>
          <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0]">
            {questions.map((q) => (
              <div key={q.id} className="p-4 space-y-2 text-xs">
                <p className="font-medium text-[#141517]">{q.question}</p>
                <p className="text-[11px] text-[#787C82]">{q.authorName} · {q.productId} · {formatDate(q.createdAt)}</p>
                {q.answer && (
                  <p className="text-[#135D3B] bg-[#F7F7F5] p-3 border border-[#E2E3E0]">
                    {t('Answer:', 'پاسخ:')} {q.answer} — {q.answeredBy}
                  </p>
                )}
                {(canManageSupport || canManageProducts) && (
                  <div className="flex gap-2 pt-1">
                    <input
                      value={answerDrafts[q.id] ?? q.answer ?? ''}
                      onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                      placeholder={t('Write an official response...', 'پاسخ رسمی خود را بنویسید...')}
                      className="flex-1 px-3 py-2 border border-[#E2E3E0]"
                    />
                    <button type="button" disabled={busy} onClick={() => void handleAnswerQuestion(q)} className="px-4 py-2 bg-[#141517] text-white whitespace-nowrap">
                      {t('Post answer', 'ثبت پاسخ')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {questions.length === 0 && <p className="p-6 text-xs text-center text-[#787C82]">{t('No questions asked yet.', 'هنوز پرسشی ثبت نشده است.')}</p>}
          </div>
        </section>
      </div>
    );
  }

  // ==================== SUPPORT DESK ====================
  if (tab === 'support') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-medium">{t('Support Desk', 'میز پشتیبانی')}</h1>
          <p className="text-xs text-[#585B60] mt-1">
            {t('Internal notes are strictly hidden from customers by Firestore security rules.', 'یادداشت‌های داخلی با قوانین امنیتی پایگاه داده کاملاً از دید مشتری پنهان هستند.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[520px]">
          <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0] overflow-y-auto max-h-[600px]">
            {tickets.map((tk) => (
              <button
                key={tk.id}
                type="button"
                onClick={() => setSelectedTicketId(tk.id)}
                className={`w-full text-start p-4 text-xs space-y-1 hover:bg-[#F7F7F5] ${selectedTicketId === tk.id ? 'bg-[#F7F7F5]' : ''}`}
              >
                <p className="font-medium text-[#141517] truncate">{tk.subject}</p>
                <p className="text-[#585B60] truncate">{tk.customerEmail}</p>
                <p className="text-[11px] text-[#787C82]">
                  {formatStatusLabel(tk.status, locale)} · {formatStatusLabel(tk.priority, locale)} · {formatTopicCategoryLabel(tk.category, locale)}
                </p>
              </button>
            ))}
            {tickets.length === 0 && <p className="p-6 text-xs text-center text-[#787C82]">{t('No support tickets yet.', 'تیکتی ثبت نشده است.')}</p>}
          </div>

          <div className="lg:col-span-2 bg-white border border-[#E2E3E0] flex flex-col max-h-[600px]">
            {selectedTicket ? (
              <>
                <div className="p-4 border-b border-[#E2E3E0] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="text-sm font-medium text-[#141517]">{selectedTicket.subject}</p>
                    <p className="text-[#787C82]">
                      {selectedTicket.customerEmail}{selectedTicket.orderNumber ? ` · ${selectedTicket.orderNumber}` : ''}
                    </p>
                  </div>
                  {canManageSupport && (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedTicket.status}
                        onChange={(e) => void handleUpdateTicket(selectedTicket.id, { status: e.target.value as SupportTicket['status'] })}
                        className="px-2 py-1.5 border border-[#E2E3E0] bg-white"
                      >
                        {(['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'] as const).map((s) => (
                          <option key={s} value={s}>{formatStatusLabel(s, locale)}</option>
                        ))}
                      </select>
                      <select
                        value={selectedTicket.priority}
                        onChange={(e) => void handleUpdateTicket(selectedTicket.id, { priority: e.target.value as SupportTicket['priority'] })}
                        className="px-2 py-1.5 border border-[#E2E3E0] bg-white"
                      >
                        {(['low', 'normal', 'high', 'urgent'] as const).map((p) => (
                          <option key={p} value={p}>{formatStatusLabel(p, locale)}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                  {loadingMsgs ? (
                    <p className="text-[#787C82]">{t('Loading thread...', 'در حال بارگذاری...')}</p>
                  ) : ticketMessages.length === 0 ? (
                    <p className="text-[#787C82]">{t('No messages yet.', 'پیامی ثبت نشده است.')}</p>
                  ) : (
                    ticketMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 border ${
                          m.isInternal
                            ? 'bg-[#EFEFED] border-[#8F5B00]/40'
                            : m.senderRole === 'staff'
                            ? 'bg-[#F7F7F5] border-[#C8102E]/30'
                            : 'bg-white border-[#E2E3E0]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-[#787C82] mb-1">
                          <span className="inline-flex items-center gap-1 font-medium text-[#141517]">
                            {m.isInternal && <Lock className="w-3 h-3 text-[#8F5B00]" />}
                            {m.senderName} ({formatStatusLabel(m.senderRole, locale)}){m.isInternal ? ` · ${t('Internal note', 'یادداشت داخلی')}` : ''}
                          </span>
                          <span>{formatDate(m.createdAt)}</span>
                        </div>
                        <p className="text-[#141517] whitespace-pre-wrap">{m.body}</p>
                      </div>
                    ))
                  )}
                </div>

                {canManageSupport && (
                  <form onSubmit={(e) => void handleSendReply(e)} className="p-4 border-t border-[#E2E3E0] space-y-2 text-xs">
                    <textarea
                      rows={2}
                      required
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={replyInternal ? t('Add private internal note (staff only)...', 'یادداشت داخلی (فقط برای تیم)...') : t('Write reply to customer...', 'پاسخ به مشتری...')}
                      className="w-full px-3 py-2 border border-[#E2E3E0]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-[#585B60]">
                        <input type="checkbox" checked={replyInternal} onChange={(e) => setReplyInternal(e.target.checked)} />
                        <Lock className="w-3 h-3" />
                        {t('Internal staff note (hidden from customer)', 'یادداشت داخلی (مخفی از مشتری)')}
                      </label>
                      <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50">
                        <Send className="w-3.5 h-3.5" />
                        {replyInternal ? t('Save note', 'ثبت یادداشت') : t('Send reply', 'ارسال پاسخ')}
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#787C82]">
                {t('Select a ticket to view the conversation.', 'یک تیکت را برای مشاهده گفتگو انتخاب کنید.')}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== CMS & HOMEPAGE BUILDER ====================
  if (tab === 'cms') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-medium">{t('Content & Homepage Builder', 'مدیریت محتوا و صفحه اصلی')}</h1>
            <p className="text-xs text-[#585B60] mt-1">
              {t('Reorder storefront sections, edit bilingual hero copy, and manage FAQs.', 'چیدمان بخش‌های صفحه اصلی، ویرایش متون دوزبانه و مدیریت پرسش‌های متداول.')}
            </p>
          </div>
          {canManageMarketing && (
            <button type="button" disabled={busy} onClick={() => void handleSaveCms()} className="px-5 py-2 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:opacity-50">
              {busy ? t('Publishing...', 'در حال انتشار...') : t('Publish changes', 'انتشار تغییرات')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E3E0] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-medium">{t('Homepage Section Order', 'ترتیب بخش‌های صفحه اصلی')}</h2>
            <div className="divide-y divide-[#E2E3E0] border border-[#E2E3E0]">
              {cmsDraft.sections.map((sec, idx) => (
                <div key={sec.id} className="p-3 flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      disabled={!canManageMarketing}
                      checked={sec.enabled}
                      onChange={(e) => {
                        const next = [...cmsDraft.sections];
                        next[idx] = { ...sec, enabled: e.target.checked };
                        setCmsDraft({ ...cmsDraft, sections: next });
                      }}
                    />
                    <span className={sec.enabled ? 'text-[#141517] font-medium' : 'text-[#787C82]'}>
                      {locale === 'fa' ? sec.labelFa : sec.labelEn}
                    </span>
                  </label>
                  <div className="flex items-center gap-1">
                    <button type="button" disabled={idx === 0 || !canManageMarketing} onClick={() => moveSection(idx, -1)} className="p-1 border border-[#E2E3E0] disabled:opacity-30" aria-label="Move up">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" disabled={idx === cmsDraft.sections.length - 1 || !canManageMarketing} onClick={() => moveSection(idx, 1)} className="p-1 border border-[#E2E3E0] disabled:opacity-30" aria-label="Move down">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E2E3E0] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-medium">{t('Announcement & Hero Copy', 'نوار اعلان و متن اصلی')}</h2>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canManageMarketing}
                checked={cmsDraft.announcementEnabled}
                onChange={(e) => setCmsDraft({ ...cmsDraft, announcementEnabled: e.target.checked })}
              />
              {t('Show announcement bar', 'نمایش نوار اعلان')}
            </label>
            <input disabled={!canManageMarketing} value={cmsDraft.announcementEn} onChange={(e) => setCmsDraft({ ...cmsDraft, announcementEn: e.target.value })} placeholder="Announcement EN" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <input disabled={!canManageMarketing} dir="rtl" value={cmsDraft.announcementFa} onChange={(e) => setCmsDraft({ ...cmsDraft, announcementFa: e.target.value })} placeholder="اعلان فارسی" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <input
              disabled={!canManageMarketing}
              value={cmsDraft.announcementCode ?? ''}
              onChange={(e) => setCmsDraft({ ...cmsDraft, announcementCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })}
              placeholder={t('Linked promo code for click-to-copy (optional)', 'کد تخفیف مرتبط برای کپی سریع روی نوار بالا (اختیاری)')}
              className="w-full px-3 py-2 border border-[#E2E3E0] uppercase font-mono-num"
            />
            <input disabled={!canManageMarketing} value={cmsDraft.heroTitleEn} onChange={(e) => setCmsDraft({ ...cmsDraft, heroTitleEn: e.target.value })} placeholder="Hero title EN" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <input disabled={!canManageMarketing} dir="rtl" value={cmsDraft.heroTitleFa} onChange={(e) => setCmsDraft({ ...cmsDraft, heroTitleFa: e.target.value })} placeholder="عنوان اصلی فارسی" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <textarea rows={2} disabled={!canManageMarketing} value={cmsDraft.heroSubtitleEn} onChange={(e) => setCmsDraft({ ...cmsDraft, heroSubtitleEn: e.target.value })} placeholder="Hero subtitle EN" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <textarea rows={2} dir="rtl" disabled={!canManageMarketing} value={cmsDraft.heroSubtitleFa} onChange={(e) => setCmsDraft({ ...cmsDraft, heroSubtitleFa: e.target.value })} placeholder="زیرعنوان اصلی فارسی" className="w-full px-3 py-2 border border-[#E2E3E0]" />
            <div className="grid grid-cols-2 gap-2">
              <input disabled={!canManageMarketing} value={cmsDraft.heroCtaEn} onChange={(e) => setCmsDraft({ ...cmsDraft, heroCtaEn: e.target.value })} placeholder="CTA EN" className="px-3 py-2 border border-[#E2E3E0]" />
              <input disabled={!canManageMarketing} dir="rtl" value={cmsDraft.heroCtaFa} onChange={(e) => setCmsDraft({ ...cmsDraft, heroCtaFa: e.target.value })} placeholder="دکمه فارسی" className="px-3 py-2 border border-[#E2E3E0]" />
            </div>
          </div>
        </div>

        {/* FAQs */}
        <div className="bg-white border border-[#E2E3E0] p-5 space-y-4 text-xs">
          <h2 className="text-sm font-medium">{t('Help Center FAQs', 'پرسش‌های متداول')}</h2>
          <div className="divide-y divide-[#E2E3E0] border border-[#E2E3E0]">
            {cmsDraft.faqs.map((faq) => (
              <div key={faq.id} className="p-3 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-[#141517]">{locale === 'fa' ? faq.questionFa : faq.questionEn}</p>
                  <p className="text-[#585B60] mt-0.5">{locale === 'fa' ? faq.answerFa : faq.answerEn}</p>
                </div>
                {canManageMarketing && (
                  <button
                    type="button"
                    onClick={() => setCmsDraft({ ...cmsDraft, faqs: cmsDraft.faqs.filter((f) => f.id !== faq.id) })}
                    className="text-[#787C82] hover:text-[#B42318]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {canManageMarketing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <input placeholder="Question EN" value={newFaqQEn} onChange={(e) => setNewFaqQEn(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input dir="rtl" placeholder="پرسش فارسی" value={newFaqQFa} onChange={(e) => setNewFaqQFa(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input placeholder="Answer EN" value={newFaqAEn} onChange={(e) => setNewFaqAEn(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <input dir="rtl" placeholder="پاسخ فارسی" value={newFaqAFa} onChange={(e) => setNewFaqAFa(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
              <div className="sm:col-span-2 flex items-center gap-2">
                <select value={newFaqCat} onChange={(e) => setNewFaqCat(e.target.value)} className="px-3 py-2 border border-[#E2E3E0] bg-white">
                  {['shipping', 'billing', 'returns', 'vendor', 'product', 'other'].map((c) => (
                    <option key={c} value={c}>{formatTopicCategoryLabel(c, locale)}</option>
                  ))}
                </select>
                <button type="button" onClick={handleAddFaq} className="inline-flex items-center gap-1 px-3 py-2 border border-[#141517] text-[#141517]">
                  <Plus className="w-3.5 h-3.5" />
                  {t('Add FAQ (then Publish)', 'افزودن پرسش')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== STAFF & RBAC ====================
  if (tab === 'staff') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-medium">{t('Staff & Access Control (RBAC)', 'کارمندان و سطوح دسترسی')}</h1>
          <p className="text-xs text-[#585B60] mt-1">
            {t('Bootstrap Super Admin:', 'مدیر کل پایه:')} <span className="font-mono-num text-[#141517]">{BOOTSTRAP_ADMIN_EMAIL}</span>
          </p>
        </div>

        {isSuperAdmin && (
          <form onSubmit={(e) => void handleAddStaff(e)} className="bg-white border border-[#E2E3E0] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
            <input required placeholder="Firebase UID" value={staffUid} onChange={(e) => setStaffUid(e.target.value)} className="px-3 py-2 border border-[#E2E3E0] font-mono-num" />
            <input required type="email" placeholder={t('Email', 'ایمیل')} value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
            <input placeholder={t('Display name', 'نام نمایشی')} value={staffName} onChange={(e) => setStaffName(e.target.value)} className="px-3 py-2 border border-[#E2E3E0]" />
            <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as StaffRole)} className="px-3 py-2 border border-[#E2E3E0] bg-white">
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>{locale === 'fa' ? STAFF_ROLE_LABELS[r].fa : STAFF_ROLE_LABELS[r].en}</option>
              ))}
            </select>
            <button type="submit" disabled={busy} className="px-4 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] whitespace-nowrap">
              {t('Assign role', 'تخصیص نقش')}
            </button>
          </form>
        )}

        <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
              <tr>
                <th className="py-3 px-4 font-medium text-start">{t('Member', 'عضو')}</th>
                <th className="py-3 px-4 font-medium text-start">UID</th>
                <th className="py-3 px-4 font-medium text-start">{t('Role', 'نقش')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E3E0]">
              {admins.map((m) => (
                <tr key={m.uid}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#141517]">{m.displayName || m.email}</p>
                    <p className="text-[11px] text-[#787C82]">{m.email}</p>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-[#787C82]">{m.uid}</td>
                  <td className="py-3 px-4">
                    {isSuperAdmin ? (
                      <select
                        value={m.role}
                        onChange={(e) => void handleUpdateStaffRole(m, e.target.value as StaffRole)}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>{locale === 'fa' ? STAFF_ROLE_LABELS[r].fa : STAFF_ROLE_LABELS[r].en}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{locale === 'fa' ? STAFF_ROLE_LABELS[m.role].fa : STAFF_ROLE_LABELS[m.role].en}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-end">
                    {isSuperAdmin && m.uid !== actorUid && (
                      <button type="button" disabled={busy} onClick={() => void handleRemoveStaff(m)} className="text-[#B42318]">
                        {t('Revoke', 'لغو دسترسی')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {admins.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-[#787C82]">{t('No additional staff assigned yet.', 'کارمند دیگری ثبت نشده است.')}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-[#E2E3E0] p-5 space-y-3 text-xs">
          <h2 className="text-sm font-medium inline-flex items-center gap-2"><Shield className="w-4 h-4" />{t('Role Permission Matrix', 'ماتریس دسترسی نقش‌ها')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ALL_ROLES.map((r) => (
              <div key={r} className="border border-[#E2E3E0] p-3 bg-[#F7F7F5]">
                <p className="font-medium text-[#141517]">{locale === 'fa' ? STAFF_ROLE_LABELS[r].fa : STAFF_ROLE_LABELS[r].en}</p>
                <p className="text-[11px] text-[#585B60] mt-1">{STAFF_ROLE_LABELS[r].permissions}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== AUDIT LOGS ====================
  if (tab === 'audit') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-medium">{t('Immutable Audit Logs', 'گزارش غیرقابل ویرایش فعالیت‌ها')}</h1>
          <p className="text-xs text-[#585B60] mt-1">{t('Append-only operational ledger enforced by Firestore rules.', 'دفتر کل رویدادهای عملیاتی فقط-افزودنی تحت قوانین امنیتی پایگاه داده.')}</p>
        </div>
        <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
              <tr>
                <th className="py-3 px-4 font-medium text-start">{t('Time', 'زمان')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('Actor', 'کاربر')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('Action', 'رویداد')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('Entity', 'موجودیت')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('Summary', 'شرح')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E3E0]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-4 text-[#787C82] whitespace-nowrap">{formatDate(log.createdAt)}</td>
                  <td className="py-3 px-4 text-[#585B60]">{log.actorEmail || log.actorUid}</td>
                  <td className="py-3 px-4 font-mono-num">{log.action}</td>
                  <td className="py-3 px-4 text-[#585B60] font-mono-num">{log.entityType}:{log.entityId}</td>
                  <td className="py-3 px-4 text-[#141517]">{log.summary}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr><td colSpan={5} className="py-8 text-center text-[#787C82]">{t('No audit entries yet.', 'هنوز رویدادی ثبت نشده است.')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ==================== INTEGRATIONS & SYSTEM ====================
  const integrationRows: Array<{ label: string; envKey: string; active: boolean | undefined; note: string }> = [
    { label: 'Gemini AI Concierge', envKey: 'GEMINI_API_KEY', active: integrations?.geminiAi, note: t('Server-side function calling via Interactions API', 'اجرای سمت سرور از طریق Interactions API') },
    { label: 'Stripe Live Cards', envKey: 'STRIPE_SECRET_KEY', active: integrations?.stripe, note: t('Safe Test Mode when unset', 'در نبود کلید در حالت آزمایشی ایمن') },
    { label: 'Zarinpal Gateway', envKey: 'ZARINPAL_MERCHANT_ID', active: integrations?.zarinpal, note: t('Safe Test Mode when unset', 'در نبود کلید در حالت آزمایشی ایمن') },
    { label: 'Payment Webhook HMAC', envKey: 'PAYMENT_WEBHOOK_SECRET', active: integrations?.paymentWebhook, note: t('POST /api/v1/payments/webhook verification', 'تأیید امضای HMAC وب‌هوک') },
    { label: 'Transactional Email (SMTP)', envKey: 'SMTP_URL', active: integrations?.smtp, note: t('Order receipts & ticket alerts', 'رسید سفارش و اعلان تیکت') },
    { label: 'SMS Dispatch', envKey: 'SMS_API_KEY', active: integrations?.sms, note: t('Shipping notifications', 'اعلان‌های پیامکی ارسال') },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium">{t('Integrations & System Setup', 'یکپارچه‌سازی و تنظیمات سیستم')}</h1>
        <p className="text-xs text-[#585B60] mt-1">
          {t('Secret values are never exposed or entered in the browser. Configure them under Settings → Secrets.', 'مقادیر کلیدهای محرمانه هرگز در مرورگر نمایش یا دریافت نمی‌شوند. آن‌ها را در بخش Settings → Secrets تنظیم کنید.')}
        </p>
      </div>

      {/* Explicit Catalog Initializer */}
      <div className="bg-white border border-[#E2E3E0] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium inline-flex items-center gap-2">
            <Database className="w-4 h-4" />
            {t('Firestore Catalog Initialization', 'راه‌اندازی کاتالوگ در پایگاه داده')}
          </p>
          <p className="text-xs text-[#585B60] max-w-xl">
            {firestoreInitialized
              ? t('Baseline products, SKU inventory records, warehouses, vendors, coupons, and CMS config are already stored in Firestore.', 'محصولات پایه، موجودی SKUها، انبارها، فروشندگان، کدهای تخفیف و تنظیمات صفحه اصلی در پایگاه داده ثبت شده‌اند.')
              : t(
                  `Writes the ${catalogProductCount} baseline products, ${catalogSkuCount} SKU inventory records, 3 warehouses, 2 verified studios, 3 coupons, and default CMS layout once (guarded by sentinel doc).`,
                  `${num(catalogProductCount)} محصول پایه، ${num(catalogSkuCount)} رکورد موجودی SKU، ۳ انبار، ۲ استودیوی تأییدشده، ۳ کد تخفیف و چیدمان پیش‌فرض را یک‌بار در پایگاه داده ثبت می‌کند.`,
                )}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            disabled={busy || firestoreInitialized}
            onClick={async () => {
              setBusy(true);
              try {
                await onInitializeCatalog();
                await onAudit('system.initialize_catalog', 'cmsConfig', 'seedState', 'Initialized baseline catalog in Firestore');
                await onRefresh();
              } finally {
                setBusy(false);
              }
            }}
            className="px-4 py-2 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:opacity-40 whitespace-nowrap"
          >
            {firestoreInitialized
              ? t('Already initialized', 'پیش‌تر راه‌اندازی شده')
              : t('Initialize Catalog in Firestore', 'راه‌اندازی کاتالوگ در پایگاه داده')}
          </button>
        )}
      </div>

      {/* Integration Status Matrix */}
      <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
        {intError && <p className="p-4 text-xs text-[#B42318] border-b border-[#E2E3E0]">{intError}</p>}
        <table className="w-full text-xs text-start">
          <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
            <tr>
              <th className="py-3 px-4 font-medium text-start">{t('Service', 'سرویس')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Environment Variable', 'متغیر محیطی')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Status', 'وضعیت')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Notes', 'توضیحات')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E3E0]">
            {integrationRows.map((row) => (
              <tr key={row.envKey}>
                <td className="py-3 px-4 font-medium text-[#141517]">{row.label}</td>
                <td className="py-3 px-4 font-mono-num text-[#585B60]">{row.envKey}</td>
                <td className="py-3 px-4 whitespace-nowrap">
                  {row.active === undefined ? (
                    <span className="text-[#787C82]">…</span>
                  ) : row.active ? (
                    <span className="inline-flex items-center gap-1.5 text-[#135D3B]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('Configured', 'متصل')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[#8F5B00]">
                      <XCircle className="w-3.5 h-3.5" />
                      {t('Pending key', 'در انتظار کلید')}
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-[#585B60]">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
