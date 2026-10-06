/**
 * A/B Testing Service - Experiment Management
 *
 * Purpose:
 * - Manage A/B experiments and variants
 * - Track user assignments and experiment events
 * - Integrate with PostHog for analytics
 * - Provide statistical analysis and experiment results
 *
 * Requirements: FASE 5 - A/B testing framework for optimization
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface Experiment {
  id: string;
  name: string;
  description: string;
  status: 'draft' | 'running' | 'paused' | 'completed';
  type: 'ui' | 'copy' | 'pricing' | 'feature' | 'onboarding';
  targetMetric: string; // e.g., 'conversion_rate', 'click_through_rate', 'sign_up_rate'
  variants: ExperimentVariant[];
  trafficAllocation: number; // Percentage of traffic to include (0-100)
  startDate: string;
  endDate?: string;
  sampleSize?: number;
  minSampleSize?: number;
  statisticalSignificance: number; // e.g., 0.95 for 95% confidence
  enabled: boolean;
}

export interface ExperimentVariant {
  id: string;
  name: string;
  description: string;
  allocation: number; // Percentage of traffic (0-100)
  isControl: boolean;
  config: Record<string, unknown>; // Variant-specific configuration
}

export interface ExperimentAssignment {
  id: string;
  userId: string;
  experimentId: string;
  variantId: string;
  assignedAt: string;
  convertedAt?: string;
  events: ExperimentEvent[];
}

export interface ExperimentEvent {
  id: string;
  assignmentId: string;
  eventType: 'view' | 'click' | 'conversion' | 'custom';
  eventName?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface ExperimentResult {
  experimentId: string;
  variantResults: VariantResult[];
  winner?: string;
  statisticalSignificance: boolean;
  confidence: number;
  sampleSize: number;
  duration: number;
  recommendation: string;
}

export interface VariantResult {
  variantId: string;
  variantName: string;
  sampleSize: number;
  conversionRate: number;
  uplift?: number;
  confidenceInterval?: {
    lower: number;
    upper: number;
  };
  pValue?: number;
  isSignificant: boolean;
  isControl?: boolean;
}

// ─── Default Experiments ─────────────────────────────────────────────────────

const DEFAULT_EXPERIMENTS: Experiment[] = [
  {
    id: 'signup_form_length',
    name: 'Signup Form Length',
    description: 'Test impact of form field count on signup conversion',
    status: 'draft',
    type: 'ui',
    targetMetric: 'sign_up_rate',
    trafficAllocation: 100,
    startDate: new Date().toISOString(),
    statisticalSignificance: 0.95,
    minSampleSize: 1000,
    enabled: true,
    variants: [
      {
        id: 'control',
        name: 'Long Form (Current)',
        description: 'Current signup form with all fields',
        allocation: 50,
        isControl: true,
        config: {
          showCompanyName: true,
          showIndustry: true,
          showCompanySize: true,
        },
      },
      {
        id: 'variant_a',
        name: 'Short Form',
        description: 'Minimal signup form with only essential fields',
        allocation: 50,
        isControl: false,
        config: {
          showCompanyName: false,
          showIndustry: false,
          showCompanySize: false,
        },
      },
    ],
  },
  {
    id: 'cta_button_color',
    name: 'CTA Button Color',
    description: 'Test different CTA button colors for conversion',
    status: 'draft',
    type: 'ui',
    targetMetric: 'click_through_rate',
    trafficAllocation: 50,
    startDate: new Date().toISOString(),
    statisticalSignificance: 0.95,
    minSampleSize: 500,
    enabled: true,
    variants: [
      {
        id: 'control',
        name: 'Blue (Current)',
        description: 'Current blue CTA button',
        allocation: 50,
        isControl: true,
        config: {
          color: '#4F46E5',
          text: 'Comenzar',
        },
      },
      {
        id: 'variant_a',
        name: 'Green',
        description: 'Green CTA button',
        allocation: 25,
        isControl: false,
        config: {
          color: '#10B981',
          text: 'Comenzar',
        },
      },
      {
        id: 'variant_b',
        name: 'Red',
        description: 'Red CTA button',
        allocation: 25,
        isControl: false,
        config: {
          color: '#EF4444',
          text: 'Comenzar',
        },
      },
    ],
  },
  {
    id: 'pricing_display',
    name: 'Pricing Page Layout',
    description: 'Test different pricing page layouts',
    status: 'draft',
    type: 'pricing',
    targetMetric: 'conversion_rate',
    trafficAllocation: 100,
    startDate: new Date().toISOString(),
    statisticalSignificance: 0.95,
    minSampleSize: 2000,
    enabled: true,
    variants: [
      {
        id: 'control',
        name: '3 Cards (Current)',
        description: 'Current 3-card pricing layout',
        allocation: 50,
        isControl: true,
        config: {
          layout: 'cards',
          showAnnualToggle: true,
        },
      },
      {
        id: 'variant_a',
        name: 'Table Layout',
        description: 'Table-based pricing comparison',
        allocation: 50,
        isControl: false,
        config: {
          layout: 'table',
          showAnnualToggle: true,
        },
      },
    ],
  },
];

// ─── Experiment Management ───────────────────────────────────────────────────

/**
 * Get all active experiments
 */
export function getActiveExperiments(): Experiment[] {
  const now = new Date();
  return DEFAULT_EXPERIMENTS.filter((exp) => {
    if (!exp.enabled) return false;
    if (exp.status !== 'running') return false;

    const startDate = new Date(exp.startDate);
    if (startDate > now) return false;

    if (exp.endDate) {
      const endDate = new Date(exp.endDate);
      if (endDate < now) return false;
    }

    return true;
  });
}

/**
 * Get experiment by ID
 */
export function getExperimentById(experimentId: string): Experiment | null {
  return DEFAULT_EXPERIMENTS.find((exp) => exp.id === experimentId) || null;
}

/**
 * Assign user to experiment variant
 */
export async function assignUserToExperiment(
  userId: string,
  experimentId: string
): Promise<{ variantId: string; isNewAssignment: boolean } | null> {
  try {
    const experiment = getExperimentById(experimentId);
    if (!experiment) return null;

    // Check if user already has an assignment
    const { data: existingAssignment } = await supabaseAdmin
      .from('experiment_assignments')
      .select('*')
      .eq('user_id', userId)
      .eq('experiment_id', experimentId)
      .single();

    if (existingAssignment) {
      return {
        variantId: existingAssignment.variant_id,
        isNewAssignment: false,
      };
    }

    // Assign user to variant based on allocation
    const variantId = assignVariant(userId, experiment.variants);

    // Create assignment record
    const { error } = await supabaseAdmin.from('experiment_assignments').insert({
      user_id: userId,
      experiment_id: experimentId,
      variant_id: variantId,
      assigned_at: new Date().toISOString(),
    });

    if (error) {
      console.error('[ABTesting] Error creating assignment:', error);
      return null;
    }

    // Track assignment in PostHog
    await trackPostHogEvent(userId, '$experiment_started', {
      experiment_id: experimentId,
      variant_id: variantId,
      experiment_name: experiment.name,
    });

    return {
      variantId,
      isNewAssignment: true,
    };
  } catch (error) {
    console.error('[ABTesting] Error assigning user to experiment:', error);
    return null;
  }
}

/**
 * Assign user to variant based on allocation and user ID
 */
function assignVariant(userId: string, variants: ExperimentVariant[]): string {
  // Use hash of user ID for consistent assignment
  const hash = hashString(userId);
  const randomValue = hash % 100; // 0-99

  let cumulativeAllocation = 0;
  for (const variant of variants) {
    cumulativeAllocation += variant.allocation;
    if (randomValue < cumulativeAllocation) {
      return variant.id;
    }
  }

  // Fallback to control if allocation doesn't sum to 100
  return variants.find((v) => v.isControl)?.id || variants[0]?.id || '';
}

/**
 * Simple hash function for consistent assignment
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

/**
 * Track experiment event
 */
export async function trackExperimentEvent(
  userId: string,
  experimentId: string,
  eventType: ExperimentEvent['eventType'],
  eventName?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    // Get user's assignment
    const { data: assignment } = await supabaseAdmin
      .from('experiment_assignments')
      .select('*')
      .eq('user_id', userId)
      .eq('experiment_id', experimentId)
      .single();

    if (!assignment) return;

    // Track event in database
    const { error } = await supabaseAdmin.from('experiment_events').insert({
      assignment_id: assignment.id,
      event_type: eventType,
      event_name: eventName,
      metadata,
      timestamp: new Date().toISOString(),
    });

    if (error) {
      console.error('[ABTesting] Error tracking event:', error);
    }

    // Track conversion if this is a conversion event
    if (eventType === 'conversion' && !assignment.converted_at) {
      await supabaseAdmin
        .from('experiment_assignments')
        .update({ converted_at: new Date().toISOString() })
        .eq('id', assignment.id);

      // Track conversion in PostHog
      await trackPostHogEvent(userId, '$experiment_conversion', {
        experiment_id: experimentId,
        variant_id: assignment.variant_id,
        event_name: eventName,
      });
    }

    // Track generic event in PostHog
    await trackPostHogEvent(userId, '$experiment_event', {
      experiment_id: experimentId,
      variant_id: assignment.variant_id,
      event_type: eventType,
      event_name: eventName,
      ...metadata,
    });
  } catch (error) {
    console.error('[ABTesting] Error tracking experiment event:', error);
  }
}

/**
 * Track event in PostHog
 */
async function trackPostHogEvent(
  userId: string,
  eventName: string,
  properties: Record<string, unknown>
): Promise<void> {
  try {
    // PostHog client-side tracking is handled in the frontend
    // This is a placeholder for server-side PostHog integration if needed
    // For now, we'll just log the event
    console.log(`[PostHog] Event: ${eventName}`, { userId, ...properties });
  } catch (error) {
    console.error('[ABTesting] Error tracking PostHog event:', error);
  }
}

// ─── Experiment Analysis ─────────────────────────────────────────────────────

/**
 * Calculate experiment results
 */
export async function calculateExperimentResults(
  experimentId: string
): Promise<ExperimentResult | null> {
  try {
    const experiment = getExperimentById(experimentId);
    if (!experiment) return null;

    // Get all assignments for this experiment
    const { data: assignments } = await supabaseAdmin
      .from('experiment_assignments')
      .select('*')
      .eq('experiment_id', experimentId);

    if (!assignments || assignments.length === 0) {
      return null;
    }

    // Calculate results for each variant
    const variantResults: VariantResult[] = experiment.variants.map((variant) => {
      const variantAssignments = assignments.filter((a) => a.variant_id === variant.id);
      const sampleSize = variantAssignments.length;
      const conversions = variantAssignments.filter((a) => a.converted_at).length;
      const conversionRate = sampleSize > 0 ? (conversions / sampleSize) * 100 : 0;

      // Calculate uplift against control
      const controlVariant = experiment.variants.find((v) => v.isControl);
      let uplift: number | undefined;

      if (controlVariant && variant.id !== controlVariant.id) {
        const controlAssignments = assignments.filter((a) => a.variant_id === controlVariant.id);
        const controlConversions = controlAssignments.filter((a) => a.converted_at).length;
        const controlRate =
          controlAssignments.length > 0
            ? (controlConversions / controlAssignments.length) * 100
            : 0;

        if (controlRate > 0) {
          uplift = ((conversionRate - controlRate) / controlRate) * 100;
        }
      }

      return {
        variantId: variant.id,
        variantName: variant.name,
        sampleSize,
        conversionRate,
        uplift,
        isSignificant: false, // Would need statistical calculation
      };
    });

    // Determine winner (variant with highest conversion rate)
    const sortedResults = [...variantResults].sort((a, b) => b.conversionRate - a.conversionRate);
    const winner = sortedResults[0]?.variantId;

    // Calculate experiment duration
    const firstAssignment = assignments.sort(
      (a, b) => new Date(a.assigned_at).getTime() - new Date(b.assigned_at).getTime()
    )[0];

    const lastAssignment = assignments.sort(
      (a, b) => new Date(b.assigned_at).getTime() - new Date(a.assigned_at).getTime()
    )[0];

    const duration =
      firstAssignment && lastAssignment
        ? Math.ceil(
            (new Date(lastAssignment.assigned_at).getTime() -
              new Date(firstAssignment.assigned_at).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0;

    return {
      experimentId,
      variantResults,
      winner,
      statisticalSignificance: false, // Would need proper statistical test
      confidence: 0,
      sampleSize: assignments.length,
      duration,
      recommendation: generateRecommendation(variantResults, winner),
    };
  } catch (error) {
    console.error('[ABTesting] Error calculating experiment results:', error);
    return null;
  }
}

/**
 * Generate recommendation based on results
 */
function generateRecommendation(variantResults: VariantResult[], winner?: string): string {
  if (!winner) {
    return 'Insufficient data to determine winner';
  }

  const winningVariant = variantResults.find((v) => v.variantId === winner);
  const controlVariant = variantResults.find((v) => v.isControl);

  if (!winningVariant || !controlVariant) {
    return 'Unable to generate recommendation';
  }

  const uplift = winningVariant.uplift || 0;

  if (uplift > 10) {
    return `Strong winner: ${winningVariant.variantName} shows ${uplift.toFixed(1)}% uplift. Recommend implementing as default.`;
  } else if (uplift > 5) {
    return `Moderate winner: ${winningVariant.variantName} shows ${uplift.toFixed(1)}% uplift. Consider implementing with monitoring.`;
  } else if (uplift > 0) {
    return `Slight winner: ${winningVariant.variantName} shows ${uplift.toFixed(1)}% uplift. Difference may not be statistically significant.`;
  } else {
    return 'No clear winner. Consider running experiment longer or testing different variants.';
  }
}

/**
 * Get user's active experiment assignments
 */
export async function getUserAssignments(userId: string): Promise<ExperimentAssignment[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from('experiment_assignments')
      .select('*')
      .eq('user_id', userId);

    if (error) {
      console.error('[ABTesting] Error fetching user assignments:', error);
      return [];
    }

    // Get events for each assignment
    const assignmentsWithEvents = await Promise.all(
      (data || []).map(async (assignment) => {
        const { data: events } = await supabaseAdmin
          .from('experiment_events')
          .select('*')
          .eq('assignment_id', assignment.id);

        return {
          ...assignment,
          events: events || [],
        };
      })
    );

    return assignmentsWithEvents;
  } catch (error) {
    console.error('[ABTesting] Error fetching user assignments:', error);
    return [];
  }
}

/**
 * Get variant configuration for user
 */
export async function getVariantConfig(
  userId: string,
  experimentId: string
): Promise<Record<string, unknown> | null> {
  try {
    const assignment = await assignUserToExperiment(userId, experimentId);

    if (!assignment) return null;

    const experiment = getExperimentById(experimentId);
    if (!experiment) return null;

    const variant = experiment.variants.find((v) => v.id === assignment.variantId);
    if (!variant) return null;

    return variant.config;
  } catch (error) {
    console.error('[ABTesting] Error getting variant config:', error);
    return null;
  }
}

export default {
  getActiveExperiments,
  getExperimentById,
  assignUserToExperiment,
  trackExperimentEvent,
  calculateExperimentResults,
  getUserAssignments,
  getVariantConfig,
  DEFAULT_EXPERIMENTS,
};
