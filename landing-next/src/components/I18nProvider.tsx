'use client';

import { NextIntlClientProvider } from 'next-intl';
import { useEffect, useState } from 'react';
import allMessages from '@/i18n/messages.json';

type Locale = 'en' | 'es' | 'pt';

interface I18nProviderProps {
  children: React.ReactNode;
}

const defaultLocale: Locale = 'es';

export function I18nProvider({ children }: I18nProviderProps) {
  const [messages, setMessages] = useState<Record<string, unknown>>(
    allMessages[defaultLocale] || {}
  );
  const [locale, setLocale] = useState<Locale>(defaultLocale);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const validLocales: Locale[] = ['en', 'es', 'pt'];
    const pathLocale = window.location.pathname.split('/')[1];
    const fallbackLocale = navigator.language?.startsWith('en')
      ? 'en'
      : navigator.language?.startsWith('pt')
        ? 'pt'
        : defaultLocale;
    const detectedLocale: Locale = validLocales.includes(pathLocale as Locale)
      ? (pathLocale as Locale)
      : validLocales.includes(fallbackLocale as Locale)
        ? fallbackLocale
        : defaultLocale;

    document.documentElement.lang = detectedLocale;
    document.documentElement.dir = 'ltr';

    setMessages(allMessages[detectedLocale] || allMessages[defaultLocale] || {});
    setLocale(detectedLocale);
  }, []);

  return (
    <NextIntlClientProvider messages={messages} locale={locale}>
      {children}
    </NextIntlClientProvider>
  );
}
