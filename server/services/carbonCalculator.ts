/**
 * Carbon Calculation Engine
 * Task: 3.1 Implement carbon calculation engine
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §8.1 CO₂ Calculation Factors
 */

// ── Factors ──────────────────────────────────────────────────────────────────

export const CARBON_FACTORS: Record<string, number> = {
  screen_off:        0.02,   // kg CO₂/hour saved by turning screen off
  low_brightness:    0.01,   // kg CO₂/hour at low brightness vs full
  sleep_mode:        0.015,  // kg CO₂/hour in sleep mode
  charging_off_peak: 0.008,  // kg CO₂/hour charging off-peak (grid mix benefit)
  wifi_vs_cellular:  0.005,  // kg CO₂/hour using WiFi instead of cellular
};

export const DEVICE_MULTIPLIERS: Record<string, number> = {
  phone:    1.0,
  tablet:   1.3,
  computer: 2.5,
  smart_tv: 3.0,
  console:  2.8,
};

export const TIME_MULTIPLIERS: Record<string, number> = {
  peak:     1.2,  // 7am-10pm
  standard: 1.0,  // default
  off_peak: 0.7,  // 10pm-7am
};

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CarbonInput {
  activity_type: string;       // key of CARBON_FACTORS
  device_type: string;         // key of DEVICE_MULTIPLIERS
  duration_minutes: number;
  hour_of_day?: number;        // 0-23, used to pick time multiplier
}

export interface CarbonResult {
  co2_saved_kg: number;
  activity_type: string;
  device_type: string;
  duration_minutes: number;
  calculation_factors: {
    base_factor: number;
    device_multiplier: number;
    time_multiplier: number;
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getTimeMultiplier(hour?: number): number {
  if (hour === undefined) return TIME_MULTIPLIERS.standard;
  if (hour >= 7 && hour < 22) return TIME_MULTIPLIERS.peak;
  return TIME_MULTIPLIERS.off_peak;
}

// ── Main calculator ───────────────────────────────────────────────────────────

/**
 * Calculate CO₂ saved for a given activity.
 *
 * Properties:
 * - Property 5: identical inputs → identical output (deterministic)
 * - Property 6: co2_saved_kg >= 0 always
 */
export function calculateCarbonSaved(input: CarbonInput): CarbonResult {
  const baseFactor = CARBON_FACTORS[input.activity_type] ?? 0;
  const deviceMultiplier = DEVICE_MULTIPLIERS[input.device_type] ?? 1.0;
  const timeMultiplier = getTimeMultiplier(input.hour_of_day);

  const durationHours = Math.max(0, input.duration_minutes) / 60;
  const co2_saved_kg = Math.max(0, baseFactor * deviceMultiplier * timeMultiplier * durationHours);

  return {
    co2_saved_kg: parseFloat(co2_saved_kg.toFixed(6)),
    activity_type: input.activity_type,
    device_type: input.device_type,
    duration_minutes: input.duration_minutes,
    calculation_factors: {
      base_factor: baseFactor,
      device_multiplier: deviceMultiplier,
      time_multiplier: timeMultiplier,
    },
  };
}

/**
 * Calculate equivalents (trees planted, km not driven).
 *
 * Property 10: deterministic formula for equivalents.
 * - 1 tree absorbs ~21g CO₂/day → 1 kg = 47.6 tree·days
 * - Avg car emits ~158g CO₂/km → 1 kg = 6.33 km
 */
export function calculateEquivalents(co2_saved_kg: number): {
  tree_days: number;
  km_not_driven: number;
} {
  return {
    tree_days: parseFloat((co2_saved_kg * 47.6).toFixed(2)),
    km_not_driven: parseFloat((co2_saved_kg * 6.33).toFixed(2)),
  };
}

/**
 * Generate AI-style carbon recommendations based on device types present.
 * Difficulty: easy | medium | hard
 * 
 * Property 27: For any AI recommendation generated, it SHALL have a difficulty value of 
 *   easy, medium, or hard AND an estimated potential_savings_kg_per_day >= 0
 */
export interface CarbonRecommendation {
  type: string;
  title: string;
  description: string;
  potential_savings_kg_per_day: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

/**
 * Analyze user's recent carbon logs to detect usage patterns.
 * This identifies which behaviors are most prevalent to make tailored recommendations.
 */
export interface CarbonPattern {
  has_high_brightness: boolean;
  has_extended_sleep_time: boolean;
  has_weak_off_peak_usage: boolean;
  has_desktop_usage: boolean;
  has_smart_tv_usage: boolean;
  average_daily_co2_saved: number;
}

/**
 * Analyze carbon logs over the past 30 days to detect patterns.
 * Returns flags indicating which behavior patterns are present.
 * 
 * @param logs - Array of carbon logs from the past 30 days
 * @returns Pattern analysis object
 */
export function analyzeCarbonPatterns(logs: Array<{
  activity_type: string;
  device_type: string;
  duration_minutes?: number;
  co2_saved_kg?: number;
}>): CarbonPattern {
  const activityCounts: Record<string, number> = {};
  const deviceCounts: Record<string, number> = {};
  let totalCO2 = 0;
  const totalDays = 30; // assume 30-day window

  logs.forEach((log) => {
    activityCounts[log.activity_type] = (activityCounts[log.activity_type] || 0) + 1;
    deviceCounts[log.device_type] = (deviceCounts[log.device_type] || 0) + 1;
    totalCO2 += log.co2_saved_kg || 0;
  });

  return {
    has_high_brightness: (activityCounts['low_brightness'] || 0) < (logs.length * 0.3),
    has_extended_sleep_time: (activityCounts['sleep_mode'] || 0) < (logs.length * 0.2),
    has_weak_off_peak_usage: (activityCounts['charging_off_peak'] || 0) < (logs.length * 0.1),
    has_desktop_usage: (deviceCounts['computer'] || 0) > 0,
    has_smart_tv_usage: (deviceCounts['smart_tv'] || 0) > 0,
    average_daily_co2_saved: Math.max(0, totalCO2 / totalDays),
  };
}

/**
 * Generate personalized AI recommendations based on analyzed carbon patterns.
 * 
 * Task: 3.6 Implement AI recommendations engine
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §8.2 Carbon Calculator (AI Recommendations)
 * Requirements: 29.1-29.10
 * 
 * Property 27: Each recommendation has difficulty (easy/medium/hard) and 
 *   potential_savings_kg_per_day >= 0
 * 
 * @param patterns - Analyzed carbon usage patterns
 * @returns Array of 3+ tailored recommendations
 */
export function generateCarbonRecommendations(patterns: CarbonPattern): CarbonRecommendation[] {
  const recommendations: CarbonRecommendation[] = [];

  // Recommendation 1: Auto-brightness for computers (easy)
  if (patterns.has_desktop_usage && patterns.has_high_brightness) {
    recommendations.push({
      type: 'enable_auto_brightness',
      title: 'Enable Auto-Brightness on Computer',
      description:
        'Automatic brightness adjustment can reduce screen power consumption by up to 40% in bright environments. ' +
        'This is the easiest way to cut your computer\'s energy usage.',
      potential_savings_kg_per_day: 0.05,
      difficulty: 'easy',
    });
  }

  // Recommendation 2: Schedule sleep times (easy)
  if (patterns.has_extended_sleep_time) {
    recommendations.push({
      type: 'schedule_sleep_times',
      title: 'Set Sleep Mode Schedule',
      description:
        'Automatically put devices to sleep during inactive hours (e.g., 11PM–7AM). ' +
        'This prevents idle power drain and can save 0.12 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.12,
      difficulty: 'easy',
    });
  }

  // Recommendation 3: Optimize cloud sync (medium)
  if (patterns.has_weak_off_peak_usage) {
    recommendations.push({
      type: 'optimize_cloud_sync',
      title: 'Optimize Cloud Sync Timing',
      description:
        'Configure background cloud syncing to occur during off-peak hours (10PM–7AM) when the electrical grid is cleaner. ' +
        'This requires some setup but delivers consistent savings.',
      potential_savings_kg_per_day: 0.03,
      difficulty: 'medium',
    });
  }

  // Recommendation 4: Power down monitors (easy)
  if (patterns.has_desktop_usage) {
    recommendations.push({
      type: 'power_down_monitors',
      title: 'Power Down Unused Monitors',
      description:
        'Desktop monitors left on 24/7 consume significant energy. ' +
        'Enable auto-sleep or manually turn off monitors when not in use to save 0.25 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.25,
      difficulty: 'easy',
    });
  }

  // Recommendation 5: Smart TV scheduling (easy)
  if (patterns.has_smart_tv_usage) {
    recommendations.push({
      type: 'schedule_tv_sleep',
      title: 'Set Sleep Timer for Smart TV',
      description:
        'Smart TVs left on standby consume energy. Setting a 2-hour auto-off timer can save 0.15 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.15,
      difficulty: 'easy',
    });
  }

  // Recommendation 6: General WiFi optimization (easy) - always applicable
  recommendations.push({
    type: 'wifi_optimization',
    title: 'Use WiFi Over Cellular Data',
    description:
      'WiFi networks are approximately 5× more energy-efficient than 4G/5G cellular. ' +
      'Connecting to WiFi when available saves 0.02 kg CO₂ per day.',
    potential_savings_kg_per_day: 0.02,
    difficulty: 'easy',
  });

  // Recommendation 7: Reduce background apps (medium)
  if (patterns.average_daily_co2_saved < 0.1) {
    recommendations.push({
      type: 'reduce_background_apps',
      title: 'Close Unnecessary Background Apps',
      description:
        'Background applications drain battery and energy. ' +
        'Closing unused apps can improve efficiency and save 0.08 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.08,
      difficulty: 'medium',
    });
  }

  // Recommendation 8: Advanced - optimize charging (hard)
  if (patterns.average_daily_co2_saved > 0.05) {
    recommendations.push({
      type: 'advanced_charge_scheduling',
      title: 'Advanced Charge Scheduling',
      description:
        'For users already optimizing well: use smart plugs or OS scheduling to charge devices exclusively during ' +
        'the lowest-emission grid hours. Requires technical setup but can save 0.04 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.04,
      difficulty: 'hard',
    });
  }

  // If no recommendations were generated (rare edge case), return at least one default
  if (recommendations.length === 0) {
    recommendations.push({
      type: 'wifi_optimization',
      title: 'Use WiFi Over Cellular Data',
      description:
        'WiFi networks are approximately 5× more energy-efficient than 4G/5G cellular. ' +
        'Connecting to WiFi when available saves 0.02 kg CO₂ per day.',
      potential_savings_kg_per_day: 0.02,
      difficulty: 'easy',
    });
  }

  // Property 27 validation: ensure all recommendations have valid difficulty and non-negative savings
  return recommendations.map((rec) => ({
    ...rec,
    potential_savings_kg_per_day: Math.max(0, rec.potential_savings_kg_per_day),
    difficulty: ['easy', 'medium', 'hard'].includes(rec.difficulty) ? rec.difficulty : 'easy',
  }));
}
