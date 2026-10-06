'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useABTesting } from '@/contexts/ab-testing-context';

interface UseAbTestOptions {
  experimentId: string;
  autoTrack?: boolean;
}

interface UseAbTestResult {
  variant: Record<string, unknown> | null;
  variantId: string | null;
  isLoading: boolean;
  trackEvent: (
    eventType: string,
    eventName?: string,
    metadata?: Record<string, unknown>
  ) => Promise<void>;
  isInControl: boolean;
}

/**
 * Hook for A/B testing individual experiments
 *
 * Usage:
 * ```tsx
 * const { variant, trackEvent, isInControl } = useAbTest({
 *   experimentId: 'signup_form_length',
 *   autoTrack: true,
 * });
 *
 * if (variant?.showCompanyName) {
 *   // Show company name field
 * }
 * ```
 */
export function useAbTest({ experimentId, autoTrack = false }: UseAbTestOptions): UseAbTestResult {
  const { assignments, getVariant, trackEvent: contextTrackEvent } = useABTesting();
  const { user, isAuthenticated } = useAuthStore();
  const [isLoading, setIsLoading] = useState(true);
  const [variantId, setVariantId] = useState<string | null>(null);

  // Get variant for this experiment
  const variant = getVariant(experimentId);

  // Find the variant ID for this experiment
  const assignment = assignments.find((a) => a.experimentId === experimentId);
  const currentVariantId = assignment?.variantId || null;

  // Determine if user is in control group
  const isInControl = assignment?.variantName?.toLowerCase().includes('control') || false;

  // Track view event when component mounts (if autoTrack is enabled)
  useEffect(() => {
    if (autoTrack && isAuthenticated && variant && !isLoading) {
      contextTrackEvent(experimentId, 'view', undefined, {
        timestamp: new Date().toISOString(),
      });
    }
  }, [autoTrack, isAuthenticated, variant, isLoading, experimentId, contextTrackEvent]);

  // Update loading state and variant ID when assignments change
  useEffect(() => {
    setIsLoading(false);
    setVariantId(currentVariantId);
  }, [assignments, currentVariantId]);

  // Wrapper for trackEvent with experimentId pre-filled
  const trackEvent = async (
    eventType: string,
    eventName?: string,
    metadata?: Record<string, unknown>
  ) => {
    await contextTrackEvent(experimentId, eventType, eventName, {
      ...metadata,
      variantId: currentVariantId,
    });
  };

  return {
    variant,
    variantId: currentVariantId,
    isLoading,
    trackEvent,
    isInControl,
  };
}

/**
 * Hook for getting all active experiments
 */
export function useActiveExperiments() {
  const { assignments, loading } = useABTesting();

  return {
    experiments: assignments,
    loading,
    hasExperiments: assignments.length > 0,
  };
}

/**
 * Hook for checking if user is in any experiment
 */
export function useIsInExperiment(experimentId: string): boolean {
  const { assignments } = useABTesting();
  return assignments.some((a) => a.experimentId === experimentId);
}

/**
 * Hook for getting experiment variant name
 */
export function useExperimentVariant(experimentId: string): string | null {
  const { assignments } = useABTesting();
  const assignment = assignments.find((a) => a.experimentId === experimentId);
  return assignment?.variantName || null;
}
