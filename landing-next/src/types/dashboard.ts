/**
 * Dashboard Types - Centralized type definitions for dashboard components
 */

export interface FamilyChild {
  id: string | number;
  child_name?: string;
  name?: string | undefined; // For backward compatibility
  age?: number;
  avatar_url?: string;
  daily_limit_minutes?: number;
  is_paused?: boolean;
  device_type?: 'android' | 'ios' | 'windows' | 'macos';
  curfew_enabled?: boolean;
  app_limits_enabled?: boolean;
  content_filtering_enabled?: boolean;
  created_at?: string;
  updated_at?: string;
  // Additional properties for compatibility with existing code
  status?: 'active' | 'paused';
  enforcementStatus?: 'pending' | 'active' | 'disabled' | 'error';
  deviceId?: string;
  device?: string;
  screenTimeToday?: number | null;
  screenTimeLimit?: number | null;
  lastSeenAt?: string | null;
  isTransitioning?: boolean;
}

// Re-export SwarmDecision from types/swarm.ts for consistency
export type {
  SwarmDecision,
  SwarmAutonomyLevel,
  SwarmDecisionHistory,
  SwarmAutonomyState,
  SwarmError,
} from './swarm';

export interface DashboardPanelType {
  main: 'main';
  gamification: 'gamification';
  co2: 'co2';
  esg: 'esg';
  enterprise: 'enterprise';
  analytics: 'analytics';
  family: 'family';
  communication: 'communication';
  'swarm-ai': 'swarm-ai';
}

export type PanelType = keyof DashboardPanelType;
