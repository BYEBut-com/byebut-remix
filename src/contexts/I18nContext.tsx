/**
 * I18nContext - Internationalization Management
 * 
 * Provides language, currency, and translation state with localStorage persistence.
 * 
 * Usage:
 * ```tsx
 * <I18nProvider>
 *   <App />
 * </I18nProvider>
 * 
 * // In component:
 * const { currentLang, setCurrentLang, currentCurrency, setCurrentCurrency, t } = useI18n();
 * ```
 */

import { createContext, ReactNode, useState, useEffect } from 'react';
import { Currency, Language, translations } from '../data/i18n';

export interface I18nContextType {
  currentLang: Language;
  setCurrentLang: (lang: Language) => void;
  currentCurrency: Currency;
  setCurrentCurrency: (currency: Currency) => void;
  t: typeof translations[Language];
  allTranslations: typeof translations;
}

export const I18nContext = createContext<I18nContextType | undefined>(undefined);

/**
 * I18nProvider component
 * Manages language and currency state with localStorage persistence
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  // Initialize language from localStorage or default
  const [currentLang, setCurrentLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('byebut-lang');
    return (saved as Language) || 'es';
  });

  // Initialize currency from localStorage or default
  const [currentCurrency, setCurrentCurrencyState] = useState<Currency>(() => {
    const saved = localStorage.getItem('byebut-currency');
    return (saved as Currency) || 'ARS';
  });

  // Persist language to localStorage
  useEffect(() => {
    localStorage.setItem('byebut-lang', currentLang);
  }, [currentLang]);

  // Persist currency to localStorage
  useEffect(() => {
    localStorage.setItem('byebut-currency', currentCurrency);
  }, [currentCurrency]);

  const setCurrentLang = (lang: Language) => {
    setCurrentLangState(lang);
  };

  const setCurrentCurrency = (currency: Currency) => {
    setCurrentCurrencyState(currency);
  };

  // Get translations for current language
  const t = translations[currentLang];

  return (
    <I18nContext.Provider
      value={{
        currentLang,
        setCurrentLang,
        currentCurrency,
        setCurrentCurrency,
        t,
        allTranslations: translations,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}
