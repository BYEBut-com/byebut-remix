import { Request, Response, NextFunction } from 'express';

/**
 * Feature Flags Configuration
 * All verticals enabled by default for production
 */
const FEATURE_FLAGS = {
  // Verticals
  VERTICAL_FAMILY_ENABLED: process.env.VERTICAL_FAMILY_ENABLED !== 'false',
  VERTICAL_SCHOOLS_ENABLED: process.env.VERTICAL_SCHOOLS_ENABLED !== 'false',
  VERTICAL_ENTERPRISE_ENABLED: process.env.VERTICAL_ENTERPRISE_ENABLED !== 'false',
  VERTICAL_HEALTHCARE_ENABLED: process.env.VERTICAL_HEALTHCARE_ENABLED !== 'false',
  VERTICAL_GOVERNMENT_ENABLED: process.env.VERTICAL_GOVERNMENT_ENABLED !== 'false',
  VERTICAL_RETAIL_ENABLED: process.env.VERTICAL_RETAIL_ENABLED !== 'false',
  VERTICAL_CASINO_ENABLED: process.env.VERTICAL_CASINO_ENABLED !== 'false',
  VERTICAL_VIDEO_STUDIO_ENABLED: process.env.VERTICAL_VIDEO_STUDIO_ENABLED !== 'false',
  VERTICAL_TECH_STARTUPS_ENABLED: process.env.VERTICAL_TECH_STARTUPS_ENABLED !== 'false',
  VERTICAL_WEB3_ENABLED: process.env.VERTICAL_WEB3_ENABLED !== 'false',
  VERTICAL_ESG_ENABLED: process.env.VERTICAL_ESG_ENABLED !== 'false',

  // Rust modules
  MODULE_RUST_INTELLIGENCE_ENABLED: process.env.MODULE_RUST_INTELLIGENCE_ENABLED === 'true',
  MODULE_RUST_ML_ENABLED: process.env.MODULE_RUST_ML_ENABLED === 'true',
  MODULE_RUST_VISION_ENABLED: process.env.MODULE_RUST_VISION_ENABLED === 'true',

  // Payment providers
  PAYMENT_MERCADOPAGO_ENABLED: process.env.PAYMENT_MERCADOPAGO_ENABLED !== 'false',
  PAYMENT_STRIPE_ENABLED: process.env.PAYMENT_STRIPE_ENABLED !== 'false',
  PAYMENT_SOLANA_ENABLED: process.env.PAYMENT_SOLANA_ENABLED !== 'false',
  PAYMENT_PIX_ENABLED: process.env.PAYMENT_PIX_ENABLED !== 'false',
};

/**
 * Check if a feature flag is enabled
 */
export function isFeatureEnabled(flag: keyof typeof FEATURE_FLAGS): boolean {
  return FEATURE_FLAGS[flag];
}

/**
 * Middleware to check if a vertical is enabled
 * Returns 403 if vertical is disabled
 */
export function requireVerticalEnabled(vertical: keyof typeof FEATURE_FLAGS) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isFeatureEnabled(vertical)) {
      return res.status(403).json({
        error: 'FEATURE_DISABLED',
        message: `Vertical ${vertical} is currently disabled`,
      });
    }
    next();
  };
}

/**
 * Middleware to check if a Rust module is enabled
 * Returns 503 if module is disabled (service unavailable)
 */
export function requireRustModuleEnabled(module: keyof typeof FEATURE_FLAGS) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isFeatureEnabled(module)) {
      return res.status(503).json({
        error: 'MODULE_DISABLED',
        message: `Rust module ${module} is currently disabled`,
      });
    }
    next();
  };
}

/**
 * Middleware to check if a payment provider is enabled
 * Returns 503 if provider is disabled
 */
export function requirePaymentProviderEnabled(provider: keyof typeof FEATURE_FLAGS) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isFeatureEnabled(provider)) {
      return res.status(503).json({
        error: 'PAYMENT_PROVIDER_DISABLED',
        message: `Payment provider ${provider} is currently disabled`,
      });
    }
    next();
  };
}

/**
 * Get all feature flags (for debugging/admin)
 */
export function getFeatureFlags() {
  return FEATURE_FLAGS;
}

/**
 * Update feature flags at runtime (for admin only)
 * WARNING: This does not persist across restarts
 */
export function setFeatureFlag(flag: keyof typeof FEATURE_FLAGS, value: boolean) {
  // In production, this should update a database or config store
  // For now, we just update the in-memory value
  (FEATURE_FLAGS as any)[flag] = value;
}
