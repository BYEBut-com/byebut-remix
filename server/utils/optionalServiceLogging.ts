/**
 * Centralized policy for optional infrastructure warnings.
 *
 * In production we suppress noisy warnings for dependencies that are optional in
 * local/dev environments, while keeping explicit startup and security warnings
 * visible for required services.
 */

import { logger } from '../services/logger.js';

export interface ServiceWarningPolicy {
  required?: boolean;
  force?: boolean;
}

export function shouldLogServiceWarning(policy: ServiceWarningPolicy = {}): boolean {
  if (policy.force) return true;
  if (process.env.NODE_ENV !== 'production') return true;
  return Boolean(policy.required);
}

export function emitServiceWarning(
  service: string,
  message: string,
  policy: ServiceWarningPolicy = {},
  context?: Record<string, unknown>
): void {
  if (!shouldLogServiceWarning(policy)) {
    return;
  }

  logger.warn(`[${service}] ${message}`, context);
}
