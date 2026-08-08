'use client';

import { useEffect } from 'react';
import { useThemeStore, useEffectiveTheme } from '@/contexts/theme-store';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme, setSystemTheme } = useThemeStore();

  // Detectar preferencia del sistema
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    // Set initial theme
    setSystemTheme(mediaQuery.matches ? 'dark' : 'light');

    // Listen for changes
    mediaQuery.addEventListener('change', handleChange);
    
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, [setSystemTheme]);

  // Aplicar clase de tema al document
  useEffect(() => {
    const effectiveTheme = useEffectiveTheme();
    const root = document.documentElement;
    
    root.classList.remove('light', 'dark');
    root.classList.add(effectiveTheme);
  }, [theme]);

  return <>{children}</>;
}
