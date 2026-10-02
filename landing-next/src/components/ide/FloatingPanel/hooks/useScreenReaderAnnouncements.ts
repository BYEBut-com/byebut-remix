/**
 * useScreenReaderAnnouncements Hook
 * 
 * Manages screen reader announcements for panel state changes:
 * - Expansion/collapse events
 * - Keyboard navigation feedback
 * - Focus management announcements
 * - Status updates
 * 
 * WCAG 2.1 AA Compliance:
 * - Status messages announced via aria-live (4.1.3)
 * - Different politeness levels for different contexts
 * - Automatic cleanup on unmount
 */

import { useEffect, useCallback, useRef } from 'react';
import type { PanelMode, Breakpoint } from '../types';
import {
  announcePanelExpanded,
  announcePanelCollapsed,
  announceKeyboardShortcuts,
  cleanupAnnouncements,
} from '../utils/screenReaderAnnouncements';

interface UseScreenReaderAnnouncementsOptions {
  isExpanded: boolean;
  mode: PanelMode;
  breakpoint: Breakpoint;
}

/**
 * Hook to manage screen reader announcements for panel state changes
 */
export function useScreenReaderAnnouncements({
  isExpanded,
  mode,
  breakpoint,
}: UseScreenReaderAnnouncementsOptions) {
  const previousStateRef = useRef({ isExpanded: false, mode });

  // Announce panel expansion
  useEffect(() => {
    const wasExpanded = previousStateRef.current.isExpanded;
    const previousMode = previousStateRef.current.mode;

    if (isExpanded && !wasExpanded) {
      // Panel just expanded
      announcePanelExpanded(mode);
      announceKeyboardShortcuts(mode);
    } else if (!isExpanded && wasExpanded) {
      // Panel just collapsed
      announcePanelCollapsed();
    } else if (isExpanded && mode !== previousMode) {
      // Mode changed (e.g., window resize from split to overlay)
      announcePanelExpanded(mode);
      announceKeyboardShortcuts(mode);
    }

    previousStateRef.current = { isExpanded, mode };
  }, [isExpanded, mode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAnnouncements();
    };
  }, []);
}

/**
 * Hook to announce state changes from FloatingPanel context
 */
export function useStateChangeAnnouncements(
  state: {
    isExpanded: boolean;
    mode: PanelMode;
    breakpoint: Breakpoint;
    panelWidth?: number;
    editorWidth?: number;
  },
  triggerAnnouncement?: (message: string) => void,
) {
  const previousStateRef = useRef(state);

  useEffect(() => {
    const prev = previousStateRef.current;

    // Panel expansion/collapse
    if (state.isExpanded !== prev.isExpanded) {
      if (state.isExpanded) {
        triggerAnnouncement?.(`Agent panel expanded in ${state.mode} mode`);
      } else {
        triggerAnnouncement?.('Agent panel collapsed');
      }
    }

    // Mode change
    if (state.mode !== prev.mode) {
      triggerAnnouncement?.(
        `Layout changed to ${state.mode} mode. ${state.mode === 'split' ? 'Use arrow keys to resize.' : 'Tab to navigate within the panel.'}`,
      );
    }

    // Breakpoint change
    if (state.breakpoint !== prev.breakpoint) {
      triggerAnnouncement?.(
        `Screen size changed to ${state.breakpoint}. Layout adjusted.`,
      );
    }

    // Dimension changes (announce significant resizes)
    if (state.panelWidth && prev.panelWidth && Math.abs(state.panelWidth - prev.panelWidth) > 50) {
      const direction = state.panelWidth > prev.panelWidth ? 'wider' : 'narrower';
      const pixelDelta = Math.abs(state.panelWidth - prev.panelWidth);
      triggerAnnouncement?.(`Panel resized ${direction} by ${pixelDelta} pixels`);
    }

    previousStateRef.current = state;
  }, [state, triggerAnnouncement]);
}
