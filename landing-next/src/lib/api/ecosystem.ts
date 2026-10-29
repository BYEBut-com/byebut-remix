/**
 * Ecosystem Fusion Engine API Client
 *
 * Handles communication with the Ecosystem Fusion Engine backend
 * for sustainable actions, impact tracking, and predictor metrics.
 */

import { request, ApiResponse } from '../api';

// ============================================================================
// TYPES
// ============================================================================

export type DeviceType = 'desktop' | 'laptop' | 'mobile' | 'tablet' | 'server';

export type SustainableActionType =
  | 'screen_time_reduction'
  | 'energy_efficiency'
  | 'carbon_offset'
  | 'wellness_achievement';

export interface SustainableAction {
  action_type: SustainableActionType;
  user_id: string;
  device_type?: DeviceType;
  minutes_reduced?: number;
  kwh_saved?: number;
  co2_offset_kg?: number;
  achievement_type?: string;
  timestamp?: string;
}

export interface FusionResult {
  action_id: string;
  user_id: string;

  // Wellbeing metrics
  screen_time_minutes_reduced: number;
  wellness_score_impact: number;

  // Energy metrics
  kwh_avoided: number;
  device_type: string;

  // Carbon metrics
  co2_saved_kg: number;
  co2_saved_tonnes: number;
  carbon_credits_generated: number;

  // Token rewards
  bye_tokens_earned: number;
  bye_token_transaction_id?: string;

  // ESG verification
  merkle_root?: string;
  esg_report_id?: string;

  // Revenue tracking
  bye_price_usd: number;
  revenue_usd: number;

  created_at: string;
}

export interface UserEcosystemImpact {
  user_id: string;
  period: 'daily' | 'weekly' | 'monthly';

  // Total impact
  total_screen_time_minutes_reduced: number;
  total_kwh_avoided: number;
  total_co2_saved_kg: number;
  total_co2_saved_tonnes: number;
  total_carbon_credits: number;
  total_bye_tokens_earned: number;
  total_revenue_usd: number;
  wellness_score: number;

  // Breakdown by action type
  screen_time_actions: number;
  energy_efficiency_actions: number;
  carbon_offset_actions: number;
  wellness_achievements: number;

  // Comparison with average
  vs_average_screen_time: number; // percentage
  vs_average_energy: number; // percentage
  vs_average_carbon: number; // percentage

  // ROI metrics
  roi_by_action_type: Record<string, number>; // revenue / processing_time

  // Historical data for charts
  historical_data: {
    date: string;
    screen_time_reduced: number;
    kwh_avoided: number;
    co2_saved_kg: number;
    carbon_credits: number;
    tokens_earned: number;
    wellness_score: number;
  }[];

  updated_at: string;
}

export interface PredictionAccuracyMetrics {
  domain: string;
  total_predictions: number;
  correct_predictions: number;
  accuracy_pct: number;
  confidence_avg: number;
  confidence_stddev: number;
  variance_pct: number;
  cost_estimate_accuracy_pct: number;
  impact_estimate_accuracy_pct: number;
  last_updated: string;
}

export interface AutoTuneResponse {
  success: boolean;
  message: string;
  thresholds_adjusted: boolean;
  new_thresholds?: {
    confidence_adjustment_factor: number;
    impact_weight_adjustment: number;
    risk_weight_adjustment: number;
    effort_weight_adjustment: number;
  };
  last_updated: string;
}

export interface AnomalyAlert {
  anomaly_id: string;
  domain: string;
  detected_at: string;
  variance_pct: number;
  expected_value: number;
  actual_value: number;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

// ============================================================================
// API CLIENT
// ============================================================================

export const ecosystemApi = {
  /**
   * Process a sustainable action through the Ecosystem Fusion Engine
   */
  processAction: (action: SustainableAction): Promise<ApiResponse<FusionResult>> =>
    request<FusionResult>('POST', '/api/v1/ecosystem/actions', action),

  /**
   * Get user's ecosystem impact metrics
   */
  getImpact: (
    userId: string,
    period: 'daily' | 'weekly' | 'monthly' = 'weekly'
  ): Promise<ApiResponse<UserEcosystemImpact>> =>
    request<UserEcosystemImpact>(
      'GET',
      `/api/v1/ecosystem/impact/${userId}?period=${period}`,
      undefined,
      { cache: true, cacheTTL: 60000 } // 1 minute cache
    ),

  /**
   * Get predictor accuracy metrics
   */
  getPredictorMetrics: (): Promise<ApiResponse<PredictionAccuracyMetrics[]>> =>
    request<PredictionAccuracyMetrics[]>(
      'GET',
      '/api/v1/predictions/metrics/all-domains',
      undefined,
      { cache: true, cacheTTL: 30000 } // 30 second cache
    ),

  /**
   * Get predictor metrics for a specific domain
   */
  getPredictorMetricsByDomain: (
    domain: string
  ): Promise<ApiResponse<PredictionAccuracyMetrics>> =>
    request<PredictionAccuracyMetrics>(
      'GET',
      `/api/v1/predictions/metrics/domain/${domain}`,
      undefined,
      { cache: true, cacheTTL: 30000 }
    ),

  /**
   * Auto-tune the prediction engine
   */
  autoTunePredictor: (): Promise<ApiResponse<AutoTuneResponse>> =>
    request<AutoTuneResponse>('POST', '/api/v1/predictions/tune'),

  /**
   * Get detected anomalies (unknown unknowns)
   */
  getAnomalies: (userId?: string): Promise<ApiResponse<AnomalyAlert[]>> =>
    request<AnomalyAlert[]>(
      'GET',
      userId ? `/api/v1/predictions/anomalies?user_id=${userId}` : '/api/v1/predictions/anomalies',
      undefined,
      { cache: true, cacheTTL: 60000 }
    ),

  /**
   * Get carbon credits balance
   */
  getCarbonCredits: (userId: string): Promise<ApiResponse<{ balance: number; history: any[] }>> =>
    request<{ balance: number; history: any[] }>(
      'GET',
      `/api/v1/ecosystem/carbon-credits/${userId}`,
      undefined,
      { cache: true, cacheTTL: 120000 } // 2 minute cache
    ),

  /**
   * Get token balance
   */
  getTokenBalance: (userId: string): Promise<ApiResponse<{ balance: number; transactions: any[] }>> =>
    request<{ balance: number; transactions: any[] }>(
      'GET',
      `/api/v1/ecosystem/tokens/${userId}`,
      undefined,
      { cache: true, cacheTTL: 120000 }
    ),
};
