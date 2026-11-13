/**
 * useBehaviorTracking - Hook para tracking de comportamiento del usuario en tiempo real
 *
 * Rastrea:
 * - Scroll depth (profundidad de scroll)
 * - Time on page (tiempo en página)
 * - Mouse movements (movimientos de mouse)
 * - Click patterns (patrones de clic)
 *
 * Integration with: useLandingPredictor -> personalize()
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export interface BehaviorMetrics {
  scroll_depth: number; // 0.0 to 1.0
  time_on_page: number; // seconds
  mouse_movement_count: number;
  click_count: number;
  current_section: string;
}

export interface BehaviorTrackingOptions {
  onBehaviorChange?: (metrics: BehaviorMetrics) => void;
  personalizeThreshold?: number; // Trigger personalize every X seconds
  scrollThreshold?: number; // Trigger personalize at scroll depth X
}

export function useBehaviorTracking(options: BehaviorTrackingOptions = {}) {
  const {
    onBehaviorChange,
    personalizeThreshold = 30, // Default: personalize every 30 seconds
    scrollThreshold = 0.5, // Default: personalize at 50% scroll
  } = options;

  const [metrics, setMetrics] = useState<BehaviorMetrics>({
    scroll_depth: 0,
    time_on_page: 0,
    mouse_movement_count: 0,
    click_count: 0,
    current_section: 'hero',
  });

  const startTimeRef = useRef(Date.now());
  const mouseMovementCountRef = useRef(0);
  const clickCountRef = useRef(0);
  const lastPersonalizeTimeRef = useRef(0);
  const hasTriggeredScrollPersonalizeRef = useRef(false);
  const metricsRef = useRef<BehaviorMetrics>({
    scroll_depth: 0,
    time_on_page: 0,
    mouse_movement_count: 0,
    click_count: 0,
    current_section: 'hero',
  });

  // Mantener ref sincronizado sin re-suscribir listeners en cada update
  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  // Track scroll depth
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const scrollDepth = docHeight > 0 ? scrollTop / docHeight : 0;

      // Detect current section based on scroll depth
      let currentSection = 'hero';
      if (scrollDepth < 0.15) {
        currentSection = 'hero';
      } else if (scrollDepth < 0.35) {
        currentSection = 'segment-selector';
      } else if (scrollDepth < 0.55) {
        currentSection = 'benefits';
      } else if (scrollDepth < 0.75) {
        currentSection = 'innovation-motors';
      } else if (scrollDepth < 0.9) {
        currentSection = 'pricing';
      } else {
        currentSection = 'footer';
      }

      setMetrics((prev) => ({
        ...prev,
        scroll_depth: Math.min(scrollDepth, 1),
        current_section: currentSection,
      }));

      // Trigger personalize at scroll threshold (once)
      if (scrollDepth >= scrollThreshold && !hasTriggeredScrollPersonalizeRef.current) {
        hasTriggeredScrollPersonalizeRef.current = true;
        onBehaviorChange?.({
          ...metricsRef.current,
          scroll_depth: scrollDepth,
          current_section: currentSection,
        });
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [scrollThreshold, onBehaviorChange]);

  // Track time on page
  useEffect(() => {
    const interval = setInterval(() => {
      const timeOnPage = (Date.now() - startTimeRef.current) / 1000;

      setMetrics((prev) => ({
        ...prev,
        time_on_page: timeOnPage,
      }));

      // Trigger personalize at time threshold
      const timeSinceLastPersonalize = timeOnPage - lastPersonalizeTimeRef.current;
      if (timeSinceLastPersonalize >= personalizeThreshold) {
        lastPersonalizeTimeRef.current = timeOnPage;
        onBehaviorChange?.({ ...metricsRef.current, time_on_page: timeOnPage });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [personalizeThreshold, onBehaviorChange]);

  // Track mouse movements
  useEffect(() => {
    const handleMouseMove = () => {
      mouseMovementCountRef.current += 1;
    };

    const handleMouseClick = () => {
      clickCountRef.current += 1;
      setMetrics((prev) => ({
        ...prev,
        click_count: clickCountRef.current,
      }));
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('click', handleMouseClick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('click', handleMouseClick);
    };
  }, []);

  // Update mouse movement count periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        ...prev,
        mouse_movement_count: mouseMovementCountRef.current,
      }));
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  return {
    metrics,
    resetTracking: useCallback(() => {
      startTimeRef.current = Date.now();
      mouseMovementCountRef.current = 0;
      clickCountRef.current = 0;
      lastPersonalizeTimeRef.current = 0;
      hasTriggeredScrollPersonalizeRef.current = false;
      setMetrics({
        scroll_depth: 0,
        time_on_page: 0,
        mouse_movement_count: 0,
        click_count: 0,
        current_section: 'hero',
      });
    }, []),
  };
}
