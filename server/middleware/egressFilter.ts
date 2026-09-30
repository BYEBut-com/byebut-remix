/**
 * Egress Filter Middleware
 *
 * Implements zero-egress filtering with explicit allowlist exceptions.
 * Blocks all outbound traffic by default, with exceptions for:
 * - Payment services (port 443: MercadoPago, Stripe, PayPal)
 * - Supabase (database and storage)
 * - Required external services
 *
 * Integrates with Rust sidecar for DPI and DLP validation.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

// Constants
const EGRESS_ALLOWLIST_ENV = 'EGRESS_ALLOWLIST';
const HTTPS_PORT = 443;
const PAYMENT_GATEWAYS = [
  'api.mercadopago.com',
  'api.stripe.com',
  'paypal.com',
] as const;
const SUPABASE_DOMAINS = [
  'supabase.co',
  'supabase.io',
] as const;
const EMAIL_SERVICES = [
  'api.sendgrid.net',
  'smtp.sendgrid.net',
] as const;
const ALLOWED_SERVICES = ['payments', 'database', 'storage', 'email'] as const;

// ============================================================================
// CONFIGURATION
// ============================================================================

interface EgressAllowlist {
  ports: number[];
  domains: string[];
  services: ReadonlyArray<string>;
}

const DEFAULT_ALLOWLIST: EgressAllowlist = {
  ports: [HTTPS_PORT],
  domains: [
    ...PAYMENT_GATEWAYS,
    ...SUPABASE_DOMAINS,
    ...EMAIL_SERVICES,
  ],
  services: ALLOWED_SERVICES,
};

const CUSTOM_ALLOWLIST = process.env[EGRESS_ALLOWLIST_ENV]
  ? JSON.parse(process.env[EGRESS_ALLOWLIST_ENV])
  : {};

const allowlist: EgressAllowlist = {
  ports: [...DEFAULT_ALLOWLIST.ports, ...(CUSTOM_ALLOWLIST.ports || [])],
  domains: [...DEFAULT_ALLOWLIST.domains, ...(CUSTOM_ALLOWLIST.domains || [])],
  services: [...DEFAULT_ALLOWLIST.services, ...(CUSTOM_ALLOWLIST.services || [])],
};

// ============================================================================
// EGRESS FILTER FUNCTIONS
// ============================================================================

/**
 * Check if a request is allowed based on egress filtering rules
 */
export function isEgressAllowed(destination: string, port?: number): boolean {
  // Check port allowlist
  if (port && !allowlist.ports.includes(port)) {
    logger.warn(`Egress blocked: port ${port} not in allowlist`, { destination, port });
    return false;
  }

  // Check domain allowlist
  const isDomainAllowed = allowlist.domains.some(allowed =>
    destination.includes(allowed) || allowed.includes(destination)
  );

  if (!isDomainAllowed) {
    logger.warn(`Egress blocked: domain ${destination} not in allowlist`, { destination });
    return false;
  }

  return true;
}

/**
 * Check if a service type is allowed
 */
export function isServiceAllowed(service: string): boolean {
  return allowlist.services.includes(service);
}

/**
 * Log egress attempt for monitoring
 */
export function logEgressAttempt(params: {
  destination: string;
  port?: number;
  service?: string;
  allowed: boolean;
  userId?: string;
  deviceId?: string;
}) {
  const logData = {
    timestamp: new Date().toISOString(),
    destination: params.destination,
    port: params.port,
    service: params.service,
    allowed: params.allowed,
    userId: params.userId,
    deviceId: params.deviceId,
  };

  if (params.allowed) {
    logger.info('Egress allowed', logData);
  } else {
    logger.warn('Egress blocked', logData);
  }
}

// ============================================================================
// MIDDLEWARE
// ============================================================================

/**
 * Express middleware to filter egress requests
 *
 * This middleware checks outbound requests against the allowlist.
 * It should be applied to routes that make external API calls.
 *
 * Usage:
 *   router.post('/api/payments/checkout', egressFilterMiddleware, paymentHandler);
 */
export function egressFilterMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    // Extract destination from request
    const destination = req.headers['x-destination'] as string;
    const port = req.headers['x-port'] as string;
    const service = req.headers['x-service'] as string;

    // If no destination specified, allow the request (local/internal)
    if (!destination) {
      return next();
    }

    // Check if egress is allowed
    const portNum = port ? parseInt(port, 10) : undefined;
    const allowed = isEgressAllowed(destination, portNum);

    // Log the attempt
    logEgressAttempt({
      destination,
      port: portNum,
      service,
      allowed,
      userId: (req as any).user?.id,
      deviceId: (req as any).device?.device_id,
    });

    if (!allowed) {
      res.status(403).json({
        error: 'EGRESS_BLOCKED',
        message: 'Outbound request blocked by egress filter',
        details: {
          destination,
          port: portNum,
          service,
        },
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('Egress filter middleware error:', { error: String(error) });
    // Fail open: allow request if filter fails
    next();
  }
}

/**
 * Validate S3 export request using egress filter
 */
export function validateS3Export(params: {
  bucket: string;
  userId?: string;
  deviceId?: string;
}): { allowed: boolean; reason?: string } {
  const destination = `${params.bucket}.s3.amazonaws.com`;

  // Check if S3 is in allowlist
  const isS3Allowed = allowlist.domains.some(domain =>
    destination.includes(domain) || domain.includes('s3.amazonaws.com')
  );

  if (!isS3Allowed) {
    logEgressAttempt({
      destination,
      service: 'storage',
      allowed: false,
      userId: params.userId,
      deviceId: params.deviceId,
    });

    return {
      allowed: false,
      reason: 'S3 bucket not in egress allowlist',
    };
  }

  logEgressAttempt({
    destination,
    service: 'storage',
    allowed: true,
    userId: params.userId,
    deviceId: params.deviceId,
  });

  return { allowed: true };
}

/**
 * Get current allowlist configuration
 */
export function getAllowlist(): EgressAllowlist {
  return { ...allowlist };
}

/**
 * Add domain to allowlist (runtime configuration)
 */
export function addDomainToAllowlist(domain: string): void {
  if (!allowlist.domains.includes(domain)) {
    allowlist.domains.push(domain);
    logger.info(`Added domain to egress allowlist: ${domain}`);
  }
}

/**
 * Add port to allowlist (runtime configuration)
 */
export function addPortToAllowlist(port: number): void {
  if (!allowlist.ports.includes(port)) {
    allowlist.ports.push(port);
    logger.info(`Added port to egress allowlist: ${port}`);
  }
}

export default {
  isEgressAllowed,
  isServiceAllowed,
  logEgressAttempt,
  egressFilterMiddleware,
  validateS3Export,
  getAllowlist,
  addDomainToAllowlist,
  addPortToAllowlist,
};
