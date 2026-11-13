/**
 * AccessibleButton - Botón con mejor accesibilidad
 * Incluye focus states visibles, ARIA labels y soporte de teclado
 */

import { Button } from '@/components/ui/button';
import { forwardRef, ButtonHTMLAttributes, useEffect } from 'react';

interface AccessibleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label'?: string;
  'aria-describedby'?: string;
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost';
  size?: 'md' | 'sm' | 'lg' | 'icon';
}

export const AccessibleButton = forwardRef<HTMLButtonElement, AccessibleButtonProps>(
  ({ 'aria-label': ariaLabel, 'aria-describedby': ariaDescribedby, className, ...props }, ref) => {
    return (
      <Button
        ref={ref}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
        className={`focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary ${className || ''}`}
        {...props}
      />
    );
  }
);

AccessibleButton.displayName = 'AccessibleButton';

/**
 * FocusVisibleTrap - Componente para atrapar el foco dentro de un modal
 */
export function FocusVisibleTrap({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      const focusableElements = document.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      const firstElement = focusableElements[0] as HTMLElement;
      const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          lastElement.focus();
          e.preventDefault();
        }
      } else {
        if (document.activeElement === lastElement) {
          firstElement.focus();
          e.preventDefault();
        }
      }
    };

    document.addEventListener('keydown', handleTab);
    return () => document.removeEventListener('keydown', handleTab);
  }, []);

  return <>{children}</>;
}

/**
 * SkipLink - Link para saltar al contenido principal (accesibilidad)
 */
export function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded"
    >
      Saltar al contenido principal
    </a>
  );
}
