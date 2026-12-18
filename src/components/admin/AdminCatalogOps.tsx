import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Edit3,
  PackagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, formatFriendlyFirestoreError } from '../../firebase/config';
import { useI18n } from '../../i18n';
import { CATEGORIES } from '../../shared/catalog';
import { formatStatusLabel, sanitizeId } from '../../shared/commerce';
import { useEscapeKey } from '../MotionPrimitives';
import type {
  CategoryId,
  InventoryRecord,
  Product,
  ProductVariant,
  PurchaseOrder,
  StockMovement,
  Vendor,
  Warehouse,
} from '../../types/commerce';

export type CatalogOpsTab = 'products' | 'inventory' | 'warehouses';

interface AdminCatalogOpsProps {
  tab: CatalogOpsTab;
  actorUid: string;
  canManageProducts: boolean;
  canManageInventory: boolean;
  isAdmin: boolean;
  products: Product[];
  inventory: InventoryRecord[];
  warehouses: Warehouse[];
  purchaseOrders: PurchaseOrder[];
  stockMovements: StockMovement[];
  vendors: Vendor[];
  onAudit: (action: string, entityType: string, entityId: string, summary: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'neutral' | 'ok' | 'danger') => void;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

interface ProductDraft {
  isNew: boolean;
  id: string;
  slug: string;
  vendorId: string;
  brand: string;
  category: CategoryId;
  collection: string;
  titleEn: string;
  titleFa: string;
  summaryEn: string;
  summaryFa: string;
  descriptionEn: string;
  descriptionFa: string;
  basePriceUsd: string;
  compareAtUsd: string;
  imageUrl: string;
  plateKey: string;
  featured: boolean;
  isNewFlag: boolean;
  subscriptionEligible: boolean;
  subscriptionDiscountPct: string;
  archived: boolean;
  warrantyMonths: string;
  returnDays: string;
  materialsText: string;
  highlightsEnText: string;
  highlightsFaText: string;
  specs: Array<{ labelEn: string; labelFa: string; valueEn: string; valueFa: string }>;
  variants: ProductVariant[];
}

function createEmptyDraft(defaultVendorId: string, defaultWarehouseId: string): ProductDraft {
  return {
    isNew: true,
    id: '',
    slug: '',
    vendorId: defaultVendorId || 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'jerseys',
    collection: 'Matchday 26',
    titleEn: '',
    titleFa: '',
    summaryEn: '',
    summaryFa: '',
    descriptionEn: '',
    descriptionFa: '',
    basePriceUsd: '120',
    compareAtUsd: '',
    imageUrl: '',
    plateKey: 'jersey',
    featured: false,
    isNewFlag: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: '0',
    archived: false,
    warrantyMonths: '12',
    returnDays: '30',
    materialsText: 'Technical Knit, Organic Cotton',
    highlightsEnText: '',
    highlightsFaText: '',
    specs: [{ labelEn: 'Fit', labelFa: 'تن‌خور', valueEn: '', valueFa: '' }],
    variants: [
      {
        id: 'm',
        sku: 'ARS-NEW-M',
        labelEn: 'Crimson / M',
        labelFa: 'قرمز آرسنالی / M',
        colorHex: '#C8102E',
        size: 'M',
        priceCents: 12000,
        defaultStock: 10,
        warehouseId: defaultWarehouseId || 'wh-tehran',
      },
    ],
  };
}

function draftFromProduct(p: Product): ProductDraft {
  return {
    isNew: false,
    id: p.id,
    slug: p.slug,
    vendorId: p.vendorId,
    brand: p.brand,
    category: p.category,
    collection: p.collection ?? '',
    titleEn: p.titleEn,
    titleFa: p.titleFa,
    summaryEn: p.summaryEn ?? '',
    summaryFa: p.summaryFa ?? '',
    descriptionEn: p.descriptionEn ?? '',
    descriptionFa: p.descriptionFa ?? '',
    basePriceUsd: String((p.basePriceCents / 100).toFixed(2)),
    compareAtUsd: p.compareAtPriceCents ? String((p.compareAtPriceCents / 100).toFixed(2)) : '',
    imageUrl: p.imageUrl ?? '',
    plateKey: p.plateKey ?? 'jersey',
    featured: Boolean(p.featured),
    isNewFlag: Boolean(p.isNew),
    subscriptionEligible: Boolean(p.subscriptionEligible),
    subscriptionDiscountPct: String(p.subscriptionDiscountPct ?? 0),
    archived: Boolean(p.archived),
    warrantyMonths: String(p.warrantyMonths ?? 24),
    returnDays: String(p.returnDays ?? 30),
    materialsText: (p.materials ?? []).join(', '),
    highlightsEnText: (p.highlightsEn ?? []).join('\n'),
    highlightsFaText: (p.highlightsFa ?? []).join('\n'),
    specs: p.specs?.length ? p.specs.map((s) => ({ ...s })) : [],
    variants: p.variants?.length ? p.variants.map((v) => ({ ...v })) : [],
  };
}

export function AdminCatalogOps({
  tab,
  actorUid,
  canManageProducts,
  canManageInventory,
  isAdmin,
  products,
  inventory,
  warehouses,
  purchaseOrders,
  stockMovements,
  vendors,
  onAudit,
  onRefresh,
  onNotify,
}: AdminCatalogOpsProps) {
  const { t, locale, money, num, formatDate } = useI18n();
  const [busy, setBusy] = useState(false);

  // Products state
  const [prodQuery, setProdQuery] = useState('');
  const [prodCat, setProdCat] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(true);
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // Inventory state
  const [invSubTab, setInvSubTab] = useState<'stock' | 'transfer' | 'po' | 'movements'>('stock');
  const [invQuery, setInvQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<InventoryRecord | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('5');
  const [adjustReason, setAdjustReason] = useState('Cycle count adjustment');
  const [adjustThreshold, setAdjustThreshold] = useState('4');

  // Transfer state
  const [transferSku, setTransferSku] = useState('');
  const [transferToWh, setTransferToWh] = useState('');
  const [transferReason, setTransferReason] = useState('Regional stock rebalance');

  // Purchase Order form
  const [poSupplier, setPoSupplier] = useState('');
  const [poSku, setPoSku] = useState('');
  const [poWh, setPoWh] = useState('');
  const [poQty, setPoQty] = useState('10');
  const [poUnitCostUsd, setPoUnitCostUsd] = useState('45');
  const [poExpected, setPoExpected] = useState('');

  // Warehouse form
  const [whEditId, setWhEditId] = useState<string | null>(null);
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whCity, setWhCity] = useState('');
  const [whCountry, setWhCountry] = useState('IR');
  const [whActive, setWhActive] = useState(true);

  useEscapeKey(Boolean(draft), () => setDraft(null));
  useEscapeKey(Boolean(adjustTarget), () => setAdjustTarget(null));

  const inventoryBySku = useMemo(() => {
    const map: Record<string, InventoryRecord> = {};
    for (const rec of inventory) map[rec.sku] = rec;
    return map;
  }, [inventory]);

  const warehouseMap = useMemo(() => {
    const map: Record<string, Warehouse> = {};
    for (const w of warehouses) map[w.id] = w;
    return map;
  }, [warehouses]);

  const productMap = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (prodCat !== 'all' && p.category !== prodCat) return false;
      if (!q) return true;
      return (
        p.titleEn.toLowerCase().includes(q) ||
        p.titleFa.includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, prodQuery, prodCat, showArchived]);

  const filteredInventory = useMemo(() => {
    const q = invQuery.trim().toLowerCase();
    return inventory.filter((rec) => {
      if (lowStockOnly && rec.availableStock > rec.lowStockThreshold) return false;
      if (!q) return true;
      const prod = productMap[rec.productId];
      return (
        rec.sku.toLowerCase().includes(q) ||
        rec.warehouseId.toLowerCase().includes(q) ||
        (prod?.titleEn.toLowerCase().includes(q) ?? false) ||
        (prod?.titleFa.includes(q) ?? false)
      );
    });
  }, [inventory, invQuery, lowStockOnly, productMap]);

  const lowStockCount = useMemo(
    () => inventory.filter((r) => r.availableStock <= r.lowStockThreshold).length,
    [inventory],
  );

  // -------------------- Product Actions --------------------
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !canManageProducts) return;

    const cleanId = sanitizeId((draft.id || draft.slug || draft.titleEn).toLowerCase().trim());
    const cleanSlug = sanitizeId((draft.slug || cleanId).toLowerCase().trim());
    const basePriceCents = Math.round(Number(draft.basePriceUsd) * 100);
    const compareAtCents = draft.compareAtUsd.trim()
      ? Math.round(Number(draft.compareAtUsd) * 100)
      : undefined;

    if (cleanId.length < 2 || draft.titleEn.trim().length < 2 || draft.titleFa.trim().length < 1) {
      onNotify(t('Provide valid ID, English title, and Persian title.', 'شناسه، عنوان انگلیسی و عنوان فارسی الزامی هستند.'), 'danger');
      return;
    }
    if (!Number.isInteger(basePriceCents) || basePriceCents < 100 || basePriceCents > 50_000_000) {
      onNotify(
        t('Base price must be between $1.00 and $500,000.00 USD.', 'قیمت پایه باید بین ۱ تا ۵۰۰٬۰۰۰ دلار باشد.'),
        'danger',
      );
      return;
    }
    if (draft.variants.length === 0 || draft.variants.length > 24) {
      onNotify(t('Add between 1 and 24 SKU variants.', 'بین ۱ تا ۲۴ تنوع (SKU) اضافه کنید.'), 'danger');
      return;
    }

    const isSafeImageUrl = (url: string) =>
      (url.startsWith('/') && !url.startsWith('//')) || url.startsWith('https://') || url.startsWith('http://');

    const mainImageUrl = draft.imageUrl.trim().slice(0, 500);
    if (mainImageUrl && !isSafeImageUrl(mainImageUrl)) {
      onNotify(
        t('Product image URL must start with /, https://, or http://.', 'آدرس تصویر محصول باید با / یا https:// شروع شود.'),
        'danger',
      );
      return;
    }

    for (const v of draft.variants) {
      const vImg = v.imageUrl?.trim() || '';
      if (vImg && !isSafeImageUrl(vImg)) {
        onNotify(
          t('Variant image URLs must start with /, https://, or http://.', 'آدرس تصویر تنوع‌ها باید با / یا https:// شروع شود.'),
          'danger',
        );
        return;
      }
    }

    const fallbackWarehouseId = sanitizeId(warehouses[0]?.id || '') || 'wh-tehran';
    const cleanVariants: ProductVariant[] = draft.variants.map((v, idx) => ({
      id: sanitizeId(v.id) || `var-${idx + 1}`,
      sku: sanitizeId(v.sku.toUpperCase()) || sanitizeId(`${cleanId.toUpperCase()}-${idx + 1}`) || `SKU-${idx + 1}`,
      labelEn: v.labelEn.trim() || 'Standard',
      labelFa: v.labelFa.trim() || 'استاندارد',
      colorHex: /^#[0-9a-fA-F]{3,8}$/.test(v.colorHex) ? v.colorHex : '#242629',
      size: v.size.trim() || 'Standard',
      priceCents: Math.min(50_000_000, Math.max(100, Math.round(Number(v.priceCents) || basePriceCents))),
      defaultStock: Math.max(0, Math.floor(Number(v.defaultStock) || 0)),
      warehouseId: sanitizeId(v.warehouseId) || fallbackWarehouseId,
      ...(v.imageUrl?.trim() ? { imageUrl: v.imageUrl.trim().slice(0, 500) } : {}),
    }));

    const seenSkus = new Set<string>();
    for (const v of cleanVariants) {
      if (seenSkus.has(v.sku)) {
        onNotify(
          t(
            `Duplicate SKU detected: ${v.sku}. Each variant must have a unique SKU.`,
            `کد SKU تکراری است: ${v.sku}. هر تنوع باید کد یکتا داشته باشد.`,
          ),
          'danger',
        );
        return;
      }
      seenSkus.add(v.sku);
    }

    const cleanSpecs = draft.specs
      .filter((s) => s.labelEn.trim() && s.valueEn.trim())
      .map((s) => ({
        labelEn: s.labelEn.trim(),
        labelFa: s.labelFa.trim() || s.labelEn.trim(),
        valueEn: s.valueEn.trim(),
        valueFa: s.valueFa.trim() || s.valueEn.trim(),
      }));

    const payload = stripUndefined({
      id: cleanId,
      slug: cleanSlug.length >= 2 ? cleanSlug : cleanId,
      vendorId: sanitizeId(draft.vendorId) || 'arsenal-studio',
      brand: draft.brand.trim().slice(0, 80) || 'Arsenal Studio',
      category: draft.category,
      collection: draft.collection.trim().slice(0, 80) || undefined,
      titleEn: draft.titleEn.trim().slice(0, 160),
      titleFa: draft.titleFa.trim().slice(0, 160),
      summaryEn: draft.summaryEn.trim().slice(0, 400) || undefined,
      summaryFa: draft.summaryFa.trim().slice(0, 400) || undefined,
      descriptionEn: draft.descriptionEn.trim().slice(0, 4000) || undefined,
      descriptionFa: draft.descriptionFa.trim().slice(0, 4000) || undefined,
      basePriceCents,
      compareAtPriceCents: compareAtCents && compareAtCents > 0 ? compareAtCents : undefined,
      imageUrl: mainImageUrl || undefined,
      plateKey: draft.plateKey.trim().slice(0, 64) || undefined,
      featured: draft.featured,
      isNew: draft.isNewFlag,
      subscriptionEligible: draft.subscriptionEligible,
      subscriptionDiscountPct: Math.max(0, Math.min(50, Math.floor(Number(draft.subscriptionDiscountPct) || 0))),
      archived: draft.archived,
      variants: cleanVariants,
      specs: cleanSpecs.slice(0, 30),
      highlightsEn: draft.highlightsEnText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12),
      highlightsFa: draft.highlightsFaText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12),
      materials: draft.materialsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      warrantyMonths: Math.max(0, Math.min(240, Math.floor(Number(draft.warrantyMonths) || 0))),
      returnDays: Math.max(0, Math.min(365, Math.floor(Number(draft.returnDays) || 30))),
      updatedAt: serverTimestamp(),
    });

    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'products', cleanId), payload);
      // Ensure inventory records exist for any new SKUs when caller can manage inventory
      if (canManageInventory) {
        for (const v of cleanVariants) {
          if (!inventoryBySku[v.sku]) {
            batch.set(doc(db, 'inventory', v.sku), {
              sku: v.sku,
              productId: cleanId,
              variantId: v.id,
              warehouseId: v.warehouseId,
              availableStock: v.defaultStock,
              reservedStock: 0,
              incomingStock: 0,
              lowStockThreshold: 4,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      await batch.commit();
      await onAudit(
        draft.isNew ? 'product.create' : 'product.update',
        'product',
        cleanId,
        `${draft.isNew ? 'Created' : 'Updated'} product "${draft.titleEn.trim()}"`,
      );
      setDraft(null);
      await onRefresh();
      onNotify(t('Product saved.', 'محصول ذخیره شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchive = async (p: Product) => {
    if (!canManageProducts) return;
    setBusy(true);
    try {
      const { isBaseline: _b, ...clean } = p;
      await setDoc(
        doc(db, 'products', p.id),
        stripUndefined({
          ...clean,
          archived: !p.archived,
          updatedAt: serverTimestamp(),
        }),
      );
      await onAudit(
        p.archived ? 'product.restore' : 'product.archive',
        'product',
        p.id,
        `${p.archived ? 'Restored' : 'Archived'} "${p.titleEn}"`,
      );
      await onRefresh();
      onNotify(p.archived ? t('Product restored.', 'محصول فعال شد.') : t('Product archived.', 'محصول آرشیو شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!canManageProducts) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'products', productId));
      await onAudit('product.delete', 'product', productId, `Deleted product ${productId}`);
      setConfirmDeleteProdId(null);
      await onRefresh();
      onNotify(t('Product deleted from Firestore.', 'محصول از پایگاه داده حذف شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Inventory Actions --------------------
  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !canManageInventory) return;
    const delta = Math.trunc(Number(adjustDelta));
    const threshold = Math.max(0, Math.min(10000, Math.trunc(Number(adjustThreshold))));
    if (!Number.isFinite(delta)) {
      onNotify(t('Enter a valid integer delta.', 'عدد صحیح معتبر وارد کنید.'), 'danger');
      return;
    }
    const nextAvailable = adjustTarget.availableStock + delta;
    if (nextAvailable < 0) {
      onNotify(t('Available stock cannot be negative.', 'موجودی نمی‌تواند منفی شود.'), 'danger');
      return;
    }
    if (adjustReason.trim().length < 2) {
      onNotify(t('Enter a brief reason for the audit log.', 'دلیل تغییر را برای گزارش ثبت کنید.'), 'danger');
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventory', adjustTarget.sku), {
        availableStock: nextAvailable,
        lowStockThreshold: threshold,
        updatedAt: serverTimestamp(),
      });
      const movRef = doc(collection(db, 'stockMovements'));
      batch.set(movRef, {
        sku: adjustTarget.sku,
        warehouseId: adjustTarget.warehouseId,
        type: 'adjustment',
        delta,
        reason: adjustReason.trim().slice(0, 300),
        actorUid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await onAudit(
        'inventory.adjust',
        'inventory',
        adjustTarget.sku,
        `Adjusted ${adjustTarget.sku} by ${delta >= 0 ? '+' : ''}${delta} (${adjustReason.trim()})`,
      );
      setAdjustTarget(null);
      await onRefresh();
      onNotify(t('Inventory updated and logged.', 'موجودی به‌روزرسانی و ثبت شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInventory) return;
    const rec = inventoryBySku[transferSku];
    if (!rec || !transferToWh || rec.warehouseId === transferToWh) {
      onNotify(t('Select a SKU and a different destination warehouse.', 'یک SKU و انبار مقصد متفاوت انتخاب کنید.'), 'danger');
      return;
    }
    setBusy(true);
    try {
      const fromWh = rec.warehouseId;
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventory', rec.sku), {
        warehouseId: transferToWh,
        updatedAt: serverTimestamp(),
      });
      const movRef = doc(collection(db, 'stockMovements'));
      batch.set(movRef, {
        sku: rec.sku,
        warehouseId: fromWh,
        toWarehouseId: transferToWh,
        type: 'transfer',
        delta: 0,
        reason: `${transferReason.trim() || 'Hub reassignment'} (${rec.availableStock} units moved ${fromWh} -> ${transferToWh})`.slice(0, 300),
        actorUid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await onAudit(
        'inventory.transfer',
        'inventory',
        rec.sku,
        `Transferred ${rec.sku} (${rec.availableStock} units) from ${fromWh} to ${transferToWh}`,
      );
      setTransferSku('');
      setTransferToWh('');
      await onRefresh();
      onNotify(t('SKU reassigned to destination warehouse.', 'انبار SKU با موفقیت تغییر کرد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInventory) return;
    const qty = Math.trunc(Number(poQty));
    const unitCostCents = Math.round(Number(poUnitCostUsd) * 100);
    if (
      poSupplier.trim().length < 2 ||
      !poSku ||
      !poWh ||
      !Number.isFinite(qty) ||
      qty < 1 ||
      qty > 100000 ||
      !Number.isFinite(unitCostCents) ||
      unitCostCents < 0 ||
      unitCostCents > 50000000
    ) {
      onNotify(t('Complete all purchase order fields with valid numbers.', 'تمامی فیلدهای سفارش خرید را با مقادیر معتبر تکمیل کنید.'), 'danger');
      return;
    }
    const poNumber = `PO-${new Date().getUTCFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setBusy(true);
    try {
      const payload = stripUndefined({
        poNumber,
        supplierName: poSupplier.trim().slice(0, 120),
        warehouseId: poWh,
        sku: poSku,
        quantity: qty,
        unitCostCents,
        status: 'ordered',
        expectedDate: poExpected.trim().slice(0, 32) || undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const batch = writeBatch(db);
      const poRef = doc(collection(db, 'purchaseOrders'));
      batch.set(poRef, payload);
      const rec = inventoryBySku[poSku];
      if (rec) {
        batch.update(doc(db, 'inventory', poSku), {
          incomingStock: rec.incomingStock + qty,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await onAudit('po.create', 'purchaseOrder', poRef.id, `Created ${poNumber} for ${qty} × ${poSku}`);
      setPoSupplier('');
      setPoSku('');
      setPoQty('10');
      setPoExpected('');
      await onRefresh();
      onNotify(t('Purchase order created.', 'سفارش خرید ثبت شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleReceivePo = async (po: PurchaseOrder) => {
    if (!canManageInventory || po.status === 'received' || po.status === 'cancelled') return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'purchaseOrders', po.id), {
        status: 'received',
        updatedAt: serverTimestamp(),
      });
      const rec = inventoryBySku[po.sku];
      if (rec) {
        batch.update(doc(db, 'inventory', po.sku), {
          availableStock: rec.availableStock + po.quantity,
          incomingStock: Math.max(0, rec.incomingStock - po.quantity),
          updatedAt: serverTimestamp(),
        });
      }
      const movRef = doc(collection(db, 'stockMovements'));
      batch.set(movRef, {
        sku: po.sku,
        warehouseId: po.warehouseId,
        type: 'receive',
        delta: po.quantity,
        reason: `Received ${po.poNumber} from ${po.supplierName}`.slice(0, 300),
        actorUid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await onAudit('po.receive', 'purchaseOrder', po.id, `Received ${po.poNumber} (+${po.quantity} ${po.sku})`);
      await onRefresh();
      onNotify(t('Purchase order received into stock.', 'موجودی سفارش خرید دریافت شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPo = async (po: PurchaseOrder) => {
    if (!canManageInventory || po.status === 'received' || po.status === 'cancelled') return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'purchaseOrders', po.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      const rec = inventoryBySku[po.sku];
      if (rec && po.status === 'ordered') {
        batch.update(doc(db, 'inventory', po.sku), {
          incomingStock: Math.max(0, rec.incomingStock - po.quantity),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await onAudit('po.cancel', 'purchaseOrder', po.id, `Cancelled ${po.poNumber}`);
      await onRefresh();
      onNotify(t('Purchase order cancelled.', 'سفارش خرید لغو شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // -------------------- Warehouse Actions --------------------
  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInventory) return;
    const country = whCountry.trim().toUpperCase();
    if (whName.trim().length < 2 || whCode.trim().length < 2 || country.length !== 2) {
      onNotify(t('Enter name, code, and 2-letter ISO country code.', 'نام، کد و کد دوحرفی کشور را وارد کنید.'), 'danger');
      return;
    }
    const rawWhId = sanitizeId(`wh-${whCode.toLowerCase()}`);
    const id =
      whEditId ||
      (rawWhId.length >= 4 && !warehouses.some((w) => w.id === rawWhId)
        ? rawWhId
        : `wh-${Date.now().toString(36)}`);
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'warehouses', id),
        stripUndefined({
          id,
          name: whName.trim().slice(0, 120),
          code: whCode.trim().toUpperCase().slice(0, 24),
          city: whCity.trim().slice(0, 80) || undefined,
          country,
          active: whActive,
          updatedAt: serverTimestamp(),
        }),
      );
      await onAudit(whEditId ? 'warehouse.update' : 'warehouse.create', 'warehouse', id, `Saved warehouse ${whName.trim()} (${whCode.toUpperCase()})`);
      setWhEditId(null);
      setWhName('');
      setWhCode('');
      setWhCity('');
      setWhCountry('IR');
      setWhActive(true);
      await onRefresh();
      onNotify(t('Warehouse saved.', 'انبار ذخیره شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWarehouse = async (id: string) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'warehouses', id));
      await onAudit('warehouse.delete', 'warehouse', id, `Deleted warehouse ${id}`);
      await onRefresh();
      onNotify(t('Warehouse removed.', 'انبار حذف شد.'), 'ok');
    } catch (err) {
      onNotify(formatFriendlyFirestoreError(err), 'danger');
    } finally {
      setBusy(false);
    }
  };

  // ==================== RENDER: PRODUCTS ====================
  if (tab === 'products') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-medium text-[#141517]">{t('Products & Catalog', 'محصولات و کاتالوگ')}</h1>
            <p className="text-xs text-[#585B60] mt-1">
              {t('Manage bilingual product editions, variants, specs, and archive status.', 'مدیریت محصولات دوزبانه، تنوع‌ها، مشخصات فنی و وضعیت آرشیو.')}
            </p>
          </div>
          {canManageProducts && (
            <button
              type="button"
              onClick={() => setDraft(createEmptyDraft(vendors[0]?.id ?? 'arsenal-studio', warehouses[0]?.id ?? 'wh-tehran'))}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('New product', 'محصول جدید')}
            </button>
          )}
        </div>

        <div className="bg-white border border-[#E2E3E0] p-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={prodQuery}
            onChange={(e) => setProdQuery(e.target.value)}
            placeholder={t('Search title, SKU, brand...', 'جستجو بر اساس عنوان، SKU، برند...')}
            className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#E2E3E0] bg-[#F7F7F5] focus:bg-white"
          />
          <select
            value={prodCat}
            onChange={(e) => setProdCat(e.target.value)}
            className="px-3 py-2 text-xs border border-[#E2E3E0] bg-white"
          >
            <option value="all">{t('All categories', 'همه دسته‌ها')}</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{locale === 'fa' ? c.labelFa : c.labelEn}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-[#585B60]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            {t('Show archived', 'نمایش آرشیوشده')}
          </label>
        </div>

        <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
              <tr>
                <th className="py-3 px-4 font-medium text-start">{t('Edition', 'محصول')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('Category', 'دسته')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('SKUs', 'تنوع‌ها')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('Base Price', 'قیمت پایه')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('Stock', 'موجودی')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('State', 'وضعیت')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('Actions', 'عملیات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E3E0]">
              {filteredProducts.map((p) => {
                const totalStock = p.variants.reduce((sum, v) => {
                  const rec = inventoryBySku[v.sku];
                  return sum + (rec ? rec.availableStock : v.defaultStock);
                }, 0);
                return (
                  <tr key={p.id} className="hover:bg-[#F7F7F5]/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#141517]">{locale === 'fa' ? p.titleFa : p.titleEn}</p>
                      <p className="text-[11px] text-[#787C82] font-mono-num">
                        {p.id} · {p.brand}{p.isBaseline ? ` · ${t('baseline', 'پایه')}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#585B60]">
                      {(() => {
                        const cat = CATEGORIES.find((c) => c.id === p.category);
                        return cat ? (locale === 'fa' ? cat.labelFa : cat.labelEn) : p.category;
                      })()}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#585B60]">{num(p.variants.length)}</td>
                    <td className="py-3 px-4 text-end font-mono-num text-[#141517]">{money(p.basePriceCents)}</td>
                    <td className={`py-3 px-4 text-end font-mono-num ${totalStock <= 5 ? 'text-[#8F5B00]' : 'text-[#141517]'}`}>
                      {num(totalStock)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={p.archived ? 'text-[#787C82]' : 'text-[#135D3B]'}>
                        {p.archived ? t('Archived', 'آرشیوشده') : t('Active', 'فعال')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      {canManageProducts ? (
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setDraft(draftFromProduct(p))}
                            className="inline-flex items-center gap-1 text-[#141517] hover:text-[#C8102E]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            {t('Edit', 'ویرایش')}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleArchive(p)}
                            className="text-[#585B60] hover:text-[#141517]"
                          >
                            {p.archived ? t('Restore', 'بازیابی') : t('Archive', 'آرشیو')}
                          </button>
                          {!p.isBaseline && (
                            confirmDeleteProdId === p.id ? (
                              <span className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteProduct(p.id)}
                                  className="text-[#B42318] font-medium"
                                >
                                  {t('Confirm', 'تأیید')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProdId(null)}
                                  className="text-[#585B60]"
                                >
                                  {t('Cancel', 'لغو')}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProdId(p.id)}
                                aria-label={t('Delete', 'حذف')}
                                className="text-[#787C82] hover:text-[#B42318]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      ) : (
                        <span className="text-[#787C82]">{t('Read only', 'فقط خواندنی')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#787C82]">
                    {t('No products match the current filters.', 'هیچ محصولی با این فیلتر یافت نشد.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Product Editor Modal */}
        {draft && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div className="fixed inset-0 bg-[#141517]/50" onClick={() => setDraft(null)} />
            <form
              onSubmit={(e) => void handleSaveProduct(e)}
              className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-[#141517] p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#E2E3E0] pb-3">
                <h2 className="text-base font-medium">
                  {draft.isNew ? t('Create Product', 'ایجاد محصول جدید') : t('Edit Product', 'ویرایش محصول')}
                </h2>
                <button type="button" onClick={() => setDraft(null)} aria-label={t('Close', 'بستن')}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Product ID (letters, numbers, -)', 'شناسه محصول')}</span>
                  <input
                    required
                    disabled={!draft.isNew}
                    value={draft.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setDraft({
                        ...draft,
                        id: nextId,
                        slug: !draft.slug || draft.slug === draft.id ? nextId : draft.slug,
                      });
                    }}
                    placeholder="ars-j03-third-jersey"
                    className="w-full px-3 py-2 border border-[#E2E3E0] disabled:bg-[#F7F7F5]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('URL Slug', 'اسلاگ نشانی')}</span>
                  <input
                    required
                    value={draft.slug}
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Title (English)', 'عنوان (انگلیسی)')}</span>
                  <input
                    required
                    value={draft.titleEn}
                    onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Title (Persian)', 'عنوان (فارسی)')}</span>
                  <input
                    required
                    dir="rtl"
                    value={draft.titleFa}
                    onChange={(e) => setDraft({ ...draft, titleFa: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Brand', 'برند')}</span>
                  <input
                    required
                    value={draft.brand}
                    onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Vendor / Studio', 'فروشنده / استودیو')}</span>
                  <select
                    value={draft.vendorId}
                    onChange={(e) => setDraft({ ...draft, vendorId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{locale === 'fa' ? v.nameFa : v.nameEn}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Category', 'دسته‌بندی')}</span>
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value as CategoryId })}
                    className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{locale === 'fa' ? c.labelFa : c.labelEn}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Collection', 'مجموعه')}</span>
                  <input
                    value={draft.collection}
                    onChange={(e) => setDraft({ ...draft, collection: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Base Price (USD)', 'قیمت پایه (دلار)')}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={draft.basePriceUsd}
                    onChange={(e) => setDraft({ ...draft, basePriceUsd: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Compare-at Price (USD, optional)', 'قیمت قبل از تخفیف (دلار)')}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draft.compareAtUsd}
                    onChange={(e) => setDraft({ ...draft, compareAtUsd: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Image URL (optional)', 'نشانی تصویر (اختیاری)')}</span>
                  <input
                    value={draft.imageUrl}
                    onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                    placeholder="/src/assets/images/..."
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Orthographic Plate Fallback', 'طرح فنی جایگزین')}</span>
                  <select
                    value={draft.plateKey}
                    onChange={(e) => setDraft({ ...draft, plateKey: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
                  >
                    {[
                      'jersey',
                      'away_kit',
                      'third_jersey',
                      'sneaker',
                      'court_shoe',
                      'boot',
                      'turf_trainer',
                      'jacket',
                      'parka',
                      'hoodie',
                      'halfzip',
                      'trouser',
                      'duffle',
                      'care_kit',
                    ].map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Summary (EN)', 'خلاصه (انگلیسی)')}</span>
                  <input
                    value={draft.summaryEn}
                    onChange={(e) => setDraft({ ...draft, summaryEn: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Summary (FA)', 'خلاصه (فارسی)')}</span>
                  <input
                    dir="rtl"
                    value={draft.summaryFa}
                    onChange={(e) => setDraft({ ...draft, summaryFa: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#585B60]">{t('Description (EN)', 'توضیحات (انگلیسی)')}</span>
                  <textarea
                    rows={3}
                    value={draft.descriptionEn}
                    onChange={(e) => setDraft({ ...draft, descriptionEn: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#585B60]">{t('Description (FA)', 'توضیحات (فارسی)')}</span>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={draft.descriptionFa}
                    onChange={(e) => setDraft({ ...draft, descriptionFa: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Materials (comma-separated)', 'متریال (با کاما)')}</span>
                  <input
                    value={draft.materialsText}
                    onChange={(e) => setDraft({ ...draft, materialsText: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E3E0]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[#585B60]">{t('Warranty (mo)', 'گارانتی (ماه)')}</span>
                    <input
                      type="number"
                      min="0"
                      value={draft.warrantyMonths}
                      onChange={(e) => setDraft({ ...draft, warrantyMonths: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#585B60]">{t('Returns (days)', 'مرجوعی (روز)')}</span>
                    <input
                      type="number"
                      min="0"
                      value={draft.returnDays}
                      onChange={(e) => setDraft({ ...draft, returnDays: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs pt-1">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={draft.featured} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} />
                  {t('Featured', 'برگزیده')}
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={draft.isNewFlag} onChange={(e) => setDraft({ ...draft, isNewFlag: e.target.checked })} />
                  {t('New arrival', 'جدید')}
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={draft.subscriptionEligible} onChange={(e) => setDraft({ ...draft, subscriptionEligible: e.target.checked })} />
                  {t('Subscription eligible', 'قابل اشتراک')}
                </label>
                {draft.subscriptionEligible && (
                  <label className="inline-flex items-center gap-2">
                    <span>{t('Sub %', 'تخفیف اشتراک ٪')}</span>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={draft.subscriptionDiscountPct}
                      onChange={(e) => setDraft({ ...draft, subscriptionDiscountPct: e.target.value })}
                      className="w-16 px-2 py-1 border border-[#E2E3E0] font-mono-num"
                    />
                  </label>
                )}
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={draft.archived} onChange={(e) => setDraft({ ...draft, archived: e.target.checked })} />
                  {t('Archived', 'آرشیوشده')}
                </label>
              </div>

              {/* Variants editor */}
              <div className="space-y-2 border-t border-[#E2E3E0] pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium">{t('Variants / SKUs', 'تنوع‌ها (SKU)')}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        variants: [
                          ...draft.variants,
                          {
                            id: `v-${draft.variants.length + 1}`,
                            sku: `${sanitizeId(draft.id || 'ARS').toUpperCase()}-V${draft.variants.length + 1}`,
                            labelEn: 'Variant',
                            labelFa: 'نسخه',
                            colorHex: '#4A4D52',
                            size: 'Standard',
                            priceCents: Math.max(100, Math.round(Number(draft.basePriceUsd) * 100) || 10000),
                            defaultStock: 5,
                            warehouseId: warehouses[0]?.id ?? 'wh-tehran',
                          },
                        ],
                      })
                    }
                    className="text-xs text-[#C8102E] underline underline-offset-2"
                  >
                    + {t('Add variant', 'افزودن تنوع')}
                  </button>
                </div>
                <div className="space-y-2">
                  {draft.variants.map((v, idx) => (
                    <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs items-center bg-[#F7F7F5] p-2 border border-[#E2E3E0]">
                      <input
                        value={v.sku}
                        placeholder="SKU"
                        onChange={(e) => {
                          const next = [...draft.variants];
                          next[idx] = { ...v, sku: e.target.value };
                          setDraft({ ...draft, variants: next });
                        }}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white font-mono-num"
                      />
                      <input
                        value={v.labelEn}
                        placeholder="Label EN"
                        onChange={(e) => {
                          const next = [...draft.variants];
                          next[idx] = { ...v, labelEn: e.target.value };
                          setDraft({ ...draft, variants: next });
                        }}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white"
                      />
                      <input
                        value={v.labelFa}
                        dir="rtl"
                        placeholder="برچسب فارسی"
                        onChange={(e) => {
                          const next = [...draft.variants];
                          next[idx] = { ...v, labelFa: e.target.value };
                          setDraft({ ...draft, variants: next });
                        }}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={(v.priceCents / 100).toFixed(2)}
                        onChange={(e) => {
                          const next = [...draft.variants];
                          next[idx] = { ...v, priceCents: Math.max(100, Math.round(Number(e.target.value) * 100) || 100) };
                          setDraft({ ...draft, variants: next });
                        }}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white font-mono-num"
                      />
                      <select
                        value={v.warehouseId}
                        onChange={(e) => {
                          const next = [...draft.variants];
                          next[idx] = { ...v, warehouseId: e.target.value };
                          setDraft({ ...draft, variants: next });
                        }}
                        className="px-2 py-1 border border-[#E2E3E0] bg-white"
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>{w.code}</option>
                        ))}
                      </select>
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="number"
                          min="0"
                          value={v.defaultStock}
                          onChange={(e) => {
                            const next = [...draft.variants];
                            next[idx] = { ...v, defaultStock: Math.max(0, Math.floor(Number(e.target.value) || 0)) };
                            setDraft({ ...draft, variants: next });
                          }}
                          className="w-16 px-2 py-1 border border-[#E2E3E0] bg-white font-mono-num"
                        />
                        {draft.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, variants: draft.variants.filter((_, i) => i !== idx) })}
                            className="text-[#787C82] hover:text-[#B42318]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#E2E3E0] pt-4">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="px-4 py-2 text-xs border border-[#E2E3E0] hover:bg-[#F7F7F5]"
                >
                  {t('Cancel', 'انصراف')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 text-xs font-medium bg-[#141517] text-white hover:bg-[#C8102E] disabled:opacity-50"
                >
                  {busy ? t('Saving...', 'در حال ذخیره...') : t('Save product', 'ذخیره محصول')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: INVENTORY ====================
  if (tab === 'inventory') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-medium text-[#141517]">{t('Inventory & Procurement', 'موجودی و تأمین کالا')}</h1>
            <p className="text-xs text-[#585B60] mt-1 font-mono-num">
              {num(inventory.length)} {t('SKUs tracked', 'SKU ثبت‌شده')} · {num(lowStockCount)} {t('at or below threshold', 'نیازمند شارژ مجدد')}
            </p>
          </div>
          <div className="flex items-center gap-1 border border-[#E2E3E0] bg-white p-1 text-xs">
            {(
              [
                ['stock', t('Stock Levels', 'موجودی‌ها')],
                ['transfer', t('Hub Transfer', 'انتقال انبار')],
                ['po', t('Purchase Orders', 'سفارش خرید')],
                ['movements', t('Movements', 'گردش کالا')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setInvSubTab(id)}
                className={`px-3 py-1.5 whitespace-nowrap ${
                  invSubTab === id ? 'bg-[#141517] text-white' : 'text-[#585B60] hover:text-[#141517]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {inventory.length === 0 && (
          <div className="bg-white border border-[#E2E3E0] p-6 text-xs text-[#585B60]">
            {t(
              'No live inventory documents in Firestore yet. Open Integrations & System and run "Initialize Catalog in Firestore" to materialize SKUs and warehouses.',
              'هنوز سند موجودی در پایگاه داده ثبت نشده است. از بخش یکپارچه‌سازی و سیستم، گزینه «راه‌اندازی کاتالوگ در پایگاه داده» را اجرا کنید.',
            )}
          </div>
        )}

        {invSubTab === 'stock' && (
          <>
            <div className="bg-white border border-[#E2E3E0] p-4 flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={invQuery}
                onChange={(e) => setInvQuery(e.target.value)}
                placeholder={t('Filter by SKU, product, warehouse...', 'فیلتر با SKU، محصول، انبار...')}
                className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#E2E3E0] bg-[#F7F7F5]"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#585B60]">
                <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
                {t('Low stock only', 'فقط کمبود موجودی')}
              </label>
            </div>
            <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                  <tr>
                    <th className="py-3 px-4 font-medium text-start">SKU</th>
                    <th className="py-3 px-4 font-medium text-start">{t('Product', 'محصول')}</th>
                    <th className="py-3 px-4 font-medium text-start">{t('Warehouse', 'انبار')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Available', 'آزاد')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Reserved', 'رزرو')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Incoming', 'در راه')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Alert', 'آستانه')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E3E0]">
                  {filteredInventory.map((rec) => {
                    const prod = productMap[rec.productId];
                    const isLow = rec.availableStock <= rec.lowStockThreshold;
                    return (
                      <tr key={rec.sku} className="hover:bg-[#F7F7F5]/60">
                        <td className="py-3 px-4 font-mono-num font-medium">{rec.sku}</td>
                        <td className="py-3 px-4 text-[#585B60]">
                          {prod ? (locale === 'fa' ? prod.titleFa : prod.titleEn) : rec.productId}
                        </td>
                        <td className="py-3 px-4 text-[#585B60]">
                          {warehouseMap[rec.warehouseId]?.code ?? rec.warehouseId}
                        </td>
                        <td className={`py-3 px-4 text-end font-mono-num ${isLow ? 'text-[#B42318] font-medium' : ''}`}>
                          {num(rec.availableStock)}
                        </td>
                        <td className="py-3 px-4 text-end font-mono-num text-[#585B60]">{num(rec.reservedStock)}</td>
                        <td className="py-3 px-4 text-end font-mono-num text-[#C8102E]">{num(rec.incomingStock)}</td>
                        <td className="py-3 px-4 text-end font-mono-num text-[#787C82]">{num(rec.lowStockThreshold)}</td>
                        <td className="py-3 px-4 text-end">
                          {canManageInventory ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(rec);
                                setAdjustDelta('0');
                                setAdjustThreshold(String(rec.lowStockThreshold));
                                setAdjustReason('Cycle count adjustment');
                              }}
                              className="text-[#141517] underline underline-offset-2 hover:text-[#C8102E]"
                            >
                              {t('Adjust', 'اصلاح')}
                            </button>
                          ) : (
                            <span className="text-[#787C82]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {invSubTab === 'transfer' && (
          <form onSubmit={(e) => void handleTransferHub(e)} className="bg-white border border-[#E2E3E0] p-6 max-w-xl space-y-4 text-xs">
            <div className="flex items-center gap-2 font-medium text-sm">
              <ArrowLeftRight className="w-4 h-4" />
              {t('Inter-Warehouse Hub Transfer', 'انتقال بین انبارها')}
            </div>
            <p className="text-[#585B60] leading-relaxed">
              {t(
                'Each SKU tracks one primary fulfillment hub in Firestore to preserve deterministic reservation. Reassigning a SKU moves its full tracked balance and appends an immutable transfer movement.',
                'هر SKU در پایگاه داده به یک انبار اصلی متصل است تا رزرو دقیق حفظ شود. انتقال، کل موجودی ثبت‌شده را به انبار مقصد منتقل کرده و رکورد گردش کالا ثبت می‌کند.',
              )}
            </p>
            <label className="block space-y-1">
              <span className="text-[#585B60]">{t('Select SKU', 'انتخاب SKU')}</span>
              <select
                required
                value={transferSku}
                onChange={(e) => setTransferSku(e.target.value)}
                className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
              >
                <option value="">{t('Choose a SKU...', 'انتخاب کنید...')}</option>
                {inventory.map((r) => (
                  <option key={r.sku} value={r.sku}>
                    {r.sku} · {warehouseMap[r.warehouseId]?.code ?? r.warehouseId} ({r.availableStock} avail)
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[#585B60]">{t('Destination Warehouse', 'انبار مقصد')}</span>
              <select
                required
                value={transferToWh}
                onChange={(e) => setTransferToWh(e.target.value)}
                className="w-full px-3 py-2 border border-[#E2E3E0] bg-white"
              >
                <option value="">{t('Choose destination...', 'انتخاب انبار...')}</option>
                {warehouses.filter((w) => w.active).map((w) => (
                  <option key={w.id} value={w.id}>{w.code} · {w.name}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[#585B60]">{t('Transfer Note', 'توضیح انتقال')}</span>
              <input
                required
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                className="w-full px-3 py-2 border border-[#E2E3E0]"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !canManageInventory}
              className="px-4 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50"
            >
              {t('Execute transfer', 'ثبت انتقال')}
            </button>
          </form>
        )}

        {invSubTab === 'po' && (
          <div className="space-y-6">
            {canManageInventory && (
              <form onSubmit={(e) => void handleCreatePo(e)} className="bg-white border border-[#E2E3E0] p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs items-end">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[#585B60]">{t('Supplier', 'تأمین‌کننده')}</span>
                  <input required value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">SKU</span>
                  <select required value={poSku} onChange={(e) => setPoSku(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] bg-white">
                    <option value="">{t('Select', 'انتخاب')}</option>
                    {inventory.map((r) => <option key={r.sku} value={r.sku}>{r.sku}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Warehouse', 'انبار')}</span>
                  <select required value={poWh} onChange={(e) => setPoWh(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] bg-white">
                    <option value="">{t('Select', 'انتخاب')}</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#585B60]">{t('Qty / Cost $', 'تعداد / هزینه $')}</span>
                  <div className="flex gap-1">
                    <input type="number" min="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} className="w-1/2 px-2 py-2 border border-[#E2E3E0] font-mono-num" />
                    <input type="number" min="0" step="0.01" required value={poUnitCostUsd} onChange={(e) => setPoUnitCostUsd(e.target.value)} className="w-1/2 px-2 py-2 border border-[#E2E3E0] font-mono-num" />
                  </div>
                </label>
                <div className="space-y-1">
                  <input type="date" value={poExpected} onChange={(e) => setPoExpected(e.target.value)} className="w-full px-2 py-2 border border-[#E2E3E0] mb-1" />
                  <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50">
                    <PackagePlus className="w-3.5 h-3.5" />
                    {t('Create PO', 'ثبت سفارش')}
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                  <tr>
                    <th className="py-3 px-4 font-medium text-start">PO #</th>
                    <th className="py-3 px-4 font-medium text-start">{t('Supplier', 'تأمین‌کننده')}</th>
                    <th className="py-3 px-4 font-medium text-start">SKU</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Qty', 'تعداد')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Total Cost', 'جمع کل')}</th>
                    <th className="py-3 px-4 font-medium text-start">{t('Status', 'وضعیت')}</th>
                    <th className="py-3 px-4 font-medium text-end">{t('Action', 'عملیات')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E3E0]">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="py-3 px-4 font-mono-num font-medium">{po.poNumber}</td>
                      <td className="py-3 px-4 text-[#585B60]">{po.supplierName}</td>
                      <td className="py-3 px-4 font-mono-num">{po.sku} · {warehouseMap[po.warehouseId]?.code ?? po.warehouseId}</td>
                      <td className="py-3 px-4 text-end font-mono-num">{num(po.quantity)}</td>
                      <td className="py-3 px-4 text-end font-mono-num">{money(po.quantity * po.unitCostCents)}</td>
                      <td className={`py-3 px-4 ${po.status === 'received' ? 'text-[#135D3B]' : po.status === 'cancelled' ? 'text-[#787C82]' : 'text-[#8F5B00]'}`}>
                        {formatStatusLabel(po.status, locale)}
                      </td>
                      <td className="py-3 px-4 text-end whitespace-nowrap">
                        {canManageInventory && (po.status === 'ordered' || po.status === 'draft') ? (
                          <div className="inline-flex items-center gap-3">
                            <button type="button" disabled={busy} onClick={() => void handleReceivePo(po)} className="inline-flex items-center gap-1 text-[#135D3B] font-medium">
                              <Check className="w-3.5 h-3.5" />
                              {t('Receive', 'دریافت')}
                            </button>
                            <button type="button" disabled={busy} onClick={() => void handleCancelPo(po)} className="text-[#787C82] hover:text-[#B42318]">
                              {t('Cancel', 'لغو')}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#787C82]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {purchaseOrders.length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-[#787C82]">{t('No purchase orders recorded.', 'سفارش خریدی ثبت نشده است.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {invSubTab === 'movements' && (
          <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
                <tr>
                  <th className="py-3 px-4 font-medium text-start">{t('Date', 'تاریخ')}</th>
                  <th className="py-3 px-4 font-medium text-start">SKU</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Type', 'نوع')}</th>
                  <th className="py-3 px-4 font-medium text-end">{t('Delta', 'تغییر')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Warehouse', 'انبار')}</th>
                  <th className="py-3 px-4 font-medium text-start">{t('Reason', 'شرح')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E3E0]">
                {stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 text-[#787C82] whitespace-nowrap">{formatDate(m.createdAt)}</td>
                    <td className="py-3 px-4 font-mono-num">{m.sku}</td>
                    <td className="py-3 px-4 text-[#585B60]">{formatStatusLabel(m.type, locale)}</td>
                    <td className={`py-3 px-4 text-end font-mono-num ${m.delta > 0 ? 'text-[#135D3B]' : m.delta < 0 ? 'text-[#B42318]' : 'text-[#585B60]'}`}>
                      {m.delta > 0 ? `+${num(m.delta)}` : num(m.delta)}
                    </td>
                    <td className="py-3 px-4 text-[#585B60]">
                      {m.warehouseId}{m.toWarehouseId ? ` → ${m.toWarehouseId}` : ''}
                    </td>
                    <td className="py-3 px-4 text-[#585B60]">{m.reason}</td>
                  </tr>
                ))}
                {stockMovements.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-[#787C82]">{t('No stock movements yet.', 'هنوز گردش کالایی ثبت نشده است.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Stock Adjust Modal */}
        {adjustTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div className="fixed inset-0 bg-[#141517]/50" onClick={() => setAdjustTarget(null)} />
            <form onSubmit={(e) => void handleAdjustStock(e)} className="relative z-10 w-full max-w-md bg-white border border-[#141517] p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[#E2E3E0] pb-2">
                <h2 className="text-sm font-medium">{t('Adjust Stock', 'اصلاح موجودی')} · {adjustTarget.sku}</h2>
                <button type="button" onClick={() => setAdjustTarget(null)}><X className="w-4 h-4" /></button>
              </div>
              <p className="text-[#585B60] font-mono-num">
                {t('Current available:', 'موجودی فعلی:')} {num(adjustTarget.availableStock)} · {t('Reserved:', 'رزرو:')} {num(adjustTarget.reservedStock)}
              </p>
              <label className="block space-y-1">
                <span className="text-[#585B60]">{t('Delta (e.g. +10 or -2)', 'میزان تغییر (مثبت یا منفی)')}</span>
                <input type="number" required value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
              </label>
              <label className="block space-y-1">
                <span className="text-[#585B60]">{t('Low-stock alert threshold', 'آستانه هشدار کمبود')}</span>
                <input type="number" min="0" required value={adjustThreshold} onChange={(e) => setAdjustThreshold(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0] font-mono-num" />
              </label>
              <label className="block space-y-1">
                <span className="text-[#585B60]">{t('Reason (recorded in immutable log)', 'دلیل تغییر (ثبت در گزارش غیرقابل ویرایش)')}</span>
                <input required minLength={2} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} className="w-full px-3 py-2 border border-[#E2E3E0]" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjustTarget(null)} className="px-4 py-2 border border-[#E2E3E0]">{t('Cancel', 'انصراف')}</button>
                <button type="submit" disabled={busy} className="px-4 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50">{t('Save', 'ذخیره')}</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: WAREHOUSES ====================
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-[#141517]">{t('Warehouses & Hubs', 'انبارها و مراکز ارسال')}</h1>
        <p className="text-xs text-[#585B60] mt-1">
          {t('Configure fulfillment hubs and inspect assigned SKU counts.', 'مدیریت مراکز ارسال و مشاهده تعداد کالاهای متصل به هر انبار.')}
        </p>
      </div>

      {canManageInventory && (
        <form onSubmit={(e) => void handleSaveWarehouse(e)} className="bg-white border border-[#E2E3E0] p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs items-end">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[#585B60]">{t('Warehouse Name', 'نام انبار')}</span>
            <input required value={whName} onChange={(e) => setWhName(e.target.value)} placeholder="Frankfurt Annex" className="w-full px-3 py-2 border border-[#E2E3E0]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#585B60]">{t('Code', 'کد')}</span>
            <input required value={whCode} onChange={(e) => setWhCode(e.target.value)} placeholder="FRA-01" className="w-full px-3 py-2 border border-[#E2E3E0] uppercase font-mono-num" />
          </label>
          <label className="space-y-1">
            <span className="text-[#585B60]">{t('City', 'شهر')}</span>
            <input value={whCity} onChange={(e) => setWhCity(e.target.value)} placeholder="Frankfurt" className="w-full px-3 py-2 border border-[#E2E3E0]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#585B60]">{t('ISO Country', 'کد کشور')}</span>
            <input required maxLength={2} value={whCountry} onChange={(e) => setWhCountry(e.target.value.toUpperCase())} placeholder="DE" className="w-full px-3 py-2 border border-[#E2E3E0] uppercase font-mono-num" />
          </label>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={busy} className="flex-1 px-3 py-2 bg-[#141517] text-white font-medium hover:bg-[#C8102E] disabled:opacity-50 whitespace-nowrap">
              {whEditId ? t('Update', 'به‌روزرسانی') : t('Add hub', 'افزودن انبار')}
            </button>
            {whEditId && (
              <button
                type="button"
                onClick={() => {
                  setWhEditId(null);
                  setWhName('');
                  setWhCode('');
                  setWhCity('');
                  setWhCountry('IR');
                  setWhActive(true);
                }}
                className="px-2 py-2 border border-[#E2E3E0]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <label className="inline-flex items-center gap-2 sm:col-span-6 text-[#585B60]">
            <input type="checkbox" checked={whActive} onChange={(e) => setWhActive(e.target.checked)} />
            {t('Active for fulfillment & transfers', 'فعال برای ارسال و انتقال')}
          </label>
        </form>
      )}

      <div className="bg-white border border-[#E2E3E0] overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead className="bg-[#F7F7F5] border-b border-[#E2E3E0] text-[#585B60]">
            <tr>
              <th className="py-3 px-4 font-medium text-start">{t('Code', 'کد')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Name', 'نام')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Location', 'موقعیت')}</th>
              <th className="py-3 px-4 font-medium text-end">{t('Assigned SKUs', 'تعداد SKU')}</th>
              <th className="py-3 px-4 font-medium text-start">{t('Status', 'وضعیت')}</th>
              <th className="py-3 px-4 font-medium text-end">{t('Actions', 'عملیات')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E3E0]">
            {warehouses.map((w) => {
              const skuCount = inventory.filter((r) => r.warehouseId === w.id).length;
              return (
                <tr key={w.id}>
                  <td className="py-3 px-4 font-mono-num font-medium">{w.code}</td>
                  <td className="py-3 px-4">{w.name}</td>
                  <td className="py-3 px-4 text-[#585B60]">{w.city ? `${w.city}, ` : ''}{w.country}</td>
                  <td className="py-3 px-4 text-end font-mono-num">{num(skuCount)}</td>
                  <td className={`py-3 px-4 ${w.active ? 'text-[#135D3B]' : 'text-[#787C82]'}`}>
                    {w.active ? t('Active', 'فعال') : t('Inactive', 'غیرفعال')}
                  </td>
                  <td className="py-3 px-4 text-end whitespace-nowrap">
                    {canManageInventory && (
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setWhEditId(w.id);
                            setWhName(w.name);
                            setWhCode(w.code);
                            setWhCity(w.city ?? '');
                            setWhCountry(w.country);
                            setWhActive(w.active);
                          }}
                          className="text-[#141517] hover:text-[#C8102E]"
                        >
                          {t('Edit', 'ویرایش')}
                        </button>
                        {isAdmin && skuCount === 0 && (
                          <button type="button" disabled={busy} onClick={() => void handleDeleteWarehouse(w.id)} className="text-[#B42318]">
                            {t('Delete', 'حذف')}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {warehouses.length === 0 && (
              <tr><td colSpan={6} className="py-8 text-center text-[#787C82]">{t('No warehouses configured.', 'انباری ثبت نشده است.')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
