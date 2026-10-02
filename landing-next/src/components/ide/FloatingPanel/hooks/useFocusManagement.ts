/**
 * useFocusManagement Hook
 * 
 * Manages focus behavior for the FloatingPanel:
 * - Focus trap: Keeps focus within the panel when open (modal mode)
 * - Return focus: Returns focus to FAB or trigger element on close
 * - Tab order: Ensures proper Tab navigation within and out of panel
 * 
 * WCAG 2.1 AA Compliance:
 * - Focus must be visible (outline)
 * - Focus must be trapped in modals (overlay mode on mobile)
 * - Focus must return when modal closes
 * - Tab order must be logical and visible
 */

import { useEffect, useRef, useCallback } from 'react';
import type { Breakpoint, PanelMode } from '../types';

interface UseFocusManagementOptions {
  isExpanded: boolean;
  mode: PanelMode;
  breakpoint: Breakpoint;
  onCollapse?: () => void;
}

interface FocusableElement {
  element: HTMLElement;
  tabIndex: number;
}

/**
 * Get all focusable elements within a container
 */
function getFocusableElements(container: HTMLElement): FocusableElement[] {
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const elements = Array.from(container.querySelectorAll(selector)) as HTMLElement[];
  return elements
    .filter((el) => {
      // Ensure element is visible
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    })
    .map((el) => ({
      element: el,
      tabIndex: el.tabIndex || 0,
    }));
}

/**
 * Focus trap implementation for modal dialogs
 */
function createFocusTrap(container: HTMLElement): () => void {
  const focusableElements = getFocusableElements(container);
  if (focusableElements.length === 0) return () => {};

  const firstElement = focusableElements[0].element;
  const lastElement = focusableElements[focusableElements.length - 1].element;

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;

    const activeEl = document.activeElement as HTMLElement;

    // Shift+Tab on first element -> focus last
    if (e.shiftKey && activeEl === firstElement) {
      e.preventDefault();
      lastElement.focus();
      return;
    }

    // Tab on last element -> focus first
    if (!e.shiftKey && activeEl === lastElement) {
      e.preventDefault();
      firstElement.focus();
      return;
    }
  };

  // Focus first element on trap activation
  setTimeout(() => firstElement.focus(), 0);

  container.addEventListener('keydown', handleKeyDown);

  return () => {
    container.removeEventListener('keydown', handleKeyDown);
  };
}

/**
 * Hook for managing focus behavior
 */
export function useFocusManagement({
  isExpanded,
  mode,
  breakpoint,
  onCollapse,
}: UseFocusManagementOptions) {
  const panelRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const focusTrapCleanupRef = useRef<(() => void) | null>(null);

  // Store reference to trigger element (FAB or expand button)
  const setTriggerRef = useCallback((el: HTMLElement | null) => {
    triggerRef.current = el;
  }, []);

  // Handle focus trap in modal mode
  useEffect(() => {
    // Only apply focus trap in overlay mode (mobile)
    const isModal = mode === 'overlay' && breakpoint === 'mobile';

    if (isExpanded && isModal && panelRef.current) {
      // Cleanup any existing trap
      if (focusTrapCleanupRef.current) {
        focusTrapCleanupRef.current();
      }

      // Create new trap
      focusTrapCleanupRef.current = createFocusTrap(panelRef.current);

      return () => {
        if (focusTrapCleanupRef.current) {
          focusTrapCleanupRef.current();
          focusTrapCleanupRef.current = null;
        }
      };
    }
  }, [isExpanded, mode, breakpoint]);

  // Handle return focus on collapse
  useEffect(() => {
    if (!isExpanded && triggerRef.current) {
      // Delay to ensure collapse animation completes
      const timeout = setTimeout(() => {
        triggerRef.current?.focus();

        // Announce focus return to screen readers
        const announcement = document.createElement('div');
        announcement.setAttribute('role', 'status');
        announcement.setAttribute('aria-live', 'polite');
        announcement.className = 'sr-only';
        announcement.textContent = 'Panel closed. Focus returned to expand button.';
        document.body.appendChild(announcement);

        setTimeout(() => document.body.removeChild(announcement), 1000);
      }, 350); // Match animation duration

      return () => clearTimeout(timeout);
    }
  }, [isExpanded]);

  // Store panel ref for focus trap
  const setPanelRef = useCallback((el: HTMLElement | null) => {
    panelRef.current = el;
  }, []);

  // Handle ESC key to close panel (accessibility standard)
  useEffect(() => {
    if (!isExpanded) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCollapse?.();
      }
    };

    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isExpanded, onCollapse]);

  return {
    panelRef: setPanelRef,
    triggerRef: setTriggerRef,
  };
}

/**
 * Hook to ensure proper Tab order in split mode (panel doesn't trap focus)
 */
export function useTabOrder(
  panelRef: React.RefObject<HTMLElement>,
  isExpanded: boolean,
  mode: PanelMode,
) {
  useEffect(() => {
    if (!panelRef.current || !isExpanded || mode !== 'split') return;

    // In split mode, Tab should flow naturally from editor to panel
    // Ensure panel has proper tabindex for programmatic focus
    const focusableElements = getFocusableElements(panelRef.current);
    
    // Mark first focusable element in panel
    if (focusableElements.length > 0) {
      focusableElements[0].element.setAttribute('data-panel-first-focusable', 'true');
    }

    return () => {
      focusableElements.forEach((item) => {
        item.element.removeAttribute('data-panel-first-focusable');
      });
    };
  }, [panelRef, isExpanded, mode]);
}
