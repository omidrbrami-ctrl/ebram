import type {
  Campaign,
  CategoryId,
  CmsHomepageData,
  Coupon,
  Currency,
  Product,
  ShippingMethod,
  StaffRole,
  Vendor,
  Warehouse,
} from '../types/commerce.ts';

export const HERO_IMAGE_URL = '/src/assets/images/hero_arsenal_flagship_1797537141864.jpg';

export const CREATOR_INFO = {
  nameEn: 'Omidreza Ebrahimzadeh',
  nameFa: 'امیدرضا ابراهیم زاده',
  phone: '09033185559',
  phoneHref: 'tel:+989033185559',
};

export const VALID_CATEGORY_IDS: readonly CategoryId[] = [
  'jerseys',
  'footwear',
  'outerwear',
  'streetwear',
  'accessories',
] as const;

export const CURRENCY_RATES: Record<Currency, { rate: number; symbol: string; decimals: number; labelEn: string; labelFa: string }> = {
  USD: { rate: 1, symbol: '$', decimals: 2, labelEn: 'USD ($)', labelFa: 'دلار (USD)' },
  EUR: { rate: 0.92, symbol: '€', decimals: 2, labelEn: 'EUR (€)', labelFa: 'یورو (EUR)' },
  GBP: { rate: 0.79, symbol: '£', decimals: 2, labelEn: 'GBP (£)', labelFa: 'پوند (GBP)' },
  AED: { rate: 3.67, symbol: 'AED ', decimals: 2, labelEn: 'AED', labelFa: 'درهم (AED)' },
  IRR: { rate: 680000, symbol: 'ریال', decimals: 0, labelEn: 'IRR', labelFa: 'ریال ایران' },
};

export const TAX_RATES_BY_COUNTRY: Record<string, number> = {
  US: 0.0825,
  CA: 0.13,
  GB: 0.2,
  DE: 0.19,
  FR: 0.2,
  NL: 0.21,
  SE: 0.25,
  AE: 0.05,
  IR: 0.1,
  JP: 0.1,
  AU: 0.1,
};

export const SHIPPING_METHODS: Record<
  ShippingMethod,
  { baseCents: number; days: [number, number]; labelEn: string; labelFa: string; descEn: string; descFa: string }
> = {
  standard: {
    baseCents: 1400,
    days: [3, 6],
    labelEn: 'Standard Tracked Courier',
    labelFa: 'ارسال استاندارد با رهگیری',
    descEn: 'Complimentary on orders above $200 USD equivalent.',
    descFa: 'رایگان برای سفارش‌های بالای معادل ۲۰۰ دلار.',
  },
  express: {
    baseCents: 2800,
    days: [1, 3],
    labelEn: 'Express Air Priority',
    labelFa: 'ارسال سریع هوایی',
    descEn: 'Priority tracked air dispatch with signature confirmation.',
    descFa: 'ارسال هوایی اولویت‌دار با رهگیری لحظه‌ای و تحویل با امضا.',
  },
  white_glove: {
    baseCents: 4500,
    days: [1, 2],
    labelEn: 'VIP Boutique Courier',
    labelFa: 'پیک ویژه بوتیک (هم‌روز/فردا)',
    descEn: 'Scheduled garment-bag delivery with dedicated courier support.',
    descFa: 'تحویل زمان‌بندی‌شده در کاور اختصاصی لباس با پیک ویژه.',
  },
};

export const FREE_SHIPPING_THRESHOLD_CENTS = 20000; // $200 USD
export const GIFT_WRAP_CENTS = 1200; // $12 USD

export const CATEGORIES: Array<{
  id: CategoryId;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
}> = [
  {
    id: 'jerseys',
    labelEn: 'Jerseys & Kits',
    labelFa: 'پیراهن و کیت',
    descEn: 'Breathable matchday home and away silhouettes in signature crimson.',
    descFa: 'پیراهن‌های خانگی و دوم با پارچه تنفس‌پذیر در رنگ‌های شاخص قرمز و سفید.',
  },
  {
    id: 'footwear',
    labelEn: 'Footwear & Boots',
    labelFa: 'کفش و استوک',
    descEn: 'Full-grain leather runners and knit firm-ground football boots.',
    descFa: 'کتانی‌های روزمره چرم طبیعی و کفش‌های استوک حرفه‌ای فوتبال.',
  },
  {
    id: 'outerwear',
    labelEn: 'Outerwear',
    labelFa: 'کاپشن و گرمکن',
    descEn: 'Structured anthem track jackets built for matchday and city transit.',
    descFa: 'کاپشن‌ها و گرمکن‌های آنتم خوش‌فرم برای روز مسابقه و استایل شهری.',
  },
  {
    id: 'streetwear',
    labelEn: 'Streetwear & Tops',
    labelFa: 'استریت‌ویر و هودی',
    descEn: 'Heavyweight brushed fleece hoodies and tailored tapered track trousers.',
    descFa: 'هودی‌های سنگین‌وزن پنبه و شلوارهای اسلش فیت مدرن.',
  },
  {
    id: 'accessories',
    labelEn: 'Care & Accessories',
    labelFa: 'مراقبت و اکسسوری',
    descEn: 'Sneaker cleaning kits, cushioned crew socks, and garment essentials.',
    descFa: 'کیت مراقبت کفش، جوراب‌های ورزشی ساق‌دار و ملزومات نگهداری.',
  },
];

export const BASELINE_WAREHOUSES: Warehouse[] = [
  { id: 'wh-tehran', name: 'Tehran Flagship Vault', code: 'THR-01', city: 'Tehran', country: 'IR', active: true },
  { id: 'wh-london', name: 'North London Hub', code: 'LDN-01', city: 'London', country: 'GB', active: true },
  { id: 'wh-dubai', name: 'Dubai GCC Depot', code: 'DXB-01', city: 'Dubai', country: 'AE', active: true },
];

export const BASELINE_VENDORS: Vendor[] = [
  {
    id: 'arsenal-studio',
    ownerUid: 'platform',
    nameEn: 'Arsenal Design Studio',
    nameFa: 'استودیو طراحی آرسنال',
    slug: 'arsenal-design-studio',
    city: 'London / Tehran',
    country: 'GB',
    bioEn: 'In-house contemporary sportswear label crafting matchday jerseys, structured anthem outerwear, and heavyweight fleece essentials.',
    bioFa: 'استودیوی طراحی داخلی آرسنال؛ تولیدکننده پیراهن‌های مسابقه، گرمکن‌های آنتم و پوشاک روزمره با پارچه‌های منتخب.',
    verified: true,
    status: 'active',
    commissionRatePct: 0,
  },
  {
    id: 'holloway-footwear',
    ownerUid: 'platform',
    nameEn: 'Holloway Footwear Lab',
    nameFa: 'کارگاه کفش هالووی',
    slug: 'holloway-footwear-lab',
    city: 'Milan / London',
    country: 'GB',
    bioEn: 'Specialist footwear workshop engineering Italian-leather lifestyle runners and responsive knit firm-ground football boots.',
    bioFa: 'کارگاه تخصصی تولید کفش؛ سازنده کتانی‌های چرمی لوکس و استوک‌های سبک فوتبال با زیره واکنش‌گر.',
    verified: true,
    status: 'active',
    commissionRatePct: 12,
  },
];

export const BASELINE_PRODUCTS: Product[] = [
  {
    id: 'ars-j01-home-jersey',
    slug: 'ars-j01-home-jersey',
    skuPrefix: 'ARS-J01',
    vendorId: 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'jerseys',
    collection: 'Matchday 26',
    titleEn: 'H-01 Matchday Home Jersey',
    titleFa: 'پیراهن خانگی آرسنال H-01',
    summaryEn: 'Deep crimson jacquard torso with crisp white raglan sleeves and breathable knit collar.',
    summaryFa: 'تنه قرمز ژاکارد عمیق با آستین‌های سفید رگلان و یقه کشباف تنفس‌پذیر.',
    descriptionEn:
      'Cut in an athletic-tailored silhouette, the H-01 Home Jersey pairs a moisture-wicking micro-jacquard crimson body with clean white sleeves and understated ribbed trim. Engineered for 90-minute airflow on the pitch and effortless layering off it.',
    descriptionFa:
      'با برش دقیق ورزشی-مدرن؛ پیراهن خانگی H-01 ترکیبی از پارچه میکروژاکارد قرمز با قابلیت جذب رطوبت، آستین‌های سفید یکدست و نوارهای کشباف ظریف است. ایده‌آل برای تهویه کامل در زمین بازی و استایل شیک روزمره.',
    basePriceCents: 11000,
    compareAtPriceCents: 12500,
    imageUrl: '/src/assets/images/arsenal_home_jersey_1797537142800.jpg',
    plateKey: 'jersey',
    featured: true,
    isNew: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 'j01-s', sku: 'ARS-J01-S', labelEn: 'Crimson / White · S', labelFa: 'قرمز و سفید · S', colorHex: '#C8102E', size: 'S', priceCents: 11000, defaultStock: 16, warehouseId: 'wh-tehran' },
      { id: 'j01-m', sku: 'ARS-J01-M', labelEn: 'Crimson / White · M', labelFa: 'قرمز و سفید · M', colorHex: '#C8102E', size: 'M', priceCents: 11000, defaultStock: 24, warehouseId: 'wh-tehran' },
      { id: 'j01-l', sku: 'ARS-J01-L', labelEn: 'Crimson / White · L', labelFa: 'قرمز و سفید · L', colorHex: '#C8102E', size: 'L', priceCents: 11000, defaultStock: 20, warehouseId: 'wh-london' },
      { id: 'j01-xl', sku: 'ARS-J01-XL', labelEn: 'Crimson / White · XL', labelFa: 'قرمز و سفید · XL', colorHex: '#C8102E', size: 'XL', priceCents: 11000, defaultStock: 12, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Fabric', labelFa: 'جنس پارچه', valueEn: '100% Recycled Micro-Jacquard Poly (145 GSM)', valueFa: '۱۰۰٪ پلی‌استر میکروژاکارد تنفس‌پذیر (۱۴۵ گرم)' },
      { labelEn: 'Fit', labelFa: 'قواره', valueEn: 'Athletic Tailored (true to size)', valueFa: 'اسلیم استاندارد (مطابق سایز)' },
      { labelEn: 'Collar', labelFa: 'یقه', valueEn: 'Flat-knit ribbed crew neck', valueFa: 'یقه گرد کشباف باثبات' },
      { labelEn: 'Ventilation', labelFa: 'تهویه', valueEn: 'Laser-knit underarm & side mesh panels', valueFa: 'پنل‌های مش تنفس‌پذیر در پهلو و زیربغل' },
      { labelEn: 'Care', labelFa: 'شست‌وشو', valueEn: 'Cold wash 30°C · Do not tumble dry', valueFa: 'شست‌وشوی سرد ۳۰ درجه · بدون خشک‌کن' },
    ],
    highlightsEn: [
      'Lightweight 145 GSM moisture-wicking micro-jacquard knit',
      'Clean architectural seam work with zero-chafe interior taping',
      'Structured ribbed cuffs hold shape after repeated washes',
      '30-day complimentary size exchange on unworn garments',
    ],
    highlightsFa: [
      'پارچه سبک ۱۴۵ گرمی با گردش هوای بالا و خشک‌شوندگی سریع',
      'دوخت تمیز و بدون اصطکاک در بخش‌های داخلی',
      'سرآستین و یقه کشباف مقاوم در برابر تغییر فرم پس از شست‌وشو',
      'امکان تعویض سایز تا ۳۰ روز برای لباس‌های استفاده‌نشده',
    ],
    materials: ['Technical Knit', 'Polyester'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-f01-highbury-runner',
    slug: 'ars-f01-highbury-runner',
    skuPrefix: 'ARS-F01',
    vendorId: 'holloway-footwear',
    brand: 'Holloway Lab',
    category: 'footwear',
    collection: 'Highbury Footwear',
    titleEn: 'F-01 Highbury Leather Runner',
    titleFa: 'کتانی چرمی هایبوری F-01',
    summaryEn: 'Sculpted white full-grain leather runner with subtle crimson heel detail and dual-density sole.',
    summaryFa: 'کتانی مدرن از چرم طبیعی سفید با جزئیات ظریف قرمز در پاشنه و زیره دوگانه راحت.',
    descriptionEn:
      'Designed as an everyday luxury sneaker rooted in North London heritage. The F-01 combines supple matte white calfskin panels, tonal suede overlays, and a crisp crimson accent set on a lightweight dual-density EVA and gum-rubber outsole.',
    descriptionFa:
      'طراحی‌شده به‌عنوان یک کتانی لوکس روزمره با الهام از اصالت شمال لندن. مدل F-01 ترکیبی از چرم طبیعی مات سفید، لایه‌های جیر هم‌رنگ و جزئیات قرمز ظریف است که روی زیره سبک EVA و لاستیک مقاوم قرار گرفته است.',
    basePriceCents: 19500,
    compareAtPriceCents: 22000,
    imageUrl: '/src/assets/images/arsenal_runner_sneaker_1797537142308.jpg',
    plateKey: 'sneaker',
    featured: true,
    isNew: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 'f01-40', sku: 'ARS-F01-40', labelEn: 'Chalk / Crimson · EU 40', labelFa: 'سفید و قرمز · ۴۰', colorHex: '#F3F2EE', size: 'EU 40', priceCents: 19500, defaultStock: 8, warehouseId: 'wh-tehran' },
      { id: 'f01-41', sku: 'ARS-F01-41', labelEn: 'Chalk / Crimson · EU 41', labelFa: 'سفید و قرمز · ۴۱', colorHex: '#F3F2EE', size: 'EU 41', priceCents: 19500, defaultStock: 12, warehouseId: 'wh-tehran' },
      { id: 'f01-42', sku: 'ARS-F01-42', labelEn: 'Chalk / Crimson · EU 42', labelFa: 'سفید و قرمز · ۴۲', colorHex: '#F3F2EE', size: 'EU 42', priceCents: 19500, defaultStock: 14, warehouseId: 'wh-london' },
      { id: 'f01-43', sku: 'ARS-F01-43', labelEn: 'Chalk / Crimson · EU 43', labelFa: 'سفید و قرمز · ۴۳', colorHex: '#F3F2EE', size: 'EU 43', priceCents: 19500, defaultStock: 10, warehouseId: 'wh-london' },
      { id: 'f01-44', sku: 'ARS-F01-44', labelEn: 'Chalk / Crimson · EU 44', labelFa: 'سفید و قرمز · ۴۴', colorHex: '#F3F2EE', size: 'EU 44', priceCents: 19500, defaultStock: 6, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Upper', labelFa: 'رویه', valueEn: 'Full-Grain Calfskin Leather & Suede', valueFa: 'چرم طبیعی گاوی و جیر لطیف' },
      { labelEn: 'Lining', labelFa: 'آستر', valueEn: 'Breathable soft-leather heel & mesh forefoot', valueFa: 'آستر چرمی نرم در پاشنه و مش تنفس‌پذیر' },
      { labelEn: 'Midsole', labelFa: 'میان‌زیره', valueEn: 'Dual-density responsive EVA cushioning', valueFa: 'فوم EVA دوگانه با جذب ضربه بالا' },
      { labelEn: 'Outsole', labelFa: 'زیره', valueEn: 'High-abrasion sculpted rubber tread', valueFa: 'لاستیک مقاوم ضدسایش و ضدلغزش' },
      { labelEn: 'Weight (EU 42)', labelFa: 'وزن (سایز ۴۲)', valueEn: '340 g per shoe', valueFa: '۳۴۰ گرم برای هر لنگه' },
    ],
    highlightsEn: [
      'Premium full-grain matte leather with subtle crimson piping',
      'Removable anatomical cushioned insole for all-day walking',
      'Includes spare tonal waxed cotton laces and dust bag',
      'True to standard EU sizing — half sizes should size up',
    ],
    highlightsFa: [
      'چرم طبیعی مات درجه یک با خط‌دوزی ظریف قرمز',
      'کفی طبی قابل تعویض برای پیاده‌روی طولانی‌مدت',
      'همراه با یک جفت بند کتان موم‌زده اضافه و کیسه محافظ کفش',
      'مطابق سایزبندی استاندارد اروپایی (EU)',
    ],
    materials: ['Leather', 'Suede'],
    warrantyMonths: 18,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-o01-anthem-jacket',
    slug: 'ars-o01-anthem-jacket',
    skuPrefix: 'ARS-O01',
    vendorId: 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'outerwear',
    collection: 'Matchday 26',
    titleEn: 'O-01 Obsidian Anthem Jacket',
    titleFa: 'کاپشن آنتم مشکی O-01',
    summaryEn: 'Matte obsidian structured track jacket with crisp crimson-gold piping and concealed zip pockets.',
    summaryFa: 'کاپشن گرمکن مشکی مات با نوارهای ظریف قرمز و طلایی و جیب‌های زیپ‌دار مخفی.',
    descriptionEn:
      'Built for cool stadium evenings and clean urban layering. The O-01 features a double-knit water-repellent technical shell, tall structured stand collar, brushed matte-black two-way zipper, and precision crimson piping along the sleeves.',
    descriptionFa:
      'مناسب عصرهای خنک استادیوم و استایل لایه‌ای شهری. کاپشن O-01 از پارچه فنی دولایه مقاوم در برابر نم ساخته شده و دارای یقه ایستاده خوش‌فرم، زیپ دوسویه مشکی مات و نوارکاری دقیق قرمز روی آستین‌هاست.',
    basePriceCents: 16500,
    imageUrl: '/src/assets/images/arsenal_track_jacket_1797537143057.jpg',
    plateKey: 'jacket',
    featured: true,
    isNew: false,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 'o01-s', sku: 'ARS-O01-S', labelEn: 'Obsidian / Crimson · S', labelFa: 'مشکی و قرمز · S', colorHex: '#15171B', size: 'S', priceCents: 16500, defaultStock: 10, warehouseId: 'wh-tehran' },
      { id: 'o01-m', sku: 'ARS-O01-M', labelEn: 'Obsidian / Crimson · M', labelFa: 'مشکی و قرمز · M', colorHex: '#15171B', size: 'M', priceCents: 16500, defaultStock: 18, warehouseId: 'wh-tehran' },
      { id: 'o01-l', sku: 'ARS-O01-L', labelEn: 'Obsidian / Crimson · L', labelFa: 'مشکی و قرمز · L', colorHex: '#15171B', size: 'L', priceCents: 16500, defaultStock: 15, warehouseId: 'wh-london' },
      { id: 'o01-xl', sku: 'ARS-O01-XL', labelEn: 'Obsidian / Crimson · XL', labelFa: 'مشکی و قرمز · XL', colorHex: '#15171B', size: 'XL', priceCents: 16500, defaultStock: 9, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Shell', labelFa: 'رویه', valueEn: 'Water-repellent Double-Knit Nylon/Poly (280 GSM)', valueFa: 'پارچه فنی دولایه ضدنم (۲۸۰ گرم)' },
      { labelEn: 'Closure', labelFa: 'زیپ', valueEn: 'Matte anodized two-way YKK zipper', valueFa: 'زیپ دوسویه فلزی YKK مشکی مات' },
      { labelEn: 'Pockets', labelFa: 'جیب‌ها', valueEn: '2 concealed zippered side pockets + 1 inner pocket', valueFa: '۲ جیب کناری زیپ‌دار مخفی + ۱ جیب داخلی' },
      { labelEn: 'Fit', labelFa: 'قواره', valueEn: 'Regular structured (easy over hoodie or jersey)', valueFa: 'نرمال خوش‌فرم (مناسب روی پیراهن یا هودی)' },
    ],
    highlightsEn: [
      'Matte water-repellent technical weave resists light rain',
      'Two-way YKK metal zipper for adjustable styling',
      'Minimalist crimson and warm gold sleeve piping',
      'Zippered security pockets for phone and essentials',
    ],
    highlightsFa: [
      'بافت فنی مات مقاوم در برابر بارش ملایم و باد',
      'زیپ دوسویه باکیفیت YKK برای تنظیم دلخواه فرم',
      'جزئیات خطی ظریف قرمز و طلایی روی آستین',
      'جیب‌های زیپ‌دار ایمن برای گوشی و وسایل ضروری',
    ],
    materials: ['Technical Knit', 'Nylon'],
    warrantyMonths: 18,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-f02-cannon-boot',
    slug: 'ars-f02-cannon-boot',
    skuPrefix: 'ARS-F02',
    vendorId: 'holloway-footwear',
    brand: 'Holloway Lab',
    category: 'footwear',
    collection: 'Matchday 26',
    titleEn: 'F-02 Cannon Knit FG Boot',
    titleFa: 'کفش استوک فوتبال کنون F-02',
    summaryEn: 'Featherweight engineered-knit firm-ground football boot in crimson, white, and carbon-gold.',
    summaryFa: 'کفش استوک حرفه‌ای فوتبال با رویه بافت فوق‌سبک در ترکیب قرمز، سفید و زیره کربن-طلایی.',
    descriptionEn:
      'Engineered for explosive acceleration and crisp first-touch control. The F-02 wraps the foot in a 3D-textured knit upper with an adaptive ankle collar and a responsive split-soleplate fitted with conical and bladed FG studs.',
    descriptionFa:
      'طراحی‌شده برای شتاب انفجاری و کنترل دقیق توپ. استوک F-02 پا را درون رویه‌ای بافت‌دار سه‌بعدی با جوراب مچ‌پای منعطف دربر می‌گیرد و با کفی دوتکه واکنش‌گر و میخ‌های ترکیبی FG چسبندگی فوق‌العاده‌ای روی چمن طبیعی ایجاد می‌کند.',
    basePriceCents: 24000,
    compareAtPriceCents: 26500,
    imageUrl: '/src/assets/images/arsenal_football_boot_1797537143993.jpg',
    plateKey: 'boot',
    featured: true,
    isNew: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 'f02-40', sku: 'ARS-F02-40', labelEn: 'Crimson / Obsidian · EU 40', labelFa: 'قرمز و مشکی · ۴۰', colorHex: '#C8102E', size: 'EU 40', priceCents: 24000, defaultStock: 5, warehouseId: 'wh-tehran' },
      { id: 'f02-41', sku: 'ARS-F02-41', labelEn: 'Crimson / Obsidian · EU 41', labelFa: 'قرمز و مشکی · ۴۱', colorHex: '#C8102E', size: 'EU 41', priceCents: 24000, defaultStock: 9, warehouseId: 'wh-tehran' },
      { id: 'f02-42', sku: 'ARS-F02-42', labelEn: 'Crimson / Obsidian · EU 42', labelFa: 'قرمز و مشکی · ۴۲', colorHex: '#C8102E', size: 'EU 42', priceCents: 24000, defaultStock: 11, warehouseId: 'wh-london' },
      { id: 'f02-43', sku: 'ARS-F02-43', labelEn: 'Crimson / Obsidian · EU 43', labelFa: 'قرمز و مشکی · ۴۳', colorHex: '#C8102E', size: 'EU 43', priceCents: 24000, defaultStock: 8, warehouseId: 'wh-london' },
      { id: 'f02-44', sku: 'ARS-F02-44', labelEn: 'Crimson / Obsidian · EU 44', labelFa: 'قرمز و مشکی · ۴۴', colorHex: '#C8102E', size: 'EU 44', priceCents: 24000, defaultStock: 4, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Surface', labelFa: 'نوع زمین', valueEn: 'Firm Ground (FG) Natural Grass', valueFa: 'چمن طبیعی خشک و مرطوب (FG)' },
      { labelEn: 'Upper', labelFa: 'رویه', valueEn: '3D-Textured Engineered Knit + Grip Film', valueFa: 'بافت مهندسی‌شده سه‌بعدی با پوشش گریپ' },
      { labelEn: 'Soleplate', labelFa: 'صفحه زیره', valueEn: 'Dual-zone Pebax speed plate', valueFa: 'زیره سرعتی دوتکه Pebax فوق‌سبک' },
      { labelEn: 'Weight (EU 42)', labelFa: 'وزن (سایز ۴۲)', valueEn: '198 g per boot', valueFa: '۱۹۸ گرم برای هر لنگه' },
    ],
    highlightsEn: [
      'Sub-200g speed construction for agile directional cuts',
      'Micro-grip coated knit upper for wet and dry ball control',
      'Internal suede heel lockdown minimizes slippage',
      'Ships with ventilated Arsenal mesh boot sack',
    ],
    highlightsFa: [
      'وزن زیر ۲۰۰ گرم برای تغییر مسیر سریع و چابکی بالا',
      'پوشش میکروگریپ روی رویه برای کنترل دقیق توپ در شرایط خشک و مرطوب',
      'قفل داخلی پاشنه با آستر جیر جهت جلوگیری از لغزش پا',
      'همراه با کیف مشبک اختصاصی حمل استوک',
    ],
    materials: ['Technical Knit', 'Carbon Composite'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-s01-burgundy-hoodie',
    slug: 'ars-s01-burgundy-hoodie',
    skuPrefix: 'ARS-S01',
    vendorId: 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'streetwear',
    collection: 'Highbury Terrace',
    titleEn: 'S-01 Heavyweight Fleece Hoodie',
    titleFa: 'هودی اورسایز زرشکی S-01',
    summaryEn: '480 GSM combed organic cotton fleece in deep Highbury burgundy with dropped shoulders.',
    summaryFa: 'دورس سنگین ۴۸۰ گرمی پنبه ارگانیک به رنگ زرشکی عمیق هایبوری با سرشانه افتاده.',
    descriptionEn:
      'Cut in a relaxed architectural boxy silhouette, the S-01 hoodie is milled from 480 GSM loopback organic cotton fleece inspired by classic Highbury redcurrant. Features a double-lined drawcord-free hood, structured rib cuffs, and crisp garment-dyed depth.',
    descriptionFa:
      'با برش باکسی و راحت؛ هودی S-01 از دورس سنگین ۴۸۰ گرمی پنبه ارگانیک الهام‌گرفته از رنگ زرشکی کلاسیک هایبوری تولید شده است. کلاه دولایه بدون بند، کشباف‌های محکم و رنگ‌رزی یکدست، ایستایی فوق‌العاده‌ای به آن می‌بخشد.',
    basePriceCents: 13500,
    imageUrl: '/src/assets/images/arsenal_hoodie_heavy_1797537142857.jpg',
    plateKey: 'hoodie',
    featured: true,
    isNew: false,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 's01-s', sku: 'ARS-S01-S', labelEn: 'Redcurrant · S', labelFa: 'زرشکی · S', colorHex: '#6E1423', size: 'S', priceCents: 13500, defaultStock: 14, warehouseId: 'wh-tehran' },
      { id: 's01-m', sku: 'ARS-S01-M', labelEn: 'Redcurrant · M', labelFa: 'زرشکی · M', colorHex: '#6E1423', size: 'M', priceCents: 13500, defaultStock: 22, warehouseId: 'wh-tehran' },
      { id: 's01-l', sku: 'ARS-S01-L', labelEn: 'Redcurrant · L', labelFa: 'زرشکی · L', colorHex: '#6E1423', size: 'L', priceCents: 13500, defaultStock: 19, warehouseId: 'wh-london' },
      { id: 's01-xl', sku: 'ARS-S01-XL', labelEn: 'Redcurrant · XL', labelFa: 'زرشکی · XL', colorHex: '#6E1423', size: 'XL', priceCents: 13500, defaultStock: 11, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Fabric', labelFa: 'جنس پارچه', valueEn: '100% Organic Combed Cotton (480 GSM)', valueFa: '۱۰۰٪ پنبه ارگانیک شانه‌شده (۴۸۰ گرم)' },
      { labelEn: 'Fit', labelFa: 'قواره', valueEn: 'Relaxed Boxy / Dropped Shoulder', valueFa: 'آزاد و اورسایز / سرشانه افتاده' },
      { labelEn: 'Hood', labelFa: 'کلاه', valueEn: 'Self-standing double-lined (no drawcord)', valueFa: 'دولایه ایستاده بدون بند' },
      { labelEn: 'Dye', labelFa: 'رنگ‌رزی', valueEn: 'Pre-shrunk garment-dyed redcurrant', valueFa: 'رنگ‌رزی صنعتی با آب‌رفت کنترل‌شده' },
    ],
    highlightsEn: [
      'Substantial 480 GSM organic cotton fleece with zero-pill finish',
      'Clean drawcord-free double-lined hood holds crisp structure',
      'Pre-shrunk and enzyme-washed for immediate softness',
      'Deep kangaroo pocket with reinforced bar-tack stitching',
    ],
    highlightsFa: [
      'دورس سنگین ۴۸۰ گرمی ضدپرز از پنبه خالص',
      'کلاه دولایه خوش‌فرم بدون بند برای ظاهری مینیمال',
      'شست‌وشوی آنزیمی و بدون آب‌رفت پس از شست‌وشو',
      'جیب کانگورویی جادار با دوخت تقویتی',
    ],
    materials: ['Organic Cotton'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-j02-away-kit',
    slug: 'ars-j02-away-kit',
    skuPrefix: 'ARS-J02',
    vendorId: 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'jerseys',
    collection: 'Matchday 26',
    titleEn: 'J-02 Obsidian Away Knit Jersey',
    titleFa: 'پیراهن دوم مشکی استودیویی J-02',
    summaryEn: 'Stealth obsidian away jersey accented with warm champagne-gold collar and cuff detailing.',
    summaryFa: 'پیراهن دوم مشکی با نوارکاری ظریف طلایی در یقه و سرآستین، برگرفته از کلکسیون فلگ‌شیپ.',
    descriptionEn:
      'Featured inside the Arsenal flagship gallery, the J-02 Away Jersey brings understated night-match elegance to an ultralight breathable jersey. Finished with subtle tonal striping and matte gold trim on a deep obsidian base.',
    descriptionFa:
      'معرفی‌شده در گالری مرکزی آرسنال؛ پیراهن دوم J-02 وقار بازی‌های شبانه را در قالب یک پیراهن فوق‌سبک و تنفس‌پذیر ارائه می‌دهد. خطوط بافت ظریف هم‌رنگ و جزئیات طلایی مات روی زمینه مشکی عمیق، آن را برای استایل شهری نیز بی‌رقیب می‌کند.',
    basePriceCents: 11500,
    imageUrl: '/src/assets/images/hero_arsenal_flagship_1797537141864.jpg',
    plateKey: 'away_kit',
    featured: true,
    isNew: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 'j02-s', sku: 'ARS-J02-S', labelEn: 'Obsidian / Gold · S', labelFa: 'مشکی و طلایی · S', colorHex: '#181A1F', size: 'S', priceCents: 11500, defaultStock: 11, warehouseId: 'wh-tehran' },
      { id: 'j02-m', sku: 'ARS-J02-M', labelEn: 'Obsidian / Gold · M', labelFa: 'مشکی و طلایی · M', colorHex: '#181A1F', size: 'M', priceCents: 11500, defaultStock: 16, warehouseId: 'wh-london' },
      { id: 'j02-l', sku: 'ARS-J02-L', labelEn: 'Obsidian / Gold · L', labelFa: 'مشکی و طلایی · L', colorHex: '#181A1F', size: 'L', priceCents: 11500, defaultStock: 14, warehouseId: 'wh-london' },
      { id: 'j02-xl', sku: 'ARS-J02-XL', labelEn: 'Obsidian / Gold · XL', labelFa: 'مشکی و طلایی · XL', colorHex: '#181A1F', size: 'XL', priceCents: 11500, defaultStock: 8, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Fabric', labelFa: 'جنس پارچه', valueEn: '100% Recycled Piqué Mesh (150 GSM)', valueFa: '۱۰۰٪ مش پیکه تنفس‌پذیر (۱۵۰ گرم)' },
      { labelEn: 'Fit', labelFa: 'قواره', valueEn: 'Athletic Tailored (true to size)', valueFa: 'اسلیم استاندارد' },
      { labelEn: 'Trim', labelFa: 'جزئیات', valueEn: 'Matte champagne-gold flat-knit rib', valueFa: 'کشباف طلایی مات در یقه و سرآستین' },
    ],
    highlightsEn: [
      'Deep obsidian tonal knit with muted gold trim',
      'Quick-dry moisture management for match or travel',
      'Slightly dropped curved hem for clean drape',
    ],
    highlightsFa: [
      'بافت مشکی عمیق با جزئیات طلایی مات و شیک',
      'خشک‌شوندگی سریع برای تمرین و استفاده روزانه',
      'لبه پایین منحنی برای ایستایی مرتب روی شلوار',
    ],
    materials: ['Technical Knit', 'Polyester'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-s02-tapered-trouser',
    slug: 'ars-s02-tapered-trouser',
    skuPrefix: 'ARS-S02',
    vendorId: 'arsenal-studio',
    brand: 'Arsenal Studio',
    category: 'streetwear',
    collection: 'Highbury Terrace',
    titleEn: 'S-02 Tailored Track Trouser',
    titleFa: 'شلوار اسلش فیت آرسنال S-02',
    summaryEn: 'Clean tapered technical track trouser with stitched front pintuck and concealed ankle zips.',
    summaryFa: 'شلوار اسلش فنی با قواره فیت، خط اتوی دوخته‌شده و زیپ مخفی در دمپا.',
    descriptionEn:
      'Designed to pair directly with the O-01 Anthem Jacket and F-01 Highbury Runner. The S-02 replaces loose sweatpants with a sharp tailored leg, permanent stitched front crease, internal drawcord waistband, and matte ankle zippers.',
    descriptionFa:
      'طراحی‌شده برای ست شدن دقیق با کاپشن O-01 و کتانی F-01. شلوار S-02 با ساق خوش‌فرم و مخروطی، خط اتوی ظریف دوخته‌شده، کمر کشی با بند داخلی و زیپ‌های مخفی دمپا، راحتی ورزشی را با ظاهر مرتب شهری ترکیب می‌کند.',
    basePriceCents: 9800,
    plateKey: 'trouser',
    featured: false,
    isNew: true,
    subscriptionEligible: false,
    subscriptionDiscountPct: 0,
    archived: false,
    variants: [
      { id: 's02-s', sku: 'ARS-S02-S', labelEn: 'Obsidian · S', labelFa: 'مشکی · S', colorHex: '#1C1E22', size: 'S', priceCents: 9800, defaultStock: 15, warehouseId: 'wh-tehran' },
      { id: 's02-m', sku: 'ARS-S02-M', labelEn: 'Obsidian · M', labelFa: 'مشکی · M', colorHex: '#1C1E22', size: 'M', priceCents: 9800, defaultStock: 20, warehouseId: 'wh-tehran' },
      { id: 's02-l', sku: 'ARS-S02-L', labelEn: 'Obsidian · L', labelFa: 'مشکی · L', colorHex: '#1C1E22', size: 'L', priceCents: 9800, defaultStock: 18, warehouseId: 'wh-london' },
      { id: 's02-xl', sku: 'ARS-S02-XL', labelEn: 'Obsidian · XL', labelFa: 'مشکی · XL', colorHex: '#1C1E22', size: 'XL', priceCents: 9800, defaultStock: 10, warehouseId: 'wh-dubai' },
    ],
    specs: [
      { labelEn: 'Fabric', labelFa: 'جنس پارچه', valueEn: 'Stretch Interlock Knit (290 GSM)', valueFa: 'اینترلاک کشی مقاوم (۲۹۰ گرم)' },
      { labelEn: 'Fit', labelFa: 'قواره', valueEn: 'Slim Tapered', valueFa: 'فیت مخروطی (Tapered)' },
      { labelEn: 'Ankle', labelFa: 'دمپا', valueEn: 'Concealed 18 cm matte zipper', valueFa: 'زیپ مخفی ۱۸ سانتی‌متری مات' },
    ],
    highlightsEn: [
      'Matched fabric shade with O-01 Obsidian Anthem Jacket',
      'Concealed ankle zips allow easy wear over runners or boots',
      'Two zippered side pockets plus single welt rear pocket',
    ],
    highlightsFa: [
      'هم‌رنگ و هم‌جنس با کاپشن آنتم O-01 برای ست کامل',
      'زیپ مخفی دمپا برای پوشیدن آسان روی کتانی و استوک',
      'دو جیب کناری زیپ‌دار و یک جیب پشتی مرتب',
    ],
    materials: ['Technical Knit', 'Organic Cotton'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
  {
    id: 'ars-a01-sneaker-care-kit',
    slug: 'ars-a01-sneaker-care-kit',
    skuPrefix: 'ARS-A01',
    vendorId: 'holloway-footwear',
    brand: 'Holloway Lab',
    category: 'accessories',
    collection: 'Highbury Footwear',
    titleEn: 'A-01 Footwear Care & Crew Pack',
    titleFa: 'کیت مراقبت کفش و جوراب ورزشی A-01',
    summaryEn: 'Biodegradable leather & suede cleaner foam, beechwood brush, and 2-pack ribbed crew socks.',
    summaryFa: 'فوم تمیزکننده چرم و جیر، برس چوب راش و پک دوجفتی جوراب ورزشی ساق‌دار.',
    descriptionEn:
      'Keep white leather runners and knit football boots match-ready. Includes 150 ml plant-based cleansing foam safe for leather, suede, and engineered knit, a soft-bristle beechwood brush, microfiber cloth, and two pairs of cushioned combed-cotton crew socks.',
    descriptionFa:
      'برای نو نگه داشتن کتانی‌های چرم سفید و استوک‌های بافت. شامل ۱۵۰ میلی‌لیتر فوم شوینده گیاهی مناسب چرم، جیر و بافت، برس چوب راش با الیاف نرم، دستمال میکروفایبر و دو جفت جوراب ورزشی پنبه‌ای با کفی نرم.',
    basePriceCents: 3800,
    plateKey: 'care_kit',
    featured: false,
    isNew: true,
    subscriptionEligible: true,
    subscriptionDiscountPct: 15,
    archived: false,
    variants: [
      { id: 'a01-full', sku: 'ARS-A01-FULL', labelEn: 'Complete Kit + 2-Pack Socks', labelFa: 'کیت کامل + ۲ جفت جوراب', colorHex: '#141517', size: 'EU 40–45', priceCents: 3800, defaultStock: 45, warehouseId: 'wh-tehran' },
      { id: 'a01-refill', sku: 'ARS-A01-RFL', labelEn: 'Cleaner Foam Refill', labelFa: 'شارژ مجدد فوم و دستمال', colorHex: '#C8102E', size: 'Refill', priceCents: 2400, defaultStock: 60, warehouseId: 'wh-london' },
    ],
    specs: [
      { labelEn: 'Cleaner', labelFa: 'شوینده', valueEn: '150 ml plant-based neutral-pH foam', valueFa: '۱۵۰ میلی‌لیتر فوم گیاهی با pH خنثی' },
      { labelEn: 'Brush', labelFa: 'برس', valueEn: 'Oiled beechwood with soft hog-free bristles', valueFa: 'چوب راش با الیاف نرم ضدخش' },
      { labelEn: 'Socks (Complete)', labelFa: 'جوراب (پک کامل)', valueEn: '2 pairs · 82% combed cotton (White & Black)', valueFa: '۲ جفت · ۸۲٪ پنبه شانه‌شده (سفید و مشکی)' },
    ],
    highlightsEn: [
      'Save 15% with 60- or 90-day recurring refill subscription',
      'Safe on full-grain calfskin, suede, EVA soles, and knit boots',
      'Cushioned footbed and arch support on included crew socks',
    ],
    highlightsFa: [
      '۱۵٪ تخفیف در اشتراک ارسال دوره‌ای هر ۶۰ یا ۹۰ روز',
      'ایمن برای چرم طبیعی، جیر، زیره EVA و استوک‌های بافت',
      'جوراب‌های ساق‌دار با کفی ضربه‌گیر و کشباف مقاوم',
    ],
    materials: ['Organic Cotton', 'Wood'],
    warrantyMonths: 12,
    returnDays: 30,
    isBaseline: true,
  },
];

export const BASELINE_COUPONS: Coupon[] = [
  {
    code: 'ARSENAL10',
    type: 'percent',
    value: 10,
    minSubtotalCents: 10000,
    maxUses: 500,
    usedCount: 0,
    noStacking: true,
    active: true,
  },
  {
    code: 'GUNNERS30',
    type: 'fixed',
    value: 3000,
    minSubtotalCents: 25000,
    maxUses: 250,
    usedCount: 0,
    noStacking: true,
    active: true,
  },
  {
    code: 'FREESHIP',
    type: 'free_shipping',
    value: 0,
    minSubtotalCents: 8000,
    maxUses: 1000,
    usedCount: 0,
    noStacking: false,
    active: true,
  },
];

export const BASELINE_CAMPAIGNS: Campaign[] = [
  {
    id: 'matchday-26-drop',
    titleEn: 'MATCHDAY 26 COLLECTION',
    titleFa: 'کلکسیون جدید فصل ۲۶ آرسنال',
    subtitleEn: 'Enjoy 10% off orders above $100 with code ARSENAL10 — plus $30 off above $250 with GUNNERS30.',
    subtitleFa: '۱۰٪ تخفیف برای سفارش‌های بالای معادل ۱۰۰ دلار با کد ARSENAL10 و ۳۰ دلار تخفیف بالای ۲۵۰ دلار با کد GUNNERS30.',
    audience: 'All customers',
    discountCode: 'ARSENAL10',
    active: true,
  },
];

export const DEFAULT_CMS_DATA: CmsHomepageData = {
  announcementEnabled: true,
  announcementEn: 'Free tracked shipping above $200 · Use code ARSENAL10 for 10% off',
  announcementFa: 'ارسال استاندارد رایگان برای سفارش‌های بالای ۲۰۰ دلار · ۱۰٪ تخفیف با کد ARSENAL10',
  heroTitleEn: 'MODERN ARSENAL APPAREL & FOOTWEAR.',
  heroTitleFa: 'پوشاک و کفش مدرن آرسنال.',
  heroSubtitleEn:
    'Tailored matchday jerseys, full-grain leather runners, engineered football boots, and heavyweight fleece essentials — crafted in signature crimson, white, and obsidian.',
  heroSubtitleFa:
    'پیراهن‌های خانگی و دوم، کتانی‌های چرمی لوکس، استوک‌های فوتبال و هودی‌های سنگین‌وزن — طراحی‌شده در رنگ‌های شاخص قرمز، سفید و مشکی مات.',
  heroCtaEn: 'Shop Collection',
  heroCtaFa: 'مشاهده کلکسیون',
  sections: [
    { id: 'hero', enabled: true, labelEn: 'Editorial Hero', labelFa: 'بخش اصلی (هیرو)' },
    { id: 'featured', enabled: true, labelEn: 'Featured Drop', labelFa: 'محصولات برگزیده' },
    { id: 'campaign', enabled: true, labelEn: 'Active Campaign Banner', labelFa: 'بنر کمپین فعال' },
    { id: 'collections', enabled: true, labelEn: 'Shop by Category', labelFa: 'خرید بر اساس دسته‌بندی' },
    { id: 'story', enabled: true, labelEn: 'Craft & Studios', labelFa: 'اصالت طراحی و کارگاه‌ها' },
    { id: 'new_arrivals', enabled: false, labelEn: 'New Arrivals', labelFa: 'جدیدترین محصولات' },
    { id: 'newsletter', enabled: true, labelEn: 'Drop Alerts & Newsletter', labelFa: 'عضویت در خبرنامه' },
  ],
  faqs: [
    {
      id: 'faq-sizing',
      category: 'product',
      questionEn: 'How do Arsenal jerseys, hoodies, and footwear fit?',
      questionFa: 'قواره پیراهن‌ها، هودی‌ها و کفش‌های آرسنال چگونه است؟',
      answerEn:
        'Jerseys (H-01, J-02) follow an athletic tailored fit — take your usual size, or size up for a looser drape. The S-01 Hoodie is intentionally relaxed and boxy. Footwear (F-01 Runner, F-02 Boot) follows standard EU sizing (40–44); a full size guide sits directly on every product page.',
      answerFa:
        'پیراهن‌ها (H-01 و J-02) قواره ورزشی استاندارد دارند؛ اگر استایل آزادتر می‌پسندید یک سایز بزرگ‌تر انتخاب کنید. هودی S-01 به‌صورت اورسایز طراحی شده است. کفش‌ها (کتانی F-01 و استوک F-02) مطابق سایزبندی استاندارد اروپایی (۴۰ تا ۴۴) هستند و راهنمای کامل سایز در صفحه هر محصول قرار دارد.',
    },
    {
      id: 'faq-shipping',
      category: 'shipping',
      questionEn: 'How does shipping work and when is it free?',
      questionFa: 'شرایط ارسال و ارسال رایگان چگونه است؟',
      answerEn:
        'Orders ship from our Tehran, North London, and Dubai hubs with full tracking. Standard courier ($14) is complimentary on orders above $200 USD equivalent. Express Air (1–3 days) and VIP Boutique Courier are also available at checkout.',
      answerFa:
        'سفارش‌ها از انبارهای تهران، شمال لندن و دبی با کد رهگیری ارسال می‌شوند. ارسال استاندارد (معادل ۱۴ دلار) برای سفارش‌های بالای ۲۰۰ دلار رایگان است. ارسال سریع هوایی و پیک ویژه بوتیک نیز در صفحه تسویه قابل انتخاب‌اند.',
    },
    {
      id: 'faq-returns',
      category: 'returns',
      questionEn: 'Can I exchange a size or return an item?',
      questionFa: 'آیا امکان تعویض سایز یا مرجوعی وجود دارد؟',
      answerEn:
        'Yes. Unworn apparel and shoes in original box with tags attached may be exchanged or returned within 30 days of delivery via Account → Orders.',
      answerFa:
        'بله. پوشاک و کفش‌های استفاده‌نشده همراه با جعبه اصلی و تگ تا ۳۰ روز پس از تحویل از بخش حساب کاربری ← سفارش‌ها قابل تعویض سایز یا مرجوعی هستند.',
    },
    {
      id: 'faq-payments',
      category: 'billing',
      questionEn: 'Which payment methods are supported?',
      questionFa: 'کدام روش‌های پرداخت فعال هستند؟',
      answerEn:
        'Cash on Delivery and Manual Bank Transfer create tracked orders immediately. Online Card (Stripe) and Zarinpal gateways run in clearly labeled Safe Test Mode until merchant credentials are connected.',
      answerFa:
        'پرداخت در محل و انتقال بانکی (با بررسی دستی) بلافاصله قابل ثبت هستند. درگاه‌های آنلاین کارت و زرین‌پال تا زمان اتصال کلیدهای پذیرنده در حالت آزمایشی ایمن (Safe Test Mode) عمل می‌کنند.',
    },
    {
      id: 'faq-contact',
      category: 'other',
      questionEn: 'How can I contact the creator or store directly?',
      questionFa: 'چگونه می‌توانم مستقیماً تماس بگیرم؟',
      answerEn:
        'For sizing guidance, orders, or portfolio inquiries regarding this platform, call or message Omidreza Ebrahimzadeh directly at 09033185559.',
      answerFa:
        'برای مشاوره سایز، پیگیری سفارش یا ارتباط مستقیم درباره این پروژه نمونه‌کار، با امیدرضا ابراهیم زاده به شماره 09033185559 تماس بگیرید.',
    },
  ],
};

export const STORE_POLICIES_TEXT = `
Arsenal Store Policies & Info:
- Brand: Arsenal — modern clothing and footwear flagship store.
- Free standard tracked shipping on orders >= $200 USD equivalent.
- Standard shipping: $14 (3-6 business days). Express Air: $28 (1-3 days). VIP Boutique Courier: $45 (1-2 days).
- Returns & Size Exchanges: 30-day window for unworn garments/shoes in original packaging with tags. Initiated from Account -> Orders.
- Sizing: Jerseys are athletic tailored (S–XL, size up for relaxed). S-01 Hoodie is relaxed boxy. Footwear is standard EU 40–44 (25.3–28.0 cm foot length).
- Payments: Online Stripe/Zarinpal run in Safe Test Mode until merchant keys are configured; Bank Transfer and Cash on Delivery are supported without card charging.
- Automatic promotion: 5% off on carts with 3 or more units (does not stack with non-stacking coupons; the higher discount applies automatically).
- Active coupon codes: ARSENAL10 (10% off >= $100), GUNNERS30 ($30 off >= $250), FREESHIP (free standard shipping >= $80).
- Direct Contact / Creator (Portfolio Project): Omidreza Ebrahimzadeh (امیدرضا ابراهیم زاده) — Phone: 09033185559.
`;

export const STAFF_ROLE_LABELS: Record<StaffRole, { en: string; fa: string; permissions: string }> = {
  super_admin: { en: 'Super Administrator', fa: 'مدیر کل', permissions: 'Full access, RBAC, system setup' },
  store_admin: { en: 'Store Administrator', fa: 'مدیر فروشگاه', permissions: 'Catalog, orders, vendors, inventory, CMS' },
  product_manager: { en: 'Product Manager', fa: 'مدیر محصول', permissions: 'Products, variants, specs, Q&A' },
  inventory_manager: { en: 'Inventory Manager', fa: 'مدیر انبار', permissions: 'Stock, warehouses, transfers, POs' },
  marketing_manager: { en: 'Marketing Manager', fa: 'مدیر بازاریابی', permissions: 'Coupons, campaigns, CMS, homepage' },
  support_agent: { en: 'Customer Support', fa: 'پشتیبانی مشتریان', permissions: 'Tickets, reviews, Q&A, order status' },
  finance_operator: { en: 'Finance Operator', fa: 'اپراتور مالی', permissions: 'Orders, payments, refunds, payouts' },
  analyst: { en: 'Read-Only Analyst', fa: 'تحلیل‌گر (فقط خواندنی)', permissions: 'Analytics, reports, CSV export' },
};

export const TRENDING_SEARCHES = {
  en: ['Home jersey', 'Leather runner', 'Football boot', 'Anthem jacket', 'Hoodie'],
  fa: ['پیراهن خانگی', 'کتانی چرمی', 'کفش استوک', 'کاپشن مشکی', 'هودی زرشکی'],
};
