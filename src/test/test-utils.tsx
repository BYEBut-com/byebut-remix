/**
 * Test Utilities - Helpers for testing with Contexts
 * 
 * Provides wrapper components and utilities for testing components
 * that depend on Context providers.
 */

import { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { ThemeProvider } from '../contexts/ThemeContext';
import { I18nProvider } from '../contexts/I18nContext';
import { AppUIProvider } from '../contexts/AppUIContext';

/**
 * Custom render function that wraps components with all providers
 * 
 * Usage:
 * ```tsx
 * import { renderWithProviders } from '@/test/test-utils';
 * 
 * test('component renders with providers', () => {
 *   renderWithProviders(<MyComponent />);
 *   // assertions...
 * });
 * ```
 */
interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {}

export function renderWithProviders(
  ui: ReactElement,
  options?: CustomRenderOptions
) {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <ThemeProvider>
        <I18nProvider>
          <AppUIProvider>
            {children}
          </AppUIProvider>
        </I18nProvider>
      </ThemeProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...options });
}

/**
 * Export all testing library utilities for convenience
 */
export * from '@testing-library/react';
export { renderWithProviders as render };
