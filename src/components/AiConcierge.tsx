import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, MessageSquare, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { EASE_OUT_EXPO, useEscapeKey } from './MotionPrimitives';
import { ProductVisual } from './ProductVisual';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedProductIds?: string[];
  toolsUsed?: string[];
}

export function AiConcierge() {
  const { getIdToken } = useAuth();
  const { locale, isRtl, money, t } = useI18n();
  const { conciergeOpen, setConciergeOpen, products, inventoryBySku, addToCart, navigate } = useStore();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEscapeKey(conciergeOpen, () => setConciergeOpen(false));

  useEffect(() => {
    if (conciergeOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [conciergeOpen, messages.length, loading]);

  const starters =
    locale === 'fa'
      ? [
          'یک ست پیراهن و کتانی زیر ۳۲۰ دلار پیشنهاد بده',
          'تفاوت کتانی جیر F-03 و استوک F-02 چیست؟',
          'مشخصات کاپشن ضدآب O-02 و بافت S-03 چطور است؟',
          'شرایط ارسال و تعویض سایز چیست؟',
        ]
      : [
          'Build a jersey & sneaker outfit under $320',
          'Compare the F-03 Court Low and F-02 FG Boot',
          'Tell me about the O-02 Storm Parka and S-03 Half-Zip',
          'What is your shipping and size exchange policy?',
        ];

  const sendMessage = async (text: string) => {
    const clean = text.trim().slice(0, 1500);
    if (!clean || loading) return;
    setError(null);
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: clean };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const token = await getIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const resp = await fetch('/api/v1/ai/assistant', {
        method: 'POST',
        headers,
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(30_000)
            : undefined,
        body: JSON.stringify({
          message: clean,
          locale,
          history: messages.slice(-10).map((m) => ({ role: m.role, text: m.text.slice(0, 1950) })),
        }),
      });
      type AssistantResponse = {
        reply?: string;
        recommendedProductIds?: string[];
        toolsUsed?: string[];
        error?: string;
      };
      let data: AssistantResponse | null = null;
      try {
        const text = await resp.text();
        data = text ? (JSON.parse(text) as AssistantResponse) : null;
      } catch {
        data = null;
      }
      if (!resp.ok || !data?.reply) {
        setError(data?.error || t('Assistant request failed.', 'خطا در ارتباط با دستیار خرید.'));
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          recommendedProductIds: data.recommendedProductIds ?? [],
          toolsUsed: data.toolsUsed ?? [],
        },
      ]);
    } catch (err) {
      const isTimeout = err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError');
      setError(
        isTimeout
          ? t('The assistant took too long to respond. Please try again.', 'پاسخ‌گویی دستیار طولانی شد. لطفاً دوباره تلاش کنید.')
          : t('Network error reaching the assistant.', 'خطای شبکه در ارتباط با سرور.'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {conciergeOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t('Shopping Concierge', 'دستیار هوشمند خرید')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-[#0A0B0D]/55 backdrop-blur-[2px]"
            onClick={() => setConciergeOpen(false)}
          />
          <motion.aside
            initial={{ x: isRtl ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? '-100%' : '100%' }}
            transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
            className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-s border-[#E3E3DF] shadow-2xl"
          >
            <div className="px-6 py-5 border-b border-white/10 bg-[#0A0B0D] text-white flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-white leading-none">
                  {t('Arsenal Stylist', 'دستیار استایل آرسنال')}
                </h2>
                <p className="text-xs text-[#A9ADB6] mt-1.5">
                  {t('Grounded in live catalog, sizes, stock, and store policies.', 'پاسخ‌گو بر اساس کاتالوگ واقعی، سایزها، موجودی و قوانین فروشگاه.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConciergeOpen(false)}
                aria-label={t('Close', 'بستن')}
                className="w-9 h-9 flex items-center justify-center text-[#A9ADB6] hover:text-white shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {messages.length === 0 ? (
                <div className="space-y-4 py-6">
                  <div className="w-10 h-10 bg-[#0A0B0D] flex items-center justify-center text-[#F0566F]">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <p className="text-sm text-[#55585E] leading-relaxed">
                    {t(
                      'Ask for outfit pairings within your budget, compare jerseys or footwear, check sizing and exchange policies, or look up an order. Checkout always requires your confirmation.',
                      'برای پیشنهاد ست لباس و کفش بر اساس بودجه، مقایسه پیراهن و کتانی، مشاوره سایز، قوانین تعویض یا پیگیری سفارش خود بپرسید. ثبت نهایی خرید همواره با تأیید شماست.',
                    )}
                  </p>
                  <div className="space-y-2 pt-2">
                    {starters.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendMessage(s)}
                        className="w-full text-start px-3.5 py-2.5 text-xs bg-[#F8F8F6] border border-[#E3E3DF] text-[#111214] hover:border-[#111214] hover:bg-white transition-colors"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const recProducts = (msg.recommendedProductIds ?? [])
                    .map((id) => products.find((p) => p.id === id))
                    .filter((p): p is NonNullable<typeof p> => Boolean(p));

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                      className={`space-y-2.5 ${msg.role === 'user' ? 'ms-8' : 'me-4'}`}
                    >
                      <div
                        className={`px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-[#0A0B0D] text-white'
                            : 'bg-[#F8F8F6] border border-[#E3E3DF] text-[#111214]'
                        }`}
                      >
                        {msg.text}
                      </div>
                      {recProducts.length > 0 && (
                        <div className="space-y-2">
                          {recProducts.map((p) => {
                            const inStockVariant =
                              p.variants.find((v) => {
                                const rec = inventoryBySku[v.sku];
                                return (rec ? rec.availableStock : v.defaultStock) > 0;
                              }) ?? null;
                            const openProduct = () => {
                              setConciergeOpen(false);
                              navigate(`/product/${p.slug}`);
                            };
                            return (
                              <div
                                key={p.id}
                                className="flex items-center gap-3 p-2.5 border border-[#E3E3DF] bg-white"
                              >
                                <button
                                  type="button"
                                  onClick={openProduct}
                                  className="w-14 shrink-0 border border-[#E3E3DF] hover:border-[#111214] transition-colors overflow-hidden"
                                  aria-label={locale === 'fa' ? p.titleFa : p.titleEn}
                                >
                                  <ProductVisual
                                    imageUrl={p.imageUrl}
                                    plateKey={p.plateKey}
                                    alt={locale === 'fa' ? p.titleFa : p.titleEn}
                                    aspectClass="aspect-square"
                                  />
                                </button>
                                <div className="flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={openProduct}
                                    className="text-xs font-medium text-[#111214] hover:text-[#C8102E] transition-colors truncate block max-w-full text-start"
                                  >
                                    {locale === 'fa' ? p.titleFa : p.titleEn}
                                  </button>
                                  <p className="text-xs font-mono-num text-[#55585E]">
                                    {money(p.basePriceCents)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {p.variants[0] && (
                                    <button
                                      type="button"
                                      disabled={!inStockVariant}
                                      onClick={() => {
                                        if (!inStockVariant) return;
                                        addToCart({
                                          productId: p.id,
                                          variantId: inStockVariant.id,
                                          sku: inStockVariant.sku,
                                          quantity: 1,
                                        });
                                      }}
                                      className="px-2.5 py-1.5 text-[11px] bg-[#0A0B0D] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors"
                                    >
                                      {inStockVariant ? t('Add', 'افزودن') : t('Sold out', 'ناموجود')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={t('Open product', 'مشاهده')}
                                    onClick={openProduct}
                                    className="p-1.5 border border-[#E3E3DF] text-[#111214] hover:border-[#111214]"
                                  >
                                    <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  );
                })
              )}
              {loading && (
                <div className="px-4 py-3 text-xs text-[#55585E] bg-[#F8F8F6] border border-[#E3E3DF] me-12 flex items-center gap-2.5">
                  <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                    {[0, 0.14, 0.28].map((delay) => (
                      <motion.span
                        key={delay}
                        animate={{ scaleY: [0.35, 1, 0.35] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay, ease: 'easeInOut' }}
                        className="w-[2.5px] h-full bg-[#C8102E] origin-bottom"
                      />
                    ))}
                  </span>
                  <span>{t('Checking catalog and policies...', 'در حال بررسی کاتالوگ و موجودی...')}</span>
                </div>
              )}
              {error && (
                <div className="px-4 py-3 text-xs text-[#B42318] bg-white border border-[#B42318]/40">
                  {error}
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-4 border-t border-[#E3E3DF] flex gap-2 bg-[#F8F8F6]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('Ask about sizing, jerseys, shoes, or policy...', 'درباره سایز، لباس، کفش یا قوانین بپرسید...')}
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#C9CBC6] focus:border-[#111214]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={t('Send', 'ارسال')}
                className="w-11 h-11 flex items-center justify-center bg-[#C8102E] text-white hover:bg-[#A20C24] disabled:bg-[#C9CBC6] transition-colors shrink-0"
              >
                <Send className="w-4 h-4 rtl:-scale-x-100" />
              </button>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
