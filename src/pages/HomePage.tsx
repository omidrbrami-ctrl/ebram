import { useState } from 'react';
import { ArrowLeft, ArrowRight, MessageSquare, Phone, Search } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { CATEGORIES, CREATOR_INFO, HERO_IMAGE_URL } from '../shared/catalog';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';

export function HomePage() {
  const { locale, isRtl, t } = useI18n();
  const {
    cms,
    products,
    vendors,
    campaigns,
    catalogLoading,
    navigate,
    setSearchOpen,
    setConciergeOpen,
    pushToast,
  } = useStore();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const DirArrow = isRtl ? ArrowLeft : ArrowRight;
  const featuredProducts = products.filter((p) => p.featured).slice(0, 6);
  const newProducts = products.filter((p) => p.isNew).slice(0, 3);
  const activeCampaign = campaigns.find((c) => c.active);
  const activeVendors = vendors.filter((v) => v.status === 'active').slice(0, 3);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      pushToast({ tone: 'danger', message: t('Please enter a valid email address.', 'لطفاً یک ایمیل معتبر وارد کنید.') });
      return;
    }
    setSubmitting(true);
    try {
      const id = clean.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      await setDoc(doc(db, 'newsletter', id), {
        email: clean,
        locale,
        createdAt: serverTimestamp(),
      });
      setEmail('');
      pushToast({
        tone: 'ok',
        message: t('Subscribed to Arsenal drop alerts.', 'عضویت شما در خبرنامه آرسنال ثبت شد.'),
      });
    } catch {
      pushToast({
        tone: 'danger',
        message: t('Could not record your subscription right now.', 'ثبت عضویت در این لحظه انجام نشد.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Arsenal',
    description:
      'Modern Arsenal apparel and footwear flagship store featuring matchday jerseys, leather runners, football boots, outerwear, and heavyweight fleece.',
    url: window.location.origin,
    telephone: '+989033185559',
  };

  return (
    <div>
      <SeoHead
        title={t('Arsenal — Modern Apparel & Footwear', 'آرسنال — فروشگاه مدرن پوشاک و کفش')}
        jsonLd={orgJsonLd}
      />

      {cms.sections
        .filter((sec) => sec.enabled)
        .map((sec) => {
          if (sec.id === 'hero') {
            return (
              <section key="hero" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 md:pt-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-5 flex flex-col justify-between py-4 lg:py-8">
                    <div className="space-y-6">
                      <p className="text-xs font-medium text-[#C8102E]">
                        {t('North London · Tehran · Matchday 26', 'شمال لندن · تهران · کلکسیون فصل ۲۶')}
                      </p>
                      <h1 className="font-display text-[clamp(2.6rem,4.6vw,4.5rem)] font-bold leading-[1.02] tracking-tight uppercase text-[#111214] text-balance">
                        {locale === 'fa' ? cms.heroTitleFa : cms.heroTitleEn}
                      </h1>
                      <p className="text-sm md:text-base text-[#55585E] leading-relaxed max-w-md">
                        {locale === 'fa' ? cms.heroSubtitleFa : cms.heroSubtitleEn}
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => navigate('/shop')}
                          className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-medium bg-[#C8102E] text-white hover:bg-[#A20C24] transition-colors whitespace-nowrap"
                        >
                          <span>{locale === 'fa' ? cms.heroCtaFa : cms.heroCtaEn}</span>
                          <DirArrow className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/shop?category=footwear')}
                          className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-medium bg-[#111214] text-white hover:bg-[#2A2C30] transition-colors whitespace-nowrap"
                        >
                          <span>{t('Footwear', 'کفش و کتانی')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConciergeOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium border border-[#C9CBC6] text-[#111214] hover:border-[#111214] transition-colors whitespace-nowrap"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>{t('Stylist', 'مشاوره استایل')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Direct first-layer search shortcut */}
                    <div className="pt-10 mt-10 border-t border-[#E3E3DF]">
                      <button
                        type="button"
                        onClick={() => setSearchOpen(true)}
                        className="w-full flex items-center justify-between gap-3 py-2.5 text-xs text-[#55585E] hover:text-[#111214] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Search className="w-4 h-4" />
                          {t(
                            'Search jerseys, leather runners, boots, hoodies, or SKU...',
                            'جستجوی پیراهن، کتانی چرمی، کفش استوک، هودی یا کد کالا...',
                          )}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#787C82] hidden sm:inline">⌘K</span>
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-7 relative min-h-[360px] lg:min-h-[580px] bg-[#EFEFEE] overflow-hidden">
                    <img
                      src={HERO_IMAGE_URL}
                      alt={t(
                        'Arsenal modern flagship apparel and footwear boutique displaying crimson and white jerseys, obsidian outerwear, and sculpted sneakers',
                        'بوتیک مدرن پوشاک و کفش آرسنال شامل پیراهن‌های قرمز و سفید، کاپشن مشکی و کتانی‌های مدرن',
                      )}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                </div>
              </section>
            );
          }

          if (sec.id === 'featured') {
            return (
              <section key="featured" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-20 md:pt-28">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E3E3DF]">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[#C8102E]">{t('01. Latest Drop', '۰۱. منتخب فصل')}</p>
                    <h2 className="font-display text-3xl md:text-5xl font-bold uppercase text-[#111214]">
                      {t('Featured Apparel & Footwear', 'پوشاک و کفش برگزیده')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/shop')}
                    className="inline-flex items-center gap-2 text-sm text-[#111214] hover:text-[#C8102E] underline underline-offset-4 whitespace-nowrap self-start sm:self-auto transition-colors"
                  >
                    <span>{t('View entire collection', 'مشاهده همه محصولات')}</span>
                    <DirArrow className="w-4 h-4" />
                  </button>
                </div>

                {catalogLoading && featuredProducts.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 pt-10">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="space-y-3">
                        <div className="aspect-[4/3] bg-[#EFEFEE] animate-pulse" />
                        <div className="h-4 w-2/3 bg-[#EFEFEE] animate-pulse" />
                        <div className="h-4 w-1/4 bg-[#EFEFEE] animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 pt-10">
                    {featuredProducts.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            );
          }

          if (sec.id === 'campaign' && activeCampaign) {
            return (
              <section key="campaign" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-20 md:pt-28">
                <div className="bg-[#C8102E] text-white px-8 py-12 md:px-14 md:py-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
                  <div className="space-y-3 max-w-2xl">
                    <p className="text-xs font-medium text-white/80">
                      {t('Limited-Time Privilege', 'پیشنهاد ویژه فصل')}
                    </p>
                    <h2 className="font-display text-3xl md:text-5xl font-bold uppercase text-balance">
                      {locale === 'fa' ? activeCampaign.titleFa : activeCampaign.titleEn}
                    </h2>
                    <p className="text-sm text-white/90 leading-relaxed">
                      {locale === 'fa' ? activeCampaign.subtitleFa : activeCampaign.subtitleEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/shop')}
                    className="px-6 py-3.5 text-sm font-medium bg-white text-[#111214] hover:bg-[#111214] hover:text-white transition-colors whitespace-nowrap"
                  >
                    {t('Shop the drop', 'خرید از کلکسیون')}
                  </button>
                </div>
              </section>
            );
          }

          if (sec.id === 'collections') {
            return (
              <section key="collections" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-20 md:pt-28">
                <div className="pb-8 border-b border-[#E3E3DF]">
                  <p className="text-xs font-medium text-[#8C723C]">{t('02. Departments', '۰۲. دسته‌بندی‌ها')}</p>
                  <h2 className="font-display text-3xl md:text-5xl font-bold uppercase text-[#111214] mt-1">
                    {t('Shop by Category', 'خرید بر اساس دسته‌بندی')}
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#E3E3DF] border-b border-[#E3E3DF]">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => navigate(`/shop?category=${cat.id}`)}
                      className="text-start py-8 sm:px-6 first:sm:ps-0 last:sm:pe-0 group space-y-2"
                    >
                      <p className="text-base font-medium text-[#111214] group-hover:text-[#C8102E] flex items-center justify-between transition-colors">
                        <span>{locale === 'fa' ? cat.labelFa : cat.labelEn}</span>
                        <DirArrow className="w-4 h-4 opacity-50 group-hover:opacity-100 transition-opacity" />
                      </p>
                      <p className="text-xs text-[#55585E] leading-relaxed">
                        {locale === 'fa' ? cat.descFa : cat.descEn}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            );
          }

          if (sec.id === 'new_arrivals') {
            return (
              <section key="new_arrivals" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-20 md:pt-28">
                <div className="flex items-end justify-between gap-4 pb-8 border-b border-[#E3E3DF]">
                  <h2 className="font-display text-3xl md:text-4xl font-bold uppercase text-[#111214]">
                    {t('New Arrivals', 'جدیدترین محصولات')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/shop?sort=newest')}
                    className="text-sm text-[#111214] hover:text-[#C8102E] underline underline-offset-4"
                  >
                    {t('See all', 'مشاهده همه')}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 pt-10">
                  {newProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            );
          }

          if (sec.id === 'story') {
            return (
              <section key="story" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-24 md:pt-32">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-12 border-t border-[#E3E3DF]">
                  <div className="lg:col-span-5 space-y-4">
                    <p className="text-xs font-medium text-[#C8102E]">
                      {t('03. Craft & Provenance', '۰۳. اصالت دوخت و کارگاه‌ها')}
                    </p>
                    <h2 className="font-display text-3xl md:text-5xl font-bold uppercase text-[#111214] text-balance leading-[1.06]">
                      {t(
                        'Engineered for the pitch, tailored for the street.',
                        'مهندسی‌شده برای زمین بازی، خوش‌دوخت برای استایل شهری.',
                      )}
                    </h2>
                    <p className="text-sm text-[#55585E] leading-relaxed">
                      {t(
                        'Every Arsenal garment and shoe is crafted with breathable technical knits, 480 GSM organic cotton fleece, and full-grain leather — backed by transparent sizing and fast size exchanges.',
                        'تمامی لباس‌ها و کفش‌های آرسنال با پارچه‌های فنی تنفس‌پذیر، دورس سنگین ۴۸۰ گرمی پنبه ارگانیک و چرم طبیعی تولید می‌شوند؛ همراه با راهنمای دقیق سایز و تعویض سریع.',
                      )}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate('/vendors')}
                        className="inline-flex items-center gap-2 text-sm text-[#111214] underline underline-offset-4 hover:text-[#C8102E]"
                      >
                        <span>{t('Explore studios or apply to partner', 'مشاهده استودیوها یا درخواست همکاری')}</span>
                        <DirArrow className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="lg:col-span-7 divide-y divide-[#E3E3DF] border-t lg:border-t-0 border-[#E3E3DF]">
                    {activeVendors.map((v) => (
                      <div key={v.id} className="py-6 first:lg:pt-0 grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <p className="text-base font-medium text-[#111214]">
                            {locale === 'fa' ? v.nameFa : v.nameEn}
                          </p>
                          <p className="text-xs text-[#55585E] mt-0.5">
                            {v.city} · {v.verified ? t('Verified studio', 'استودیو تأییدشده') : t('Partner', 'همکار')}
                          </p>
                        </div>
                        <p className="sm:col-span-2 text-sm text-[#55585E] leading-relaxed">
                          {locale === 'fa' ? v.bioFa : v.bioEn}
                        </p>
                      </div>
                    ))}
                    <div className="py-6 grid grid-cols-3 gap-6">
                      <div>
                        <p className="font-mono-num text-xl text-[#111214]">{t('30 days', '۳۰ روز')}</p>
                        <p className="text-xs text-[#55585E] mt-1">{t('Size exchange & returns', 'تعویض سایز و مرجوعی')}</p>
                      </div>
                      <div>
                        <p className="font-mono-num text-xl text-[#111214]">{t('3 hubs', '۳ مرکز')}</p>
                        <p className="text-xs text-[#55585E] mt-1">{t('Tehran, London, Dubai', 'تهران، لندن، دبی')}</p>
                      </div>
                      <div>
                        <p className="font-mono-num text-xl text-[#111214]">{t('Free $200+', 'رایگان ۲۰۰$+')}</p>
                        <p className="text-xs text-[#55585E] mt-1">{t('Tracked courier', 'ارسال استاندارد با رهگیری')}</p>
                      </div>
                    </div>
                    {/* Subtle portfolio / creator line */}
                    <div className="py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#55585E]">
                      <span>
                        {t('Portfolio & Resume Project by', 'پروژه نمونه‌کار و رزومه طراحی‌شده توسط')}{' '}
                        <strong className="font-medium text-[#111214]">
                          {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
                        </strong>
                      </span>
                      <a
                        href={CREATOR_INFO.phoneHref}
                        dir="ltr"
                        className="inline-flex items-center gap-1.5 font-mono-num text-[#111214] hover:text-[#C8102E] transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#C8102E]" />
                        {CREATOR_INFO.phone}
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            );
          }

          if (sec.id === 'newsletter') {
            return (
              <section key="newsletter" className="max-w-[1440px] mx-auto px-4 md:px-8 pt-24 md:pt-28">
                <div className="border-t border-[#E3E3DF] pt-14 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                  <div className="space-y-2">
                    <h2 className="font-display text-3xl md:text-4xl font-bold uppercase text-[#111214]">
                      {t('First access to Arsenal drops.', 'دسترسی زودتر به کالکشن‌های جدید آرسنال.')}
                    </h2>
                    <p className="text-sm text-[#55585E]">
                      {t(
                        'Early notifications for new kits, sneaker restocks, and seasonal offers. Unsubscribe anytime.',
                        'اطلاع‌رسانی سریع انتشار پیراهن‌های جدید، شارژ سایز کتانی‌ها و تخفیف‌های فصلی. بدون هرزنامه.',
                      )}
                    </p>
                  </div>
                  <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-3">
                    <label htmlFor="newsletter-email" className="sr-only">
                      {t('Email address', 'نشانی ایمیل')}
                    </label>
                    <input
                      id="newsletter-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('name@domain.com', 'name@domain.com')}
                      className="flex-1 px-4 py-3 text-sm bg-white border border-[#C9CBC6] focus:border-[#111214]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-3 text-sm font-medium bg-[#111214] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors whitespace-nowrap"
                    >
                      {submitting ? t('Saving...', 'در حال ثبت...') : t('Subscribe', 'عضویت')}
                    </button>
                  </form>
                </div>
              </section>
            );
          }

          return null;
        })}
    </div>
  );
}
