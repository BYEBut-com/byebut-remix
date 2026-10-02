/**
 * useWindowResize Hook
 * 
 * Generic window resize listener with throttling and cleanup.
 * Provides viewport dimensions and resize callbacks.
 */

import { useEffect, useCallback, useState, useRef } from 'react';

interface WindowSize {
  width: number;
  height: number;
}

interface UseWindowResizeOptions {
  throttleMs?: number;
  onResize?: (size: WindowSize) => void;
  onResizeThrottled?: (size: WindowSize) => void;
}

/**
 * Hook to track window size with optional throttling
 */
export function useWindowResize(options: UseWindowResizeOptions = {}) {
  const { throttleMs = 250, onResize, onResizeThrottled } = options;

  const [windowSize, setWindowSize] = useState<WindowSize>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const throttleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isThrottledRef = useRef(false);

  /**
   * Handle resize event
   */
  const handleResize = useCallback(() => {
    const newSize: WindowSize = {
      width: window.innerWidth,
      height: window.innerHeight,
    };

    // Always update state
    setWindowSize(newSize);

    // Call immediate callback if provided
    if (onResize) {
      onResize(newSize);
    }

    // Throttled callback
    if (onResizeThrottled && !isThrottledRef.current) {
      isThrottledRef.current = true;
      onResizeThrottled(newSize);

      throttleTimerRef.current = setTimeout(() => {
        isThrottledRef.current = false;
      }, throttleMs);
    }
  }, [throttleMs, onResize, onResizeThrottled]);

  /**
   * Attach listener on mount, cleanup on unmount
   */
  useEffect(() => {
    // Initial measurement
    handleResize();

    // Add listener
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);

      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
      }
    };
  }, [handleResize]);

  return {
    windowSize,
    width: windowSize.width,
    height: windowSize.height,
    isPortrait: windowSize.height > windowSize.width,
    isLandscape: windowSize.width > windowSize.height,
  };
}

/**
 * Hook to debounce window resize (instead of throttle)
 */
export function useWindowResizeDebounced(
  callback: (size: WindowSize) => void,
  delayMs: number = 300,
) {
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleResize = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        callback({
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }, delayMs);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [callback, delayMs]);
}

/**
 * Hook to detect orientation changes
 */
export function useOrientationChange(
  onOrientationChange?: (isPortrait: boolean) => void,
) {
  const [isPortrait, setIsPortrait] = useState(
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : true,
  );

  useEffect(() => {
    const handleOrientationChange = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortrait(portrait);

      if (onOrientationChange) {
        onOrientationChange(portrait);
      }
    };

    // Listen to both resize and orientation change events
    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('resize', handleOrientationChange);

    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.removeEventListener('resize', handleOrientationChange);
    };
  }, [onOrientationChange]);

  return {
    isPortrait,
    isLandscape: !isPortrait,
  };
}
