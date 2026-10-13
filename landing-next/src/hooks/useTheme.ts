'use client';

import { useState, useEffect } from 'react';

export type Theme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'ide-theme';

/**
 * Hook para gestionar el tema (dark/light) del IDE
 *
 * - Persiste preferencia en localStorage
 * - Aplica clase CSS al elemento <html>
 * - Soporta preferencia del sistema operativo
 */
export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(() => {
    // Evita hydration mismatch en Next.js
    if (typeof window === 'undefined') return 'dark';

    // 1. Verificar localStorage
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }

    // 2. Verificar preferencia del sistema
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }

    // 3. Default: dark
    return 'dark';
  });

  const [mounted, setMounted] = useState(false);

  // Aplicar clase CSS al documento
  useEffect(() => {
    setMounted(true);

    if (typeof window === 'undefined') return;

    const html = document.documentElement;

    // Remover ambas clases
    html.classList.remove('theme-dark', 'theme-light');

    // Agregar clase actual
    html.classList.add(`theme-${theme}`);

    // Persistir en localStorage
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return { theme, toggleTheme, mounted };
};
