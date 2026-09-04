/**
 * Carbon API Client
 *
 * Utility functions for fetching carbon statistics and metrics from the backend.
 * Task: 3.5 Create carbon dashboard page
 */

import { useCallback } from 'react';

export interface CarbonStatsResult {
  account_id: string;
  member_id?: string;
  device_id?: string;
  period_type: 'daily' | 'weekly' | 'monthly' | 'yearly';
  total_co2_saved_kg: number;
  total_duration_seconds: number;
  activity_breakdown: Record<string, number>;
  efficiency_score: number;
  daily_data?: Array<{
    date: string;
    co2_saved_kg: number;
  }>;
  device_breakdown?: Array<{
    device_id: string;
    device_name: string;
    co2_saved_kg: number;
  }>;
}

export type CarbonPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

/**
 * Fetch carbon statistics for an account
 */
export async function fetchCarbonStats(
  accountId: string,
  period: CarbonPeriod = 'weekly',
  options?: {
    memberId?: string;
    deviceId?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<CarbonStatsResult | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) {
    console.warn('NEXT_PUBLIC_API_URL not configured');
    return null;
  }

  try {
    const params = new URLSearchParams({
      account_id: accountId,
      period,
      ...(options?.memberId && { member_id: options.memberId }),
      ...(options?.deviceId && { device_id: options.deviceId }),
      ...(options?.startDate && { start_date: options.startDate }),
      ...(options?.endDate && { end_date: options.endDate }),
    });

    const res = await fetch(`${apiUrl}/api/dashboard/carbon/stats?${params}`, {
      next: { revalidate: 300 }, // 5 minute cache
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!res.ok) {
      console.error(`Failed to fetch carbon stats: ${res.status} ${res.statusText}`);
      return null;
    }

    return (await res.json()) as CarbonStatsResult;
  } catch (error) {
    console.error('Error fetching carbon stats:', error);
    return null;
  }
}

/**
 * Hook for fetching carbon statistics
 */
export function useCarbonStats(
  accountId: string | null,
  period: CarbonPeriod = 'weekly'
) {
  const fetch = useCallback(async () => {
    if (!accountId) return null;
    return fetchCarbonStats(accountId, period);
  }, [accountId, period]);

  return fetch;
}

/**
 * Convert CO₂ saved to equivalent tree plantings
 * Based on: 1 tree absorbs ~21 kg CO₂ per year, or ~0.0575 kg per day
 */
export function calculateTreeEquivalent(coKg: number): number {
  return Math.round((coKg / 21) * 1000) / 1000;
}

/**
 * Convert CO₂ saved to equivalent km not driven
 * Based on: average car emits ~0.12 kg CO₂ per km
 */
export function calculateKmNotDriven(coKg: number): number {
  return Math.round((coKg / 0.12) * 100) / 100;
}

/**
 * Format CO₂ value with unit
 */
export function formatCO2(kg: number): string {
  if (kg < 0.001) {
    return `${(kg * 1000).toFixed(1)} g`;
  }
  return `${kg.toFixed(3)} kg`;
}

/**
 * Format duration in human-readable format
 */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

/**
 * Get color based on efficiency score
 */
export function getEfficiencyColor(score: number): string {
  if (score >= 80) return 'text-green-600 dark:text-green-400';
  if (score >= 60) return 'text-blue-600 dark:text-blue-400';
  if (score >= 40) return 'text-yellow-600 dark:text-yellow-400';
  return 'text-orange-600 dark:text-orange-400';
}

/**
 * Get activity type display name
 */
export function getActivityTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    screen_off: 'Screen Off',
    low_brightness: 'Low Brightness',
    wifi_off: 'WiFi Off',
    sleep_mode: 'Sleep Mode',
    cloud_sync_optimized: 'Optimized Sync',
    efficient_usage: 'Efficient Usage',
  };
  return labels[type] || type.replace(/_/g, ' ').toUpperCase();
}
