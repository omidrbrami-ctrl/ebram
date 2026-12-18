export type Locale = 'en' | 'fa';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'AED' | 'IRR';
export type CategoryId = 'jerseys' | 'footwear' | 'outerwear' | 'streetwear' | 'accessories';
export type ShippingMethod = 'standard' | 'express' | 'white_glove';
export type PaymentMethod =
  | 'card_test'
  | 'zarinpal_test'
  | 'wallet_pending'
  | 'bank_transfer'
  | 'cod'
  | 'store_credit';
export type PaymentStatus =
  | 'pending'
  | 'test_succeeded'
  | 'awaiting_verification'
  | 'cod_pending'
  | 'failed'
  | 'refunded'
  | 'integration_pending';
export type OrderStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancel_requested'
  | 'cancelled'
  | 'return_requested'
  | 'refunded';
export type StaffRole =
  | 'super_admin'
  | 'store_admin'
  | 'product_manager'
  | 'inventory_manager'
  | 'marketing_manager'
  | 'support_agent'
  | 'finance_operator'
  | 'analyst';

export interface ProductVariant {
  id: string;
  sku: string;
  labelEn: string;
  labelFa: string;
  colorHex: string;
  size: string;
  priceCents: number;
  defaultStock: number;
  warehouseId: string;
  imageUrl?: string;
}

export interface ProductSpec {
  labelEn: string;
  labelFa: string;
  valueEn: string;
  valueFa: string;
}

export interface Product {
  id: string;
  slug: string;
  skuPrefix?: string;
  vendorId: string;
  brand: string;
  category: CategoryId;
  collection?: string;
  titleEn: string;
  titleFa: string;
  summaryEn: string;
  summaryFa: string;
  descriptionEn: string;
  descriptionFa: string;
  basePriceCents: number;
  compareAtPriceCents?: number;
  imageUrl?: string;
  plateKey?: string;
  featured: boolean;
  isNew: boolean;
  subscriptionEligible: boolean;
  subscriptionDiscountPct: number;
  archived: boolean;
  variants: ProductVariant[];
  specs: ProductSpec[];
  highlightsEn: string[];
  highlightsFa: string[];
  materials: string[];
  warrantyMonths: number;
  returnDays: number;
  isBaseline?: boolean;
}

export interface InventoryRecord {
  sku: string;
  productId: string;
  variantId: string;
  warehouseId: string;
  availableStock: number;
  reservedStock: number;
  incomingStock: number;
  lowStockThreshold: number;
  barcode?: string;
  batchCode?: string;
  updatedAt?: unknown;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  city: string;
  country: string;
  active: boolean;
}

export interface StockMovement {
  id: string;
  sku: string;
  warehouseId: string;
  toWarehouseId?: string;
  type: 'adjustment' | 'transfer' | 'receive' | 'reserve' | 'release' | 'fulfill';
  delta: number;
  reason: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierName: string;
  warehouseId: string;
  sku: string;
  quantity: number;
  unitCostCents: number;
  status: 'draft' | 'ordered' | 'received' | 'cancelled';
  expectedDate?: string;
  createdAt?: unknown;
}

export interface Vendor {
  id: string;
  ownerUid: string;
  nameEn: string;
  nameFa: string;
  slug: string;
  city: string;
  country: string;
  bioEn: string;
  bioFa: string;
  verified: boolean;
  status: 'active' | 'pending' | 'suspended';
  commissionRatePct: number;
}

export interface VendorApplication {
  id: string;
  applicantUid: string;
  applicantEmail: string;
  studioName: string;
  country: string;
  categoryFocus?: string;
  taxIdLast4?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  variantId: string;
  sku: string;
  quantity: number;
  isSubscription?: boolean;
  subscriptionIntervalDays?: number;
}

export interface ShippingAddress {
  id?: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode: string;
  country: string;
  isDefault?: boolean;
}

export interface OrderLineItem {
  productId: string;
  variantId: string;
  sku: string;
  vendorId: string;
  titleEn: string;
  titleFa: string;
  variantLabelEn: string;
  variantLabelFa: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  imageUrl?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  items: OrderLineItem[];
  currency: Currency;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  giftWrapCents?: number;
  totalCents: number;
  couponCode?: string;
  shippingMethod: ShippingMethod;
  shippingAddress: ShippingAddress;
  paymentMethod: PaymentMethod;
  paymentIntentId?: string;
  paymentStatus: PaymentStatus;
  isTestMode: boolean;
  status: OrderStatus;
  trackingCode?: string;
  returnReason?: string;
  orderNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VendorOrder {
  id: string;
  orderId: string;
  orderNumber: string;
  vendorId: string;
  vendorOwnerUid: string;
  buyerUid: string;
  items: OrderLineItem[];
  grossCents: number;
  commissionCents: number;
  netPayoutCents: number;
  status: 'allocated' | 'packed' | 'shipped' | 'settled' | 'cancelled';
  trackingCode?: string;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  status: 'published' | 'hidden';
  createdAt?: unknown;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt?: unknown;
}

export interface Coupon {
  code: string;
  type: 'percent' | 'fixed' | 'free_shipping';
  value: number;
  minSubtotalCents: number;
  maxUses?: number;
  usedCount?: number;
  noStacking: boolean;
  active: boolean;
  visibility?: 'private' | 'public';
  allowedEmail?: string;
  startsAt?: string;
  expiresAt?: string;
  note?: string;
}

export interface Campaign {
  id: string;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  audience: string;
  discountCode?: string;
  startsAt?: string;
  endsAt?: string;
  active: boolean;
}

export interface Subscription {
  id: string;
  userId: string;
  productId: string;
  productTitle: string;
  variantLabel?: string;
  intervalDays: number;
  priceCents: number;
  status: 'active' | 'paused' | 'cancelled';
  nextBillingDate: string;
  createdAt?: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  customerEmail: string;
  customerName?: string;
  subject: string;
  category: 'order' | 'shipping' | 'returns' | 'product' | 'billing' | 'vendor' | 'other';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  orderNumber?: string;
  assignedTo?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TicketMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'customer' | 'staff';
  body: string;
  isInternal: boolean;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  role: 'customer' | 'vendor' | 'staff';
  locale: Locale;
  currency: Currency;
  loyaltyPoints: number;
  storeCreditCents: number;
  marketingOptIn?: boolean;
  twoFactorEnabled?: boolean;
  deletionRequestedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminMember {
  uid: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export type HomeSectionId =
  | 'hero'
  | 'featured'
  | 'collections'
  | 'story'
  | 'new_arrivals'
  | 'campaign'
  | 'newsletter';

export interface HomeSectionConfig {
  id: HomeSectionId;
  enabled: boolean;
  labelEn: string;
  labelFa: string;
}

export interface FaqItem {
  id: string;
  category: string;
  questionEn: string;
  questionFa: string;
  answerEn: string;
  answerFa: string;
}

export interface CmsHomepageData {
  announcementEnabled: boolean;
  announcementEn: string;
  announcementFa: string;
  announcementCode?: string;
  heroTitleEn: string;
  heroTitleFa: string;
  heroSubtitleEn: string;
  heroSubtitleFa: string;
  heroCtaEn: string;
  heroCtaFa: string;
  sections: HomeSectionConfig[];
  faqs: FaqItem[];
}

export interface QuoteLineResult extends OrderLineItem {
  inStock: boolean;
  availableStock: number;
  isSubscription: boolean;
  subscriptionDiscountCents: number;
}

export interface CartQuote {
  lines: QuoteLineResult[];
  subtotalCents: number;
  automaticDiscountCents: number;
  automaticDiscountReason: string | null;
  couponDiscountCents: number;
  couponApplied: string | null;
  couponError: string | null;
  discountCents: number;
  giftWrapCents: number;
  shippingCents: number;
  freeShippingThresholdCents: number;
  freeShippingRemainingCents: number;
  taxRate: number;
  taxCents: number;
  totalCents: number;
  currency: Currency;
  estimatedDeliveryDays: [number, number];
  hasOutOfStock: boolean;
}

export interface IntegrationStatus {
  geminiAi: boolean;
  stripe: boolean;
  zarinpal: boolean;
  paymentWebhook: boolean;
  smtp: boolean;
  sms: boolean;
}
