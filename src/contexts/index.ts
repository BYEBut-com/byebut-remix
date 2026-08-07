/**
 * Central export for all application contexts
 * 
 * This file provides a single import point for all context providers.
 * Usage:
 * ```tsx
 * import { ThemeProvider, I18nProvider, AppUIProvider } from '@/contexts';
 * 
 * function App() {
 *   return (
 *     <ThemeProvider>
 *       <I18nProvider>
 *         <AppUIProvider>
 *           <MainApp />
 *         </AppUIProvider>
 *       </I18nProvider>
 *     </ThemeProvider>
 *   );
 * }
 * ```
 */

export { ThemeContext, ThemeProvider, type ThemeType } from './ThemeContext';
export { I18nContext, I18nProvider, type I18nContextType } from './I18nContext';
export { AppUIContext, AppUIProvider, type AppUIContextType } from './AppUIContext';
