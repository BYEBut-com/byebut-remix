'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuthStore } from './auth-store';

interface ExperimentAssignment {
  experimentId: string;
  variantId: string;
  variantName: string;
  config: Record<string, unknown>;
}

interface ABTestingContextType {
  assignments: ExperimentAssignment[];
  loading: boolean;
  getVariant: (experimentId: string) => Record<string, unknown> | null;
  trackEvent: (experimentId: string, eventType: string, eventName?: string, metadata?: Record<string, unknown>) => Promise<void>;
  refreshAssignments: () => Promise<void>;
}

const ABTestingContext = createContext<ABTestingContextType | undefined>(undefined);

export function ABTestingProvider({ children }: { children: ReactNode }) {
  const [assignments, setAssignments] = useState<ExperimentAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const { user, isAuthenticated } = useAuthStore();

  // Fetch user's experiment assignments
  const fetchAssignments = async () => {
    if (!isAuthenticated || !user) {
      setAssignments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const response = await fetch('/api/ab-testing/assignments', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch assignments');
      }

      const data = await response.json();
      setAssignments(data.data || []);
    } catch (error) {
      console.error('Error fetching A/B test assignments:', error);
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  };

  // Get variant configuration for an experiment
  const getVariant = (experimentId: string): Record<string, unknown> | null => {
    const assignment = assignments.find(a => a.experimentId === experimentId);
    return assignment?.config || null;
  };

  // Track experiment event
  const trackEvent = async (
    experimentId: string,
    eventType: string,
    eventName?: string,
    metadata?: Record<string, unknown>
  ) => {
    if (!isAuthenticated || !user) return;

    try {
      const token = localStorage.getItem('auth_token');
      await fetch('/api/ab-testing/track-event', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          experimentId,
          eventType,
          eventName,
          metadata,
        }),
      });
    } catch (error) {
      console.error('Error tracking A/B test event:', error);
    }
  };

  // Refresh assignments
  const refreshAssignments = async () => {
    await fetchAssignments();
  };

  // Fetch assignments on mount and when user changes
  useEffect(() => {
    fetchAssignments();
  }, [isAuthenticated, user]);

  const value: ABTestingContextType = {
    assignments,
    loading,
    getVariant,
    trackEvent,
    refreshAssignments,
  };

  return (
    <ABTestingContext.Provider value={value}>
      {children}
    </ABTestingContext.Provider>
  );
}

export function useABTesting() {
  const context = useContext(ABTestingContext);
  if (context === undefined) {
    throw new Error('useABTesting must be used within an ABTestingProvider');
  }
  return context;
}