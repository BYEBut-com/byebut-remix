/**
 * useBreakpoint Hook
 * 
 * Detects viewport breakpoint and syncs with FloatingPanel context.
 * Auto-collapses panel on mobile, handles responsive mode switching.
 */

import { useEffect, useCallback } from 'react';
import { useFloatingPanelActions, useFloatingPanelState } from './useFloatingPanel';
import { BREAKPOINTS, getBreakpoint } from '../constants';
import type { Breakpoint } from '../types';

interface BreakpointOptions {
  throttleMs?: number;
}

/**
 * Hook to manage breakpoint detection and responsive behavior
 */
export function useBreakpoint(options: BreakpointOptions = {}) {
  const { throttleMs = 250 } = options;

  const { setBreakpoint, collapse } = useFloatingPanelActions();
  const { isExpanded, breakpoint: currentBreakpoint } = useFloatingPanelState();

  /**
   * Handle window resize with throttling
   */
  const handleWindowResize = useCallback(() => {
    const newBreakpoint = getBreakpoint(window.innerWidth);

    // If breakpoint changed, update context
    if (newBreakpoint !== currentBreakpoint) {
      setBreakpoint(newBreakpoint);

      // Auto-collapse on mobile
      if (newBreakpoint === 'mobile' && isExpanded) {
        collapse();
        console.log('[FloatingPanel] Auto-collapsed on mobile breakpoint');
      }
    }
  }, [currentBreakpoint, isExpanded, setBreakpoint, collapse]);

  /**
   * Throttled resize handler
   */
  useEffect(() => {
    let throttleTimer: NodeJS.Timeout | null = null;
    let isThrottled = false;

    const onResize = () => {
      if (isThrottled) return;

      isThrottled = true;
      handleWindowResize();

      throttleTimer = setTimeout(() => {
        isThrottled = false;
      }, throttleMs);
    };

    // Initial check
    handleWindowResize();

    // Add listener
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (throttleTimer) {
        clearTimeout(throttleTimer);
      }
    };
  }, [handleWindowResize, throttleMs]);

  /**
   * Get current breakpoint info
   */
  const getBreakpointInfo = useCallback(() => {
    const width = window.innerWidth;
    const height = window.innerHeight;

    return {
      breakpoint: getBreakpoint(width),
      width,
      height,
      isMobile: width < BREAKPOINTS.mobile,
      isTablet: width >= BREAKPOINTS.mobile && width < BREAKPOINTS.tablet,
      isDesktop: width >= BREAKPOINTS.tablet,
    };
  }, []);

  return {
    currentBreakpoint,
    isMobile: currentBreakpoint === 'mobile',
    isTablet: currentBreakpoint === 'tablet',
    isDesktop: currentBreakpoint === 'desktop',
    getBreakpointInfo,
  };
}

/**
 * Hook to query specific breakpoint
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(query);

    // Initial value
    setMatches(mediaQuery.matches);

    // Listener
    const handleChange = (e: MediaQueryListEvent) => {
      setMatches(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, [query]);

  return matches;
}

/**
 * Hook to check if viewport is mobile
 */
export function useIsMobile(): boolean {
  return useMediaQuery(`(max-width: ${BREAKPOINTS.mobile - 1}px)`);
}

/**
 * Hook to check if viewport is tablet or larger
 */
export function useIsTabletOrLarger(): boolean {
  return useMediaQuery(`(min-width: ${BREAKPOINTS.mobile}px)`);
}

// Fix: Import React
import React from 'react';
