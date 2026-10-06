/**
 * Hook for interacting with Rust Sidecar Orchestrator
 *
 * This is the single source of truth for user state management.
 * All frontends (Landing, Onboarding, Dashboard) use this hook.
 * No duplicate state logic anywhere.
 */

import { useState, useCallback, useEffect } from 'react';
import type {
  UserOnboardingState,
  FlowState,
  TransitionTrigger,
  UserPreferences,
  OnboardingData,
  ApiResponse,
  InitializeUserRequest,
  TransitionRequest,
  UpdateOnboardingDataRequest,
  CanAccessResponse,
} from '@/types/rust-contracts';

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

export function useOrchestrator(userId: string | null) {
  const [state, setState] = useState<UserOnboardingState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Initialize user (first visit to landing)
   */
  const initializeUser = useCallback(
    async (preferences: UserPreferences): Promise<boolean> => {
      if (!userId) return false;

      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/orchestrator/initialize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
            preferences,
          } as InitializeUserRequest),
        });

        const data: ApiResponse<{ message: string; user_id: string }> = await response.json();

        if (!data.success) {
          throw new Error(data.error || 'Failed to initialize user');
        }

        // Fetch updated state
        await fetchState();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to initialize user');
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  /**
   * Get current user state
   */
  const fetchState = useCallback(async (): Promise<UserOnboardingState | null> => {
    if (!userId) return null;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/orchestrator/state?user_id=${userId}`);

      const data: ApiResponse<UserOnboardingState> = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch state');
      }

      setState(data.data);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch state');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  /**
   * Transition user to new state
   */
  const transition = useCallback(
    async (toState: FlowState, trigger: TransitionTrigger): Promise<UserOnboardingState | null> => {
      if (!userId) return null;

      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/orchestrator/transition`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
            to_state: toState,
            trigger,
          } as TransitionRequest),
        });

        const data: ApiResponse<UserOnboardingState> = await response.json();

        if (!data.success) {
          throw new Error(data.error || 'Failed to transition user');
        }

        setState(data.data);
        return data.data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to transition user');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  /**
   * Get next allowed states
   */
  const getNextStates = useCallback(async (): Promise<FlowState[]> => {
    if (!userId) return [];

    try {
      const response = await fetch(
        `${RUST_SIDECAR_URL}/api/orchestrator/next-states?user_id=${userId}`
      );

      const data: ApiResponse<FlowState[]> = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to get next states');
      }

      return data.data || [];
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get next states');
      return [];
    }
  }, [userId]);

  /**
   * Check if user can access a specific state
   */
  const canAccess = useCallback(
    async (requiredState: FlowState): Promise<boolean> => {
      if (!userId) return false;

      try {
        const response = await fetch(
          `${RUST_SIDECAR_URL}/api/orchestrator/can-access?user_id=${userId}&required_state=${requiredState}`
        );

        const data: ApiResponse<CanAccessResponse> = await response.json();

        if (!data.success) {
          throw new Error(data.error || 'Failed to check access');
        }

        return data.data?.can_access || false;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to check access');
        return false;
      }
    },
    [userId]
  );

  /**
   * Update onboarding data
   */
  const updateOnboardingData = useCallback(
    async (onboardingData: OnboardingData): Promise<UserOnboardingState | null> => {
      if (!userId) return null;

      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/orchestrator/onboarding-data`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
            onboarding_data: onboardingData,
          } as UpdateOnboardingDataRequest),
        });

        const data: ApiResponse<UserOnboardingState> = await response.json();

        if (!data.success) {
          throw new Error(data.error || 'Failed to update onboarding data');
        }

        setState(data.data);
        return data.data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update onboarding data');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  // Auto-fetch state on mount if userId exists
  useEffect(() => {
    if (userId) {
      fetchState();
    }
  }, [userId, fetchState]);

  return {
    state,
    isLoading,
    error,
    initializeUser,
    fetchState,
    transition,
    getNextStates,
    canAccess,
    updateOnboardingData,
    clearError: () => setError(null),
  };
}
