/**
 * ThemeContext - Dark/Light Mode Management
 * 
 * Provides application-wide theme state with localStorage persistence.
 * Automatically applies theme class to document root for CSS targeting.
 * 
 * Usage:
 * ```tsx
 * <ThemeProvider>
 *   <App />
 * </ThemeProvider>
 * 
 * // In component:
 * const { theme, setTheme } = useTheme();
 * ```
 */

import { createContext, ReactNode, useState, useEffect } from 'react';

export type ThemeType = 'light' | 'dark';

interface ThemeContextType {
  theme: ThemeType;
  setTheme: (theme: ThemeType) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/**
 * ThemeProvider component
 * Manages theme state with localStorage persistence
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeType>(() => {
    // Try to load from localStorage
    const stored = localStorage.getItem('byebut_latam_theme');
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }

    // Fallback to system preference
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }

    return 'light';
  });

  // Persist theme to localStorage and apply to DOM
  useEffect(() => {
    localStorage.setItem('byebut_latam_theme', theme);

    // Apply theme class to document root for CSS targeting
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const setTheme = (newTheme: ThemeType) => {
    setThemeState(newTheme);
  };

  const toggleTheme = () => {
    setThemeState((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
