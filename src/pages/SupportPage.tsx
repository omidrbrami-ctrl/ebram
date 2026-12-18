import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AuthErrorNotice, useAuth } from '../firebase/auth';
import { OperationType, db, formatFriendlyFirestoreError, logFirestoreError } from '../firebase/config';
import { useI18n } from '../i18n';
import { useStore } from '../store/useStore';
import { SeoHead } from '../components/SeoHead';
import { CREATOR_INFO } from '../shared/catalog';
import { formatStatusLabel, formatTopicCategoryLabel } from '../shared/commerce';
import type { SupportTicket, TicketMessage } from '../types/commerce';

export function SupportPage() {
  const { user, signInWithGoogle } = useAuth();
  const { locale, formatDate, t } = useI18n();
  const { cms, pushToast, setConciergeOpen } = useStore();

  const [faqQuery, setFaqQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<string | null>(cms.faqs[0]?.id ?? null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [replyBody, setReplyBody] = useState('');

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('order');
  const [priority, setPriority] = useState<SupportTicket['priority']>('normal');
  const [orderNumber, setOrderNumber] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  const filteredFaqs = cms.faqs.filter((f) => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return true;
    return `${f.questionEn} ${f.questionFa} ${f.answerEn} ${f.answerFa}`.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!user) {
      setTickets([]);
      setSelectedId(null);
      setMessages([]);
      setReplyBody('');
      return;
    }
    let active = true;
    void (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'supportTickets'), where('userId', '==', user.uid), limit(30)),
        );
        if (!active) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
        setTickets(list);
      } catch {
        if (active) setTickets([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!selectedId || !user) {
      setMessages([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'supportTickets', selectedId, 'messages'),
            where('isInternal', '==', false),
            limit(100),
          ),
        );
        if (!active) return;
        const toMs = (val: unknown): number => {
          if (!val) return 0;
          if (val instanceof Date) return val.getTime();
          if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
            return Number((val as { seconds: number }).seconds) * 1000;
          }
          const ms = new Date(String(val)).getTime();
          return Number.isNaN(ms) ? 0 : ms;
        };
        setMessages(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TicketMessage, 'id'>) }))
            .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt)),
        );
      } catch {
        if (active) setMessages([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedId, user?.uid]);

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    if (!user.emailVerified) {
      pushToast({
        tone: 'danger',
        message: t('Please verify your email before opening a ticket.', 'لطفاً پیش از ثبت تیکت، ایمیل حساب خود را تأیید کنید.'),
      });
      return;
    }
    const cleanSubject = subject.trim();
    const cleanMessage = initialMessage.trim();
    if (cleanSubject.length < 3 || cleanMessage.length < 1) {
      pushToast({
        tone: 'danger',
        message: t('Enter a subject (at least 3 characters) and a message.', 'موضوع (حداقل ۳ کاراکتر) و متن پیام را وارد کنید.'),
      });
      return;
    }
    setSubmitting(true);
    try {
      const ticketPayload = {
        userId: user.uid,
        customerEmail: user.email,
        customerName: (user.displayName || 'Customer').slice(0, 120),
        subject: cleanSubject.slice(0, 180),
        category,
        priority,
        status: 'open' as const,
        ...(orderNumber.trim() ? { orderNumber: orderNumber.trim().slice(0, 40) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const tRef = doc(collection(db, 'supportTickets'));
      const mRef = doc(collection(db, 'supportTickets', tRef.id, 'messages'));
      const msgPayload = {
        senderUid: user.uid,
        senderName: (user.displayName || 'Customer').slice(0, 120),
        senderRole: 'customer' as const,
        body: cleanMessage.slice(0, 3000),
        isInternal: false,
        createdAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      batch.set(tRef, ticketPayload);
      batch.set(mRef, msgPayload);
      await batch.commit();
      setTickets((prev) => [{ ...ticketPayload, id: tRef.id, createdAt: new Date() }, ...prev]);
      setSelectedId(tRef.id);
      setMessages([{ ...msgPayload, id: mRef.id, createdAt: new Date() }]);
      setSubject('');
      setOrderNumber('');
      setInitialMessage('');
      pushToast({ tone: 'ok', message: t('Support ticket created.', 'تیکت پشتیبانی ثبت شد.') });
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'supportTickets');
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    } finally {
      setSubmitting(false);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReply = replyBody.trim();
    if (!user || !selectedId || !cleanReply || sendingReply) return;
    if (!user.emailVerified) {
      pushToast({
        tone: 'danger',
        message: t('Please verify your email before sending a reply.', 'لطفاً پیش از ارسال پاسخ، ایمیل حساب خود را تأیید کنید.'),
      });
      return;
    }
    const targetTicket = tickets.find((tk) => tk.id === selectedId);
    if (targetTicket?.status === 'closed') return;
    setSendingReply(true);
    try {
      const payload = {
        senderUid: user.uid,
        senderName: (user.displayName || 'Customer').slice(0, 120),
        senderRole: 'customer' as const,
        body: cleanReply.slice(0, 3000),
        isInternal: false,
        createdAt: serverTimestamp(),
      };
      const msgRef = doc(collection(db, 'supportTickets', selectedId, 'messages'));
      const batch = writeBatch(db);
      batch.set(msgRef, payload);
      batch.update(doc(db, 'supportTickets', selectedId), {
        status: 'open',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMessages((prev) => [...prev, { ...payload, id: msgRef.id, createdAt: new Date() }]);
      setTickets((prev) =>
        prev.map((tk) => (tk.id === selectedId ? { ...tk, status: 'open' } : tk)),
      );
      setReplyBody('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, `supportTickets/${selectedId}/messages`);
      pushToast({ tone: 'danger', message: formatFriendlyFirestoreError(err, locale) });
    } finally {
      setSendingReply(false);
    }
  };

  const activeTicket = tickets.find((tk) => tk.id === selectedId);

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10 pb-20 space-y-16">
      <SeoHead title={t('Support & Knowledge Base', 'پشتیبانی و راهنما')} />

      <div className="pb-8 border-b border-[#E3E3DF] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-xl">
          <h1 className="font-display text-4xl md:text-5xl font-bold uppercase text-[#111214]">
            {t('Client Support & Contact', 'مرکز پشتیبانی و تماس')}
          </h1>
          <p className="text-sm text-[#55585E]">
            {t(
              'Browse sizing and shipping answers, ask our styling concierge, call us directly, or open a tracked support ticket.',
              'پاسخ پرسش‌های متداول درباره سایز و ارسال را ببینید، با دستیار خرید گفتگو کنید، مستقیم تماس بگیرید یا تیکت ثبت کنید.',
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConciergeOpen(true)}
          className="px-5 py-2.5 text-xs font-medium border border-[#111214] hover:bg-[#111214] hover:text-white transition-colors self-start md:self-auto"
        >
          {t('Open Styling Concierge', 'گفتگو با دستیار هوشمند')}
        </button>
      </div>

      {/* Direct Contact & Creator Portfolio Banner */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white border border-[#E3E3DF] p-6 md:p-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#C8102E]">
            {t('Direct Store & Portfolio Contact', 'تماس مستقیم فروشگاه و سازنده')}
          </p>
          <h2 className="font-display text-2xl md:text-3xl font-bold uppercase text-[#111214]">
            {locale === 'fa' ? CREATOR_INFO.nameFa : CREATOR_INFO.nameEn}
          </h2>
          <p className="text-sm text-[#55585E] leading-relaxed">
            {t(
              'This Arsenal e-commerce platform was designed and engineered as a portfolio & resume showcase. Reach out for sizing guidance, order assistance, or collaboration inquiries.',
              'این فروشگاه اینترنتی آرسنال به‌عنوان پروژه نمونه‌کار و رزومه طراحی و پیاده‌سازی شده است. برای مشاوره سایز، پیگیری سفارش یا هماهنگی و همکاری مستقیم تماس بگیرید.',
            )}
          </p>
        </div>
        <div className="flex flex-col justify-center md:items-end gap-3">
          <a
            href={CREATOR_INFO.phoneHref}
            dir="ltr"
            className="inline-flex items-center gap-2.5 px-6 py-3.5 text-base font-mono-num font-medium bg-[#111214] text-white hover:bg-[#C8102E] transition-colors"
          >
            <Phone className="w-4 h-4" />
            <span>{CREATOR_INFO.phone}</span>
          </a>
          <p className="text-xs text-[#55585E]">
            {t('Available Sat–Thu · 09:00–20:00 IRST', 'پاسخ‌گویی شنبه تا پنجشنبه · ۰۹:۰۰ تا ۲۰:۰۰')}
          </p>
        </div>
      </section>

      {/* Knowledge Base */}
      <section className="space-y-5 max-w-3xl">
        <h2 className="font-display text-3xl">{t('Frequently Asked Questions', 'پرسش‌های متداول')}</h2>
        <input
          type="search"
          value={faqQuery}
          onChange={(e) => setFaqQuery(e.target.value)}
          placeholder={t('Search shipping, payments, returns, or vendors...', 'جستجو در راهنما...')}
          className="w-full px-4 py-2.5 text-sm bg-white border border-[#C9CBC6]"
        />
        <div className="divide-y divide-[#E2E3E0] border-y border-[#E2E3E0]">
          {filteredFaqs.map((f) => {
            const isOpen = openFaq === f.id;
            return (
              <div key={f.id} className="py-4">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : f.id)}
                  className="w-full text-start flex items-center justify-between gap-4 text-sm font-medium text-[#141517]"
                >
                  <span>{locale === 'fa' ? f.questionFa : f.questionEn}</span>
                  <span className="font-mono-num text-[#585B60]">{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <p className="pt-3 text-sm text-[#585B60] leading-relaxed">
                    {locale === 'fa' ? f.answerFa : f.answerEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Tickets */}
      <section className="pt-10 border-t border-[#E2E3E0] space-y-6">
        <h2 className="font-display text-3xl">{t('Support Tickets', 'تیکت‌های پشتیبانی')}</h2>
        {!user ? (
          <div className="bg-white border border-[#E2E3E0] p-8 max-w-xl space-y-4">
            <p className="text-sm text-[#585B60]">
              {t('Sign in with Google to open a ticket and follow staff replies privately.', 'برای ارسال و پیگیری تیکت پشتیبانی با حساب گوگل وارد شوید.')}
            </p>
            <AuthErrorNotice />
            <button type="button" onClick={() => void signInWithGoogle()} className="px-6 py-3 text-xs font-medium bg-[#141517] text-white">
              {t('Sign in with Google', 'ورود با گوگل')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-6">
              <form onSubmit={createTicket} className="bg-white border border-[#E2E3E0] p-6 space-y-3 text-sm">
                <h3 className="font-medium text-[#141517]">{t('New ticket', 'ثبت تیکت جدید')}</h3>
                <input required minLength={3} placeholder={t('Subject', 'موضوع')} value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 border border-[#C9CBC6]" />
                <div className="grid grid-cols-2 gap-3">
                  <select value={category} onChange={(e) => setCategory(e.target.value as SupportTicket['category'])} className="px-3 py-2 border border-[#C9CBC6] bg-white">
                    {(['order', 'shipping', 'returns', 'product', 'billing', 'vendor', 'other'] as const).map((cat) => (
                      <option key={cat} value={cat}>{formatTopicCategoryLabel(cat, locale)}</option>
                    ))}
                  </select>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as SupportTicket['priority'])} className="px-3 py-2 border border-[#C9CBC6] bg-white">
                    {(['low', 'normal', 'high', 'urgent'] as const).map((prio) => (
                      <option key={prio} value={prio}>{formatStatusLabel(prio, locale)}</option>
                    ))}
                  </select>
                </div>
                <input placeholder={t('Order number (optional)', 'شماره سفارش (اختیاری)')} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} className="w-full px-3 py-2 border border-[#C9CBC6]" />
                <textarea required rows={4} placeholder={t('Describe your inquiry...', 'توضیحات خود را بنویسید...')} value={initialMessage} onChange={(e) => setInitialMessage(e.target.value)} className="w-full px-3 py-2 border border-[#C9CBC6]" />
                <button type="submit" disabled={submitting} className="px-5 py-2.5 text-xs font-medium bg-[#141517] text-white disabled:bg-[#C9CBC6]">
                  {submitting ? t('Creating...', 'در حال ارسال...') : t('Open ticket', 'ارسال تیکت')}
                </button>
              </form>

              <div className="bg-white border border-[#E2E3E0] divide-y divide-[#E2E3E0]">
                {tickets.length === 0 ? (
                  <p className="p-5 text-xs text-[#585B60]">{t('No tickets opened yet.', 'تیکتی ثبت نشده است.')}</p>
                ) : (
                  tickets.map((tk) => (
                    <button
                      key={tk.id}
                      type="button"
                      onClick={() => setSelectedId(tk.id)}
                      className={`w-full text-start p-4 text-xs space-y-1 hover:bg-[#F7F7F5] ${
                        selectedId === tk.id ? 'bg-[#F7F7F5]' : ''
                      }`}
                    >
                      <p className="font-medium text-[#141517]">{tk.subject}</p>
                      <p className="text-[#585B60]">
                        {formatStatusLabel(tk.status, locale)} · {formatDate(tk.createdAt)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E2E3E0] p-6 min-h-[360px] flex flex-col">
              {!activeTicket ? (
                <div className="m-auto text-xs text-[#585B60]">
                  {t('Select a ticket to view the conversation thread.', 'یک تیکت را برای مشاهده گفتگو انتخاب کنید.')}
                </div>
              ) : (
                <>
                  <div className="pb-4 border-b border-[#E2E3E0]">
                    <h3 className="text-base font-medium text-[#141517]">{activeTicket.subject}</h3>
                    <p className="text-xs text-[#585B60] mt-0.5">
                      {formatStatusLabel(activeTicket.status, locale)}
                      {activeTicket.orderNumber ? ` · ${activeTicket.orderNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-96">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3.5 text-xs space-y-1 border ${
                          m.senderRole === 'staff'
                            ? 'bg-[#F8F8F6] border-[#C8102E]/40'
                            : 'bg-white border-[#E3E3DF]'
                        }`}
                      >
                        <p className="font-medium text-[#141517]">
                          {m.senderName} ({m.senderRole === 'staff' ? t('Support', 'پشتیبانی') : t('Customer', 'مشتری')})
                        </p>
                        <p className="text-[#585B60] whitespace-pre-wrap leading-relaxed">{m.body}</p>
                      </div>
                    ))}
                  </div>
                  {activeTicket.status !== 'closed' && (
                    <form onSubmit={sendReply} className="pt-3 border-t border-[#E2E3E0] flex gap-2">
                      <input
                        required
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder={t('Write a reply...', 'پاسخ خود را بنویسید...')}
                        className="flex-1 px-3 py-2 text-xs border border-[#C9CBC6]"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply}
                        className="px-4 py-2 text-xs bg-[#141517] text-white disabled:bg-[#C9CBC6]"
                      >
                        {sendingReply ? t('Sending...', 'در حال ارسال...') : t('Send', 'ارسال')}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
