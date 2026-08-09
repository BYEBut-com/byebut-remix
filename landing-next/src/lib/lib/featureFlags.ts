/**
 * Feature Flags System
 *
 * Allows enabling/disabling features via environment variables
 * for A/B testing and gradual rollouts.
 */

interface FeatureFlags {
  // Simulator Features
  simulatorDemoEnabled: boolean;
  simulatorFullAuthRequired: boolean;
  simulatorDemoFeatureCount: number;
  
  // Onboarding Features
  onboardingGuidedEnabled: boolean;
  onboardingSkipEnabled: boolean;
  
  // Conversion Features
  upgradeCTAEnabled: boolean;
  demoToAuthRedirect: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  simulatorDemoEnabled: true,
  simulatorFullAuthRequired: true,
  simulatorDemoFeatureCount: 3,
  onboardingGuidedEnabled: true,
  onboardingSkipEnabled: true,
  upgradeCTAEnabled: true,
  demoToAuthRedirect: true,
};

/**
 * Get feature flag value from environment or default
 */
export function getFeatureFlag<K extends keyof FeatureFlags>(
  flag: K
): FeatureFlags[K] {
  const envKey = `NEXT_PUBLIC_${flag.toUpperCase()}` as keyof NodeJS.ProcessEnv;
  const envValue = process.env[envKey];
  
  if (envValue !== undefined) {
    // Handle boolean flags
    if (typeof DEFAULT_FLAGS[flag] === 'boolean') {
      return (envValue === 'true') as FeatureFlags[K];
    }
    
    // Handle number flags
    if (typeof DEFAULT_FLAGS[flag] === 'number') {
      return (parseInt(envValue, 10) as unknown) as FeatureFlags[K];
    }
  }
  
  return DEFAULT_FLAGS[flag];
}

/**
 * Get all feature flags
 */
export function getAllFeatureFlags(): FeatureFlags {
  return {
    simulatorDemoEnabled: getFeatureFlag('simulatorDemoEnabled'),
    simulatorFullAuthRequired: getFeatureFlag('simulatorFullAuthRequired'),
    simulatorDemoFeatureCount: getFeatureFlag('simulatorDemoFeatureCount'),
    onboardingGuidedEnabled: getFeatureFlag('onboardingGuidedEnabled'),
    onboardingSkipEnabled: getFeatureFlag('onboardingSkipEnabled'),
    upgradeCTAEnabled: getFeatureFlag('upgradeCTAEnabled'),
    demoToAuthRedirect: getFeatureFlag('demoToAuthRedirect'),
  };
}

/**
 * Check if a feature is enabled
 */
export function isFeatureEnabled(flag: keyof FeatureFlags): boolean {
  const value = getFeatureFlag(flag);
  return typeof value === 'boolean' ? value : true;
}

export default {
  getFeatureFlag,
  getAllFeatureFlags,
  isFeatureEnabled,
};
