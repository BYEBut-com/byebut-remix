/**
 * Theme Store - Zustand
 *
 * Gestiona el tema (light/dark) con localStorage persistence.
 * Soporta preferencias del sistema y persistencia manual.
 *
 * Usage:
 * ```tsx
 * const { theme, setTheme, toggleTheme } = useThemeStore();
 * ```
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  systemTheme: 'light' | 'dark';
  setSystemTheme: (theme: 'light' | 'dark') => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'system',
      systemTheme: 'light',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => {
          if (state.theme === 'dark') return { theme: 'light' };
          if (state.theme === 'light') return { theme: 'dark' };
          return { theme: state.systemTheme === 'dark' ? 'light' : 'dark' };
        }),
      setSystemTheme: (systemTheme) => set({ systemTheme }),
    }),
    {
      name: 'byebut-theme',
      partialize: (state) => ({ theme: state.theme }),
    }
  )
);

// Hook para obtener el tema efectivo (resolving 'system')
export function useEffectiveTheme() {
  const { theme, systemTheme } = useThemeStore();

  if (theme === 'system') {
    return systemTheme;
  }

  return theme;
}

// Alias for backward compatibility
export function useContextTheme() {
  return useThemeStore();
}
