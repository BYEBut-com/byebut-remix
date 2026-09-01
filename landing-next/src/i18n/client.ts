'use client';

import { useRouter } from 'next/navigation';
import { usePathname } from 'next/navigation';
import { locales, defaultLocale, type Locale } from './config';

/**
 * Hook para cambiar el locale del cliente
 * Mantiene la ruta actual pero con el nuevo locale
 */
export function useChangeLocale() {
  const router = useRouter();
  const pathname = usePathname();

  return (newLocale: Locale) => {
    // Redirige al mismo path pero con el nuevo locale
    router.push(`/${newLocale}${pathname}`);
    
    // Guarda la preferencia en localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('preferred-locale', newLocale);
    }
  };
}

/**
 * Obtiene el locale guardado en localStorage
 */
export function getStoredLocale(): Locale | null {
  if (typeof window === 'undefined') return null;
  
  const stored = localStorage.getItem('preferred-locale');
  if (stored && locales.includes(stored as Locale)) {
    return stored as Locale;
  }
  
  return null;
}

/**
 * Obtiene el locale preferido (stored > navigator > default)
 */
export function getPreferredLocale(): Locale {
  // Primero intenta localStorage
  const stored = getStoredLocale();
  if (stored) return stored;

  // Luego intenta el navegador
  if (typeof window !== 'undefined' && navigator.language) {
    const lang = navigator.language.split('-')[0];
    if (locales.includes(lang as Locale)) {
      return lang as Locale;
    }
  }

  // Default fallback
  return defaultLocale;
}
