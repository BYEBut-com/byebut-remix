/**
 * PreferencesCache - Intelligent Preference Caching
 *
 * Caches user preferences (language, theme, segment) without storing sensitive data.
 * Uses localStorage with expiration and version control.
 */

interface Preferences {
  language: 'es' | 'en' | 'pt';
  theme: 'light' | 'dark';
  segment: 'family' | 'corporate' | 'schools';
  lastVisited: string;
  demoFeaturesViewed: string[];
}

const CACHE_VERSION = '1.0';
const CACHE_KEY = 'byebut_preferences';
const CACHE_EXPIRY_DAYS = 30;

/**
 * Get cached preferences
 */
export function getCachedPreferences(): Preferences | null {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return null;

    const data = JSON.parse(cached);
    
    // Check version
    if (data.version !== CACHE_VERSION) {
      clearPreferencesCache();
      return null;
    }

    // Check expiry
    const cachedDate = new Date(data.timestamp);
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() - CACHE_EXPIRY_DAYS);
    
    if (cachedDate < expiryDate) {
      clearPreferencesCache();
      return null;
    }

    return data.preferences;
  } catch {
    return null;
  }
}

/**
 * Save preferences to cache
 */
export function savePreferences(preferences: Partial<Preferences>): void {
  try {
    const current = getCachedPreferences() || {
      language: 'es',
      theme: 'light',
      segment: 'family',
      lastVisited: new Date().toISOString(),
      demoFeaturesViewed: []
    };

    const updated = {
      ...current,
      ...preferences,
      lastVisited: new Date().toISOString()
    };

    const cacheData = {
      version: CACHE_VERSION,
      timestamp: new Date().toISOString(),
      preferences: updated
    };

    localStorage.setItem(CACHE_KEY, JSON.stringify(cacheData));
  } catch (error) {
    console.error('[PreferencesCache] Failed to save preferences:', error);
  }
}

/**
 * Track demo feature view
 */
export function trackDemoFeatureView(featureId: string): void {
  const current = getCachedPreferences();
  if (!current) return;

  const viewedFeatures = current.demoFeaturesViewed || [];
  if (!viewedFeatures.includes(featureId)) {
    viewedFeatures.push(featureId);
    savePreferences({ demoFeaturesViewed: viewedFeatures });
  }
}

/**
 * Get most viewed features
 */
export function getMostViewedFeatures(): string[] {
  const current = getCachedPreferences();
  return current?.demoFeaturesViewed || [];
}

/**
 * Clear preferences cache
 */
export function clearPreferencesCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch (error) {
    console.error('[PreferencesCache] Failed to clear cache:', error);
  }
}

/**
 * Get cache statistics
 */
export function getCacheStats() {
  const cached = localStorage.getItem(CACHE_KEY);
  if (!cached) return null;

  try {
    const data = JSON.parse(cached);
    const preferences = data.preferences;
    
    return {
      version: data.version,
      cachedAt: data.timestamp,
      daysSinceCache: Math.floor(
        (Date.now() - new Date(data.timestamp).getTime()) / (1000 * 60 * 60 * 24)
      ),
      featuresViewed: preferences.demoFeaturesViewed?.length || 0,
      language: preferences.language,
      theme: preferences.theme,
      segment: preferences.segment
    };
  } catch {
    return null;
  }
}

export default {
  getCachedPreferences,
  savePreferences,
  trackDemoFeatureView,
  getMostViewedFeatures,
  clearPreferencesCache,
  getCacheStats
};
