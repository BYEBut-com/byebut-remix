'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from './config';

/**
 * Hook para obtener el locale actual
 */
export function useCurrentLocale(): Locale {
  return useLocale() as Locale;
}

/**
 * Hook para obtener las traducciones
 */
export function useI18n() {
  return useTranslations();
}

/**
 * Hook para obtener el locale actual y las traducciones
 */
export function useI18nContext() {
  const locale = useCurrentLocale();
  const t = useI18n();

  return {
    locale,
    t,
    isEnglish: locale === 'en',
    isSpanish: locale === 'es' || locale === 'es-UY',
    isPortuguese: locale === 'pt',
    isUruguay: locale === 'es-UY',
  };
}

/**
 * Obtener el nombre del idioma en el idioma local
 */
export function getLocaleName(locale: Locale): string {
  const names: Record<Locale, string> = {
    en: 'English',
    es: 'Español',
    'es-UY': 'Español (Uruguay)',
    pt: 'Português',
  };
  return names[locale];
}
