import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Currency, Locale } from '../types/commerce';
import { formatMoney as sharedFormatMoney, formatNumber as sharedFormatNumber } from '../shared/commerce';

const STORAGE_LOCALE = 'arsenal_locale_v1';
const STORAGE_CURRENCY = 'arsenal_currency_v1';

interface I18nContextValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  isRtl: boolean;
  currency: Currency;
  setLocale: (loc: Locale) => void;
  setCurrency: (cur: Currency) => void;
  t: (en: string, fa: string) => string;
  money: (usdCents: number) => string;
  num: (value: number) => string;
  formatDate: (value: unknown) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LOCALE);
      if (saved === 'en' || saved === 'fa') return saved;
      return 'fa';
    } catch {
      return 'fa';
    }
  });

  const [currency, setCurrencyState] = useState<Currency>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CURRENCY);
      if (saved === 'USD' || saved === 'EUR' || saved === 'GBP' || saved === 'AED' || saved === 'IRR') {
        return saved;
      }
      return 'USD';
    } catch {
      return 'USD';
    }
  });

  useEffect(() => {
    const dir = locale === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(STORAGE_LOCALE, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CURRENCY, currency);
    } catch {
      // ignore storage errors
    }
  }, [currency]);

  const setLocale = useCallback((loc: Locale) => setLocaleState(loc), []);
  const setCurrency = useCallback((cur: Currency) => setCurrencyState(cur), []);
  const t = useCallback((en: string, fa: string) => (locale === 'fa' ? fa : en), [locale]);
  const money = useCallback(
    (usdCents: number) => sharedFormatMoney(usdCents, currency, locale),
    [currency, locale],
  );
  const num = useCallback((value: number) => sharedFormatNumber(value, locale), [locale]);

  const formatDate = useCallback(
    (value: unknown) => {
      if (!value) return '—';
      let date: Date | null = null;
      if (value instanceof Date) {
        date = value;
      } else if (typeof value === 'string' || typeof value === 'number') {
        date = new Date(value);
      } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
        const fn = (value as { toDate?: () => Date }).toDate;
        if (typeof fn === 'function') date = fn();
      } else if (typeof value === 'object' && value !== null && 'seconds' in value) {
        const sec = Number((value as { seconds?: number }).seconds);
        if (Number.isFinite(sec)) date = new Date(sec * 1000);
      }
      if (!date || Number.isNaN(date.getTime())) return '—';
      return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(date);
    },
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir: locale === 'fa' ? 'rtl' : 'ltr',
      isRtl: locale === 'fa',
      currency,
      setLocale,
      setCurrency,
      t,
      money,
      num,
      formatDate,
    }),
    [locale, currency, setLocale, setCurrency, t, money, num, formatDate],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
