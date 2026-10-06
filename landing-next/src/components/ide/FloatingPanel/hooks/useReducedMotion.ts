/**
 * useReducedMotion Hook
 *
 * Detects prefers-reduced-motion media query and syncs with FloatingPanel.
 * Respects user accessibility preferences to disable animations when needed.
 */

import { useEffect, useState, useCallback } from 'react';
import { useFloatingPanelActions, useFloatingPanelState } from './useFloatingPanel';

interface ReducedMotionOptions {
  respectUserPreference?: boolean;
}

/**
 * Hook to detect and handle reduced motion preference
 */
export function useReducedMotion(options: ReducedMotionOptions = {}) {
  const { respectUserPreference = true } = options;

  const { reducedMotion: contextReducedMotion } = useFloatingPanelState();
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);

  /**
   * Detect media query on mount
   */
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Initial value
    setSystemReducedMotion(mediaQuery.matches);

    // Listener
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  /**
   * Determine final reduced motion state
   */
  const shouldReduceMotion = respectUserPreference
    ? systemReducedMotion || contextReducedMotion
    : contextReducedMotion;

  /**
   * Get safe transition duration (0 if reduced motion)
   */
  const getSafeTransitionDuration = useCallback(
    (baseDuration: number): number => {
      return shouldReduceMotion ? 0 : baseDuration;
    },
    [shouldReduceMotion]
  );

  /**
   * Get CSS animation property
   */
  const getAnimationProperty = useCallback(
    (animationName: string): string => {
      if (shouldReduceMotion) {
        return 'none';
      }
      return animationName;
    },
    [shouldReduceMotion]
  );

  return {
    shouldReduceMotion,
    systemReducedMotion,
    contextReducedMotion,
    getSafeTransitionDuration,
    getAnimationProperty,
  };
}

/**
 * Hook to check prefers-reduced-motion without context
 */
export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReduced(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReduced(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return prefersReduced;
}

/**
 * Hook to get safe animation/transition timing
 */
export function useSafeTransitionTiming(baseDuration: number = 300): number {
  const prefersReduced = usePrefersReducedMotion();
  return prefersReduced ? 0 : baseDuration;
}
