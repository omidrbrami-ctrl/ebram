import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Grid2x2, Grid3x3, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { ATELIER_EDITORIAL_URL, CATEGORIES, CATEGORY_IMAGES, VALID_CATEGORY_IDS } from '../shared/catalog';
import { filterAndSortProducts, type ProductFilterOptions } from '../shared/commerce';
import type { CategoryId } from '../types/commerce';
import { EASE_OUT_EXPO, SPRING_SNAPPY } from '../components/MotionPrimitives';
import { ProductCard } from '../components/ProductCard';
import { toWebpUrl } from '../components/ProductVisual';
import { SeoHead } from '../components/SeoHead';

export function CatalogPage() {
  const { locale, money, num, t } = useI18n();
  const {
    search,
    products,
    inventoryBySku,
    compareIds,
    clearCompare,
    savedSearches,
    toggleSavedSearch,
    recordSearch,
    navigate,
    catalogLoading,
  } = useStore();

  const parseCategoryParam = (raw: string | null): CategoryId | 'all' =>
    raw && (VALID_CATEGORY_IDS as readonly string[]).includes(raw) ? (raw as CategoryId) : 'all';

  const urlParams = useMemo(() => new URLSearchParams(search), [search]);
  const [query, setQuery] = useState(urlParams.get('q') ?? '');
  const [category, setCategory] = useState<CategoryId | 'all'>(() =>
    parseCategoryParam(urlParams.get('category')),
  );
  const [brand, setBrand] = useState<string>('all');
  const [material, setMaterial] = useState<string>('all');
  const [collection, setCollection] = useState<string>(() => urlParams.get('collection') || 'all');
  const catalogMaxPriceUsd = useMemo(() => {
    const highest = products.reduce((max, p) => Math.max(max, p.basePriceCents), 0);
    return Math.max(400, Math.ceil(highest / 1000) * 10);
  }, [products]);

  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPriceUsd, setMaxPriceUsd] = useState<number>(catalogMaxPriceUsd);
  const [maxPriceTouched, setMaxPriceTouched] = useState(false);

  useEffect(() => {
    if (!maxPriceTouched) {
      setMaxPriceUsd(catalogMaxPriceUsd);
    }
  }, [catalogMaxPriceUsd, maxPriceTouched]);

  const parseSortParam = (raw: string | null): NonNullable<ProductFilterOptions['sort']> =>
    raw === 'newest' || raw === 'price_asc' || raw === 'price_desc' || raw === 'name_asc' || raw === 'featured'
      ? raw
      : 'featured';

  const [sort, setSort] = useState<NonNullable<ProductFilterOptions['sort']>>(() =>
    parseSortParam(urlParams.get('sort')),
  );
  const [layout, setLayout] = useState<'grid3' | 'grid2' | 'list'>('grid3');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setQuery(urlParams.get('q') ?? '');
    setCategory(parseCategoryParam(urlParams.get('category')));
    setCollection(urlParams.get('collection') || 'all');
    setSort(parseSortParam(urlParams.get('sort')));
  }, [urlParams]);

  const brands = useMemo(() => Array.from(new Set(products.map((p) => p.brand))).sort(), [products]);
  const materials = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.materials))).sort(),
    [products],
  );
  const collections = useMemo(
    () =>
      Array.from(new Set(products.map((p) => p.collection).filter((c): c is string => Boolean(c)))).sort(),
    [products],
  );

  const filtered = useMemo(() => {
    const base = filterAndSortProducts(products, {
      query,
      category,
      brand,
      material,
      inStockOnly,
      maxPriceCents: maxPriceUsd >= catalogMaxPriceUsd ? undefined : maxPriceUsd * 100,
      sort,
      inventoryBySku,
    });
    return collection === 'all' ? base : base.filter((p) => p.collection === collection);
  }, [
    products,
    query,
    category,
    brand,
    material,
    collection,
    inStockOnly,
    maxPriceUsd,
    catalogMaxPriceUsd,
    sort,
    inventoryBySku,
  ]);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setBrand('all');
    setMaterial('all');
    setCollection('all');
    setInStockOnly(false);
    setMaxPriceTouched(false);
    setMaxPriceUsd(catalogMaxPriceUsd);
    setSort('featured');
    navigate('/shop');
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    category !== 'all' ||
    brand !== 'all' ||
    material !== 'all' ||
    collection !== 'all' ||
    inStockOnly ||
    maxPriceUsd < catalogMaxPriceUsd;

  const isSavedQuery =
    query.trim().length > 1 &&
    savedSearches.some((s) => s.toLowerCase() === query.trim().toLowerCase());

  const activeCategoryObj = CATEGORIES.find((c) => c.id === category);

  const filterPanel = (
    <div className="space-y-8 text-sm">
      {/* Category */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-[#141517]">{t('Department', 'دسته‌بندی')}</p>
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`text-start py-1 text-xs ${
              category === 'all' ? 'text-[#141517] font-semibold' : 'text-[#585B60] hover:text-[#141517]'
            }`}
          >
            {t('All products', 'همه محصولات')} ({num(products.length)})
          </button>
          {CATEGORIES.map((c) => {
            const count = products.filter((p) => p.category === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`text-start py-1 text-xs flex justify-between ${
                  category === c.id ? 'text-[#141517] font-semibold' : 'text-[#585B60] hover:text-[#141517]'
                }`}
              >
                <span>{locale === 'fa' ? c.labelFa : c.labelEn}</span>
                <span className="font-mono-num text-[#787C82]">{num(count)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Price */}
      <div className="space-y-3 pt-6 border-t border-[#E2E3E0]">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#141517]">{t('Max price', 'سقف قیمت')}</span>
          <span className="font-mono-num text-[#585B60]">{money(maxPriceUsd * 100)}</span>
        </div>
        <input
          type="range"
          min={20}
          max={catalogMaxPriceUsd}
          step={10}
          value={maxPriceUsd}
          onChange={(e) => {
            setMaxPriceTouched(true);
            setMaxPriceUsd(Number(e.target.value));
          }}
          className="w-full accent-[#C8102E]"
          aria-label={t('Maximum price', 'سقف قیمت')}
        />
      </div>

      {/* Brand */}
      <div className="space-y-2.5 pt-6 border-t border-[#E3E3DF]">
        <label htmlFor="filter-brand" className="block text-xs font-medium text-[#111214]">
          {t('Brand / Studio', 'برند / استودیو')}
        </label>
        <select
          id="filter-brand"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-white border border-[#C9CBC6]"
        >
          <option value="all">{t('All brands', 'همه برندها')}</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {/* Material */}
      <div className="space-y-2.5 pt-6 border-t border-[#E2E3E0]">
        <label htmlFor="filter-material" className="block text-xs font-medium text-[#141517]">
          {t('Material', 'متریال')}
        </label>
        <select
          id="filter-material"
          value={material}
          onChange={(e) => setMaterial(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-white border border-[#C9CBC6]"
        >
          <option value="all">{t('All materials', 'همه متریال‌ها')}</option>
          {materials.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Collection */}
      {collections.length > 0 && (
        <div className="space-y-2.5 pt-6 border-t border-[#E2E3E0]">
          <p className="text-xs font-medium text-[#141517]">{t('Collection', 'کلکسیون')}</p>
          <div className="flex flex-col items-start gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setCollection('all')}
              className={`transition-colors ${
                collection === 'all' ? 'text-[#C8102E] font-semibold' : 'text-[#55585E] hover:text-[#111214]'
              }`}
            >
              {t('All collections', 'همه کلکسیون‌ها')}
            </button>
            {collections.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setCollection(col)}
                className={`transition-colors ${
                  collection === col ? 'text-[#C8102E] font-semibold' : 'text-[#55585E] hover:text-[#111214]'
                }`}
              >
                {col}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Availability */}
      <div className="pt-6 border-t border-[#E2E3E0]">
        <label className="flex items-center gap-2 text-xs text-[#141517] cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="accent-[#C8102E]"
          />
          <span>{t('In stock only', 'فقط کالاهای موجود')}</span>
        </label>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs text-[#C8102E] underline underline-offset-4"
        >
          {t('Reset all filters', 'پاک کردن همه فیلترها')}
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 md:pt-14">
      <SeoHead
        title={
          activeCategoryObj
            ? locale === 'fa'
              ? activeCategoryObj.labelFa
              : activeCategoryObj.labelEn
            : t('Catalog', 'کاتالوگ محصولات')
        }
      />

      {/* Obsidian Flagship Banner */}
      <section className="corner-tick obsidian-stage relative overflow-hidden text-white border border-white/10 mb-6">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-dark opacity-70 pointer-events-none z-[1]" />
        <div aria-hidden="true" className="absolute inset-0 editorial-grain pointer-events-none z-[1]" />
        <AnimatePresence mode="wait">
          <motion.picture
            key={activeCategoryObj ? activeCategoryObj.id : 'all'}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 0.3, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="absolute inset-0 block w-full h-full pointer-events-none select-none"
          >
            {toWebpUrl(activeCategoryObj ? CATEGORY_IMAGES[activeCategoryObj.id] : ATELIER_EDITORIAL_URL) && (
              <source
                srcSet={
                  toWebpUrl(
                    activeCategoryObj ? CATEGORY_IMAGES[activeCategoryObj.id] : ATELIER_EDITORIAL_URL,
                  )!
                }
                type="image/webp"
              />
            )}
            <img
              src={activeCategoryObj ? CATEGORY_IMAGES[activeCategoryObj.id] : ATELIER_EDITORIAL_URL}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </motion.picture>
        </AnimatePresence>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0A0B0D] via-[#0A0B0D]/85 to-[#0A0B0D]/55 rtl:bg-gradient-to-l pointer-events-none"
        />

        <div className="relative z-10 px-6 md:px-10 pt-8 md:pt-12 pb-6 md:pb-8 space-y-6">
          <nav aria-label="Breadcrumb" className="text-xs text-[#A9ADB6] flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => navigate('/')} className="hover:text-white transition-colors">
              {t('Home', 'خانه')}
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={activeCategoryObj ? 'hover:text-white transition-colors' : 'text-white'}
            >
              {t('Catalog', 'کاتالوگ')}
            </button>
            {activeCategoryObj && (
              <>
                <span>/</span>
                <span className="text-white">
                  {locale === 'fa' ? activeCategoryObj.labelFa : activeCategoryObj.labelEn}
                </span>
              </>
            )}
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2.5 max-w-2xl">
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold uppercase text-white leading-[0.98]">
                {activeCategoryObj
                  ? locale === 'fa'
                    ? activeCategoryObj.labelFa
                    : activeCategoryObj.labelEn
                  : t('Complete Catalog', 'کاتالوگ کامل')}
              </h1>
              <p className="text-xs sm:text-sm text-[#C8CCD4] leading-relaxed">
                {activeCategoryObj
                  ? locale === 'fa'
                    ? activeCategoryObj.descFa
                    : activeCategoryObj.descEn
                  : t(
                      'Matchday kits, full-grain footwear, structured outerwear, heavyweight fleece, and care essentials.',
                      'پیراهن‌های مسابقه، کفش‌های چرم طبیعی، کاپشن‌های آنتم، هودی‌های سنگین‌وزن و ملزومات نگهداری.',
                    )}
              </p>
            </div>
            <p className="text-xs text-[#A9ADB6] font-mono-num shrink-0">
              {t(
                `${num(filtered.length)} of ${num(products.length)} items`,
                `${num(filtered.length)} از ${num(products.length)} محصول`,
              )}
            </p>
          </div>

          {/* Horizontal quick-category tabs */}
          <div className="pt-4 border-t border-white/10 flex items-center gap-6 overflow-x-auto no-scrollbar">
            {[
              { id: 'all' as const, label: t('All', 'همه'), count: products.length },
              ...CATEGORIES.map((c) => ({
                id: c.id,
                label: locale === 'fa' ? c.labelFa : c.labelEn,
                count: products.filter((p) => p.category === c.id).length,
              })),
            ].map((item) => {
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`relative pb-2.5 text-xs whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                    active ? 'text-white font-medium' : 'text-[#A9ADB6] hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-num text-[10px] opacity-65">({num(item.count)})</span>
                  {active && (
                    <motion.span
                      layoutId="catalog-cat-tab"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 inset-x-0 h-[2px] bg-[#C8102E]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Search & toolbar */}
      <div className="py-5 border-b border-[#E2E3E0] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) recordSearch(query.trim());
          }}
          className="flex items-center gap-2 flex-1 max-w-md bg-white border border-[#C9CBC6] px-3 py-2"
        >
          <Search className="w-4 h-4 text-[#585B60] shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Filter by keyword, material, or SKU...', 'فیلتر بر اساس نام، متریال یا کد...')}
            className="flex-1 text-xs bg-transparent focus:outline-none"
          />
          {query.trim().length > 1 && (
            <button
              type="button"
              onClick={() => toggleSavedSearch(query)}
              aria-label={t('Save search', 'ذخیره جستجو')}
              className={isSavedQuery ? 'text-[#C8102E]' : 'text-[#787C82] hover:text-[#141517]'}
            >
              <Bookmark className="w-4 h-4" fill={isSavedQuery ? 'currentColor' : 'none'} />
            </button>
          )}
        </form>

        <div className="flex items-center justify-between md:justify-end gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#C9CBC6] bg-white"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t('Filters', 'فیلترها')}</span>
          </button>

          <select
            aria-label={t('Sort products', 'مرتب‌سازی')}
            value={sort}
            onChange={(e) => setSort(e.target.value as NonNullable<ProductFilterOptions['sort']>)}
            className="px-3 py-2 text-xs bg-white border border-[#C9CBC6]"
          >
            <option value="featured">{t('Sort: Featured', 'مرتب‌سازی: برگزیده')}</option>
            <option value="newest">{t('Sort: Newest', 'جدیدترین')}</option>
            <option value="price_asc">{t('Price: Low to High', 'قیمت: کم به زیاد')}</option>
            <option value="price_desc">{t('Price: High to Low', 'قیمت: زیاد به کم')}</option>
            <option value="name_asc">{t('Name: A to Z', 'نام: الفبایی')}</option>
          </select>

          <div className="hidden sm:inline-flex items-center border border-[#C9CBC6] bg-white">
            <button
              type="button"
              onClick={() => setLayout('grid3')}
              aria-label={t('3-column grid', 'نمای سه‌ستونه')}
              className={`p-2 ${layout === 'grid3' ? 'bg-[#141517] text-white' : 'text-[#585B60]'}`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('grid2')}
              aria-label={t('2-column grid', 'نمای دوستونه')}
              className={`p-2 ${layout === 'grid2' ? 'bg-[#141517] text-white' : 'text-[#585B60]'}`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              aria-label={t('List view', 'نمای لیستی')}
              className={`p-2 ${layout === 'list' ? 'bg-[#141517] text-white' : 'text-[#585B60]'}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8">
        <aside
          className={`${
            filtersOpen ? 'block' : 'hidden'
          } lg:block lg:col-span-3 lg:sticky lg:top-24 lg:self-start bg-white/80 backdrop-blur-sm border border-[#E2E2DC] p-5`}
        >
          {filterPanel}
        </aside>

        <div className="lg:col-span-9">
          {catalogLoading && filtered.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="space-y-3">
                  <div className="aspect-[4/3] bg-[#EFEFED] animate-pulse" />
                  <div className="h-4 w-2/3 bg-[#EFEFED] animate-pulse" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-24 text-center border border-[#E3E3DF] bg-white space-y-4">
              <p className="text-base text-[#111214]">
                {t('No items match your current filters.', 'هیچ محصولی با فیلترهای انتخابی مطابقت ندارد.')}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 text-xs font-medium bg-[#0A0B0D] text-white hover:bg-[#C8102E] transition-colors"
              >
                {t('Reset filters', 'بازنشانی فیلترها')}
              </button>
            </div>
          ) : (
            <motion.div
              key={`${category}-${sort}-${layout}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className={
                layout === 'list'
                  ? 'border-t border-[#E3E3DF]'
                  : `grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-12 ${
                      layout === 'grid3' ? 'xl:grid-cols-3' : 'xl:grid-cols-2'
                    }`
              }
            >
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} layout={layout === 'list' ? 'list' : 'grid'} />
              ))}
            </motion.div>
          )}
        </div>
      </div>

      {/* Animated Compare floating bar */}
      <AnimatePresence>
        {compareIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="fixed bottom-5 end-5 z-30 bg-[#0A0B0D] text-white px-5 py-3 flex items-center gap-4 border border-white/15 shadow-2xl"
          >
            <span className="text-xs font-mono-num">
              {t(`${num(compareIds.length)} selected to compare`, `${num(compareIds.length)} مورد برای مقایسه`)}
            </span>
            <button
              type="button"
              onClick={() => navigate('/compare')}
              className="text-xs font-medium text-[#F0566F] underline underline-offset-4 hover:text-white transition-colors"
            >
              {t('Compare now', 'مقایسه')}
            </button>
            <button
              type="button"
              onClick={clearCompare}
              aria-label={t('Clear comparison', 'پاک کردن')}
              className="text-[#A9ADB6] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
