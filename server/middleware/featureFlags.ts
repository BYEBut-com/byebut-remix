import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

/**
 * Feature flag middleware
 * Checks if a feature flag is enabled via environment variables
 *
 * @param flag - Environment variable name (e.g., 'ENABLE_PREDICTIONS')
 * @returns Middleware function
 *
 * @example
 * router.get('/predict', checkFeatureFlag('ENABLE_PREDICTIONS'), handler)
 */
export function checkFeatureFlag(flag: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const isEnabled = process.env[flag] === 'true';

    if (!isEnabled) {
      logger.warn(`Feature flag ${flag} is not enabled`, {
        flag,
        method: req.method,
        path: req.path,
        user_id: (req as any).user?.id,
      });

      return res.status(503).json({
        error: 'feature_disabled',
        message: `Feature ${flag} is not enabled`,
        flag,
        hint: `Set ${flag}=true in .env to enable this feature`,
      });
    }

    return next();
  };
}

/**
 * Feature flag query middleware
 * Adds feature flag status to res.locals for use in handlers
 */
export function featureFlagStatus(flag: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.locals.featureFlags = res.locals.featureFlags || {};
    res.locals.featureFlags[flag] = process.env[flag] === 'true';
    return next();
  };
}
