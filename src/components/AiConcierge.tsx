import { useState } from 'react';
import { ArrowUpRight, MessageSquare, Send, X } from 'lucide-react';
import { useAuth } from '../firebase/auth';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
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
  const { locale, money, t } = useI18n();
  const { conciergeOpen, setConciergeOpen, products, addToCart, navigate } = useStore();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const starters =
    locale === 'fa'
      ? [
          'یک ست پیراهن و کتانی زیر ۳۲۰ دلار پیشنهاد بده',
          'تفاوت کتانی F-01 و استوک F-02 چیست؟',
          'قواره هودی S-01 و راهنمای سایز چطور است؟',
          'شرایط ارسال و تعویض سایز چیست؟',
        ]
      : [
          'Build a jersey & sneaker outfit under $320',
          'Compare the F-01 Highbury Runner and F-02 FG Boot',
          'How do the H-01 jersey and S-01 hoodie fit?',
          'What is your shipping and size exchange policy?',
        ];

  const sendMessage = async (text: string) => {
    const clean = text.trim();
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
        body: JSON.stringify({
          message: clean,
          locale,
          history: messages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        recommendedProductIds?: string[];
        toolsUsed?: string[];
        error?: string;
      };
      if (!resp.ok || !data.reply) {
        setError(data.error || t('Assistant request failed.', 'خطا در ارتباط با دستیار خرید.'));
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
    } catch {
      setError(t('Network error reaching the assistant.', 'خطای شبکه در ارتباط با سرور.'));
    } finally {
      setLoading(false);
    }
  };

  if (!conciergeOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t('Shopping Concierge', 'دستیار هوشمند خرید')}
    >
      <div className="fixed inset-0 bg-[#141517]/35" onClick={() => setConciergeOpen(false)} />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-s border-[#E2E3E0]">
        <div className="px-6 py-5 border-b border-[#E2E3E0] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase text-[#111214] leading-none">
              {t('Arsenal Stylist', 'دستیار استایل آرسنال')}
            </h2>
            <p className="text-xs text-[#55585E] mt-1">
              {t('Grounded in live catalog, sizes, stock, and store policies.', 'پاسخ‌گو بر اساس کاتالوگ واقعی، سایزها، موجودی و قوانین فروشگاه.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConciergeOpen(false)}
            aria-label={t('Close', 'بستن')}
            className="w-9 h-9 flex items-center justify-center text-[#55585E] hover:text-[#111214]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div className="w-10 h-10 bg-[#F8F8F6] border border-[#E3E3DF] flex items-center justify-center text-[#C8102E]">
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
                    className="w-full text-start px-3.5 py-2.5 text-xs bg-[#F7F7F5] border border-[#E2E3E0] text-[#141517] hover:border-[#141517] transition-colors"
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
                <div
                  key={msg.id}
                  className={`space-y-2.5 ${msg.role === 'user' ? 'ms-8' : 'me-4'}`}
                >
                  <div
                    className={`px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#141517] text-white'
                        : 'bg-[#F7F7F5] border border-[#E2E3E0] text-[#141517]'
                    }`}
                  >
                    {msg.text}
                  </div>
                  {recProducts.length > 0 && (
                    <div className="space-y-2">
                      {recProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-3 p-2.5 border border-[#E2E3E0] bg-white"
                        >
                          <div className="w-14 shrink-0">
                            <ProductVisual
                              imageUrl={p.imageUrl}
                              plateKey={p.plateKey}
                              alt={locale === 'fa' ? p.titleFa : p.titleEn}
                              aspectClass="aspect-square"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-[#141517] truncate">
                              {locale === 'fa' ? p.titleFa : p.titleEn}
                            </p>
                            <p className="text-xs font-mono-num text-[#585B60]">
                              {money(p.basePriceCents)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                addToCart({
                                  productId: p.id,
                                  variantId: p.variants[0].id,
                                  sku: p.variants[0].sku,
                                  quantity: 1,
                                })
                              }
                              className="px-2.5 py-1.5 text-[11px] bg-[#111214] text-white hover:bg-[#C8102E]"
                            >
                              {t('Add', 'افزودن')}
                            </button>
                            <button
                              type="button"
                              aria-label={t('Open product', 'مشاهده')}
                              onClick={() => {
                                setConciergeOpen(false);
                                navigate(`/product/${p.slug}`);
                              }}
                              className="p-1.5 border border-[#E2E3E0] text-[#141517] hover:border-[#141517]"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
          {loading && (
            <div className="px-4 py-3 text-xs text-[#585B60] bg-[#F7F7F5] border border-[#E2E3E0] me-12">
              {t('Checking catalog and policies...', 'در حال بررسی کاتالوگ و موجودی...')}
            </div>
          )}
          {error && (
            <div className="px-4 py-3 text-xs text-[#B42318] bg-white border border-[#B42318]/40">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 border-t border-[#E2E3E0] flex gap-2 bg-[#F7F7F5]"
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
            className="w-11 h-11 flex items-center justify-center bg-[#111214] text-white hover:bg-[#C8102E] disabled:bg-[#C9CBC6] transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
