/**
 * useI18n - Custom hook for accessing i18n context
 * 
 * Provides easy access to language, currency, and translation state.
 * Throws error if used outside I18nProvider.
 * 
 * Usage:
 * ```tsx
 * const { currentLang, setCurrentLang, currentCurrency, setCurrentCurrency, t } = useI18n();
 * 
 * // Use translations
 * <h1>{t.family.hero.title}</h1>
 * ```
 */

import { useContext } from 'react';
import { I18nContext } from '../../contexts/I18nContext';

export function useI18n() {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error('useI18n must be used within an <I18nProvider>');
  }

  return context;
}
