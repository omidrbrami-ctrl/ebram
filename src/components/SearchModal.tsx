import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Clock, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CATEGORIES, TRENDING_SEARCHES } from '../shared/catalog';
import { filterAndSortProducts } from '../shared/commerce';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import { ProductVisual } from './ProductVisual';

export function SearchModal() {
  const { locale, money, num, t } = useI18n();
  const {
    searchOpen,
    setSearchOpen,
    products,
    inventoryBySku,
    searchHistory,
    savedSearches,
    recordSearch,
    toggleSavedSearch,
    navigate,
  } = useStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  const matches = useMemo(() => {
    if (!query.trim()) return [];
    return filterAndSortProducts(products, { query, inventoryBySku }).slice(0, 6);
  }, [products, query, inventoryBySku]);

  const goSearch = (term: string) => {
    const clean = term.trim();
    if (clean) recordSearch(clean);
    setSearchOpen(false);
    navigate(clean ? `/shop?q=${encodeURIComponent(clean)}` : '/shop');
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('Search catalog', 'جستجو در کاتالوگ')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-[#0A0B0D]/60 backdrop-blur-[3px]"
            onClick={() => setSearchOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="relative z-10 w-full max-w-2xl bg-white border border-[#111214]/20 shadow-2xl overflow-hidden"
          >
            <div className="h-[2px] w-full bg-[#C8102E]" aria-hidden="true" />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                goSearch(query);
              }}
              className="flex items-center gap-3 px-5 py-4 border-b border-[#E3E3DF]"
            >
              <Search className="w-4 h-4 text-[#C8102E] shrink-0" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(
                  'Search by name, SKU, material, or category (supports typos & Persian)...',
                  'جستجو بر اساس نام، کد کالا، متریال یا دسته‌بندی...',
                )}
                className="flex-1 text-sm bg-transparent text-[#111214] placeholder:text-[#787C82] focus:outline-none"
              />
              {query.trim().length > 1 && (
                <button
                  type="button"
                  onClick={() => toggleSavedSearch(query)}
                  aria-label={t('Save search', 'ذخیره جستجو')}
                  className={`p-1.5 ${
                    savedSearches.some((s) => s.toLowerCase() === query.trim().toLowerCase())
                      ? 'text-[#C8102E]'
                      : 'text-[#787C82] hover:text-[#111214]'
                  }`}
                >
                  <Bookmark className="w-4 h-4" />
                </button>
              )}
              <kbd className="hidden sm:inline font-mono-num text-[10px] text-[#787C82] border border-[#E3E3DF] px-1.5 py-0.5">
                ESC
              </kbd>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label={t('Close', 'بستن')}
                className="p-1.5 text-[#55585E] hover:text-[#111214]"
              >
                <X className="w-4 h-4" />
              </button>
            </form>

            <div className="max-h-[65vh] overflow-y-auto p-5 space-y-6">
              {query.trim() ? (
                matches.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[#55585E]">
                      {t(`${num(matches.length)} matching items`, `${num(matches.length)} نتیجه مرتبط`)}
                    </p>
                    <div className="divide-y divide-[#E3E3DF]">
                      {matches.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            recordSearch(query);
                            setSearchOpen(false);
                            navigate(`/product/${p.slug}`);
                          }}
                          className="w-full py-3 flex items-center gap-4 text-start hover:bg-[#F8F8F6] px-2 -mx-2 transition-colors"
                        >
                          <div className="w-14 shrink-0 border border-[#E3E3DF]">
                            <ProductVisual
                              imageUrl={p.imageUrl}
                              plateKey={p.plateKey}
                              alt={locale === 'fa' ? p.titleFa : p.titleEn}
                              aspectClass="aspect-square"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#111214] truncate">
                              {locale === 'fa' ? p.titleFa : p.titleEn}
                            </p>
                            <p className="text-xs text-[#55585E] truncate">
                              {p.brand} · {p.materials.join(', ')}
                            </p>
                          </div>
                          <span className="text-xs font-mono-num text-[#111214] shrink-0">
                            {money(p.basePriceCents)}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => goSearch(query)}
                      className="pt-2 text-xs font-medium text-[#C8102E] underline underline-offset-4"
                    >
                      {t(`View all results for "${query.trim()}"`, `مشاهده همه نتایج برای «${query.trim()}»`)}
                    </button>
                  </div>
                ) : (
                  <div className="py-10 text-center text-sm text-[#55585E]">
                    {t('No items matched that query. Try a broader material or category.', 'موردی یافت نشد. کلیدواژه یا دسته‌بندی کلی‌تری امتحان کنید.')}
                  </div>
                )
              ) : (
                <>
                  <div className="space-y-2.5">
                    <p className="text-xs text-[#55585E]">{t('Trending searches', 'جستجوهای پرتکرار')}</p>
                    <div className="flex flex-wrap gap-2">
                      {TRENDING_SEARCHES[locale].map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => setQuery(term)}
                          className="px-3 py-1.5 text-xs bg-[#F8F8F6] border border-[#E3E3DF] text-[#111214] hover:border-[#111214] transition-colors"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>

                  {searchHistory.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-[#55585E]">{t('Recent', 'جستجوهای اخیر')}</p>
                      <div className="flex flex-wrap gap-2">
                        {searchHistory.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => setQuery(term)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#E3E3DF] text-[#55585E] hover:text-[#111214]"
                          >
                            <Clock className="w-3 h-3" />
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {savedSearches.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-[#55585E]">{t('Saved searches', 'جستجوهای ذخیره‌شده')}</p>
                      <div className="flex flex-wrap gap-2">
                        {savedSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => goSearch(term)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#C8102E] text-[#C8102E]"
                          >
                            <Bookmark className="w-3 h-3" />
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs text-[#55585E]">{t('Categories', 'دسته‌بندی‌ها')}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(`/shop?category=${c.id}`);
                          }}
                          className="p-3 text-start border border-[#E3E3DF] hover:border-[#111214] hover:bg-[#F8F8F6] transition-colors"
                        >
                          <p className="text-sm font-medium text-[#111214]">
                            {locale === 'fa' ? c.labelFa : c.labelEn}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
