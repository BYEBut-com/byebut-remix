/**
 * useKeyboardNavigation Hook
 * 
 * Manages keyboard navigation for the FloatingPanel:
 * - Arrow keys: Left/Right to resize in split mode
 * - Arrow keys: Up/Down for content scrolling (fallback to default)
 * - Tab navigation: Handled by focus trap in modal mode
 * - ESC: Close panel (handled in useFocusManagement)
 * 
 * WCAG 2.1 AA Compliance:
 * - All functionality available via keyboard (WCAG 2.1.1 Keyboard)
 * - Keyboard shortcuts are discoverable (aria-describedby)
 * - Arrow keys work on interactive elements
 */

import { useEffect, useCallback, useRef } from 'react';
import type { PanelMode } from '../types';

interface UseKeyboardNavigationOptions {
  isExpanded: boolean;
  mode: PanelMode;
  resizeHandleRef?: React.RefObject<HTMLDivElement | null>;
  onArrowKeyResize?: (direction: 'left' | 'right', amount: number) => void;
}

const ARROW_KEY_RESIZE_INCREMENT = 20; // pixels per key press
const ARROW_KEY_RESIZE_INCREMENT_LARGE = 50; // pixels per Shift+key press

/**
 * Hook for keyboard navigation and shortcuts
 */
export function useKeyboardNavigation({
  isExpanded,
  mode,
  resizeHandleRef,
  onArrowKeyResize,
}: UseKeyboardNavigationOptions) {
  const lastArrowKeyTimeRef = useRef<number>(0);
  const arrowKeyDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Only handle if panel is visible
      if (!isExpanded) return;

      const now = Date.now();
      const timeSinceLastKey = now - lastArrowKeyTimeRef.current;

      // Debounce rapid key presses (50ms)
      if (timeSinceLastKey < 50) return;

      // Left/Right arrow: resize in split mode
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && mode === 'split') {
        e.preventDefault();

        // Check if focus is on resize handle or panel (not in input/textarea)
        const activeEl = document.activeElement;
        const isEditableElement =
          activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;

        if (isEditableElement) return; // Don't intercept in form fields

        // Determine resize direction and amount
        const isLeft = e.key === 'ArrowLeft';
        const amount = e.shiftKey
          ? ARROW_KEY_RESIZE_INCREMENT_LARGE
          : ARROW_KEY_RESIZE_INCREMENT;

        lastArrowKeyTimeRef.current = now;
        onArrowKeyResize?.(isLeft ? 'left' : 'right', amount);

        // Announce to screen readers
        const direction = isLeft ? 'narrower' : 'wider';
        const announcement = document.createElement('div');
        announcement.setAttribute('role', 'status');
        announcement.setAttribute('aria-live', 'polite');
        announcement.className = 'sr-only';
        announcement.textContent = `Panel resized ${direction}. ${amount}px adjustment.`;
        document.body.appendChild(announcement);

        // Clear debounce
        if (arrowKeyDebounceRef.current) {
          clearTimeout(arrowKeyDebounceRef.current);
        }

        // Remove announcement after delay
        arrowKeyDebounceRef.current = setTimeout(() => {
          document.body.removeChild(announcement);
          arrowKeyDebounceRef.current = null;
        }, 2000);

        return;
      }

      // Up/Down arrow: default scrolling behavior (don't prevent)
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // Natural behavior in scrollable regions
        return;
      }

      // Ctrl+Plus/Minus: zoom (standard browser behavior, don't intercept)
      if ((e.key === '+' || e.key === '-') && (e.ctrlKey || e.metaKey)) {
        return;
      }
    },
    [isExpanded, mode, onArrowKeyResize],
  );

  // Attach keyboard listener
  useEffect(() => {
    if (!isExpanded) return;

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (arrowKeyDebounceRef.current) {
        clearTimeout(arrowKeyDebounceRef.current);
      }
    };
  }, [isExpanded, handleKeyDown]);

  return {
    // Handler can be attached to resize handle for direct interaction
    resizeHandleKeyDown: handleKeyDown,
  };
}

/**
 * Helper to create keyboard shortcut documentation string
 */
export function getKeyboardShortcutsHelp(mode: PanelMode): string {
  if (mode === 'split') {
    return 'Keyboard shortcuts: Arrow Left/Right to resize, Escape to close panel. Hold Shift for larger adjustments.';
  }
  return 'Keyboard shortcuts: Tab to navigate, Escape to close panel, Tab+Shift to navigate backwards.';
}

/**
 * Hook to attach keyboard shortcuts help to element
 */
export function useKeyboardShortcutsHelp(mode: PanelMode, elementRef?: React.RefObject<HTMLElement>) {
  const helpText = getKeyboardShortcutsHelp(mode);

  useEffect(() => {
    if (elementRef?.current) {
      // Add aria-describedby pointing to keyboard shortcuts description
      const helpId = `keyboard-shortcuts-${Math.random().toString(36).substr(2, 9)}`;
      const helpElement = document.createElement('span');
      helpElement.id = helpId;
      helpElement.className = 'sr-only';
      helpElement.textContent = helpText;

      document.body.appendChild(helpElement);
      elementRef.current.setAttribute('aria-describedby', helpId);

      return () => {
        if (helpElement.parentNode) {
          helpElement.parentNode.removeChild(helpElement);
        }
        elementRef.current?.removeAttribute('aria-describedby');
      };
    }
  }, [mode, helpText, elementRef]);
}
