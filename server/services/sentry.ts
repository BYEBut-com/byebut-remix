/**
 * Sentry Configuration for Backend
 * 
 * Error tracking and performance monitoring for Node.js backend.
 * 
 * Environment variables:
 * - SENTRY_DSN
 * - SENTRY_ENVIRONMENT
 * - NODE_ENV
 */

import * as Sentry from '@sentry/node';
import { logger } from './logger.js';

const SENTRY_DSN = process.env.SENTRY_DSN;
const SENTRY_ENVIRONMENT = process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development';

export function initializeSentry() {
  if (!SENTRY_DSN) {
    logger.warn('Sentry not initialized: SENTRY_DSN not configured');
    return false;
  }

  try {
    Sentry.init({
      dsn: SENTRY_DSN,
      environment: SENTRY_ENVIRONMENT,
      
      // Sample rate for performance monitoring
      tracesSampleRate: SENTRY_ENVIRONMENT === 'production' ? 0.1 : 1.0,
      
      // Sample rate for errors
      sampleRate: SENTRY_ENVIRONMENT === 'production' ? 0.1 : 1.0,
      
      // Before send callback for filtering
      beforeSend(event, hint) {
        // Filter out certain errors
        if (event.exception) {
          const error = hint.originalException as Error;
          
          // Ignore network errors in development
          if (SENTRY_ENVIRONMENT === 'development' && error.message.includes('Network')) {
            return null;
          }
          
          // Ignore ECONNREFUSED errors (likely Rust sidecar temporarily down)
          if (error.message.includes('ECONNREFUSED')) {
            return null;
          }
        }
        
        return event;
      },
      
      // Integrations
      integrations: [
        // Use built-in integrations from Sentry
        // @ts-ignore - Type definition may be outdated
        new Sentry.Integrations.Http({ tracing: true }),
        // @ts-ignore - Type definition may be outdated
        new Sentry.Integrations.Express({ app: undefined }),
        // @ts-ignore - Type definition may be outdated
        new Sentry.Integrations.OnUncaughtException(),
        // @ts-ignore - Type definition may be outdated
        new Sentry.Integrations.OnUnhandledRejection(),
      ],
      
      // Server name
      serverName: process.env.HOSTNAME || 'byebut-backend',
      
      // Release version
      release: process.env.GIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || 'development',
      
      // Attach stack traces
      attachStacktrace: true,
      
      // Max breadcrumbs
      maxBreadcrumbs: 50,
      
      // Before breadcrumb for filtering
      beforeBreadcrumb(breadcrumb) {
        // Filter out health check breadcrumbs
        if (breadcrumb.category === 'http' && breadcrumb.data?.url?.includes('/health')) {
          return null;
        }
        return breadcrumb;
      },
    });

    logger.info('Sentry initialized successfully', { 
      environment: SENTRY_ENVIRONMENT,
      dsnConfigured: !!SENTRY_DSN 
    });
    
    return true;
  } catch (error) {
    logger.error('Failed to initialize Sentry', { error });
    return false;
  }
}

export function captureException(error: Error, context?: Record<string, unknown>) {
  if (SENTRY_DSN) {
    Sentry.captureException(error, {
      extra: context,
      tags: {
        service: 'backend',
      },
    });
  }
}

export function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info', context?: Record<string, unknown>) {
  if (SENTRY_DSN) {
    Sentry.captureMessage(message, {
      level,
      extra: context,
      tags: {
        service: 'backend',
      },
    });
  }
}

export function setUser(userId: string, email?: string, additionalData?: Record<string, unknown>) {
  if (SENTRY_DSN) {
    Sentry.setUser({
      id: userId,
      email,
      ...additionalData,
    });
  }
}

export function clearUser() {
  if (SENTRY_DSN) {
    Sentry.setUser(null);
  }
}

export function addBreadcrumb(breadcrumb: Sentry.Breadcrumb) {
  if (SENTRY_DSN) {
    Sentry.addBreadcrumb(breadcrumb);
  }
}

export function startTransaction(name: string, op: string) {
  if (SENTRY_DSN) {
    // @ts-ignore - API may differ between versions
    return Sentry.startTransaction({
      name,
      op,
    });
  }
  return null;
}

export function flush(): Promise<boolean> {
  if (SENTRY_DSN) {
    return Sentry.flush(2000);
  }
  return Promise.resolve(true);
}

/**
 * Security Alert Functions
 * Specific alerts for security incidents including exfiltration
 */

export interface SecurityAlert {
  alertType: 'exfiltration_attempt' | 'dlp_violation' | 'egress_blocked' | 'unauthorized_access';
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: string;
  deviceId?: string;
  details: Record<string, unknown>;
  timestamp: Date;
}

export function captureSecurityAlert(alert: SecurityAlert) {
  if (SENTRY_DSN) {
    const level = alert.severity === 'critical' ? 'error' :
                  alert.severity === 'high' ? 'error' :
                  alert.severity === 'medium' ? 'warning' : 'info';

    Sentry.captureMessage(`Security Alert: ${alert.alertType}`, {
      level,
      extra: {
        ...alert.details,
        alertType: alert.alertType,
        severity: alert.severity,
        userId: alert.userId,
        deviceId: alert.deviceId,
        timestamp: alert.timestamp.toISOString(),
      },
      tags: {
        security: 'true',
        alert_type: alert.alertType,
        severity: alert.severity,
        service: 'backend',
      },
    });

    // For critical alerts, also create a separate event
    if (alert.severity === 'critical') {
      const error = new Error(`CRITICAL SECURITY ALERT: ${alert.alertType}`);
      Sentry.captureException(error, {
        extra: alert.details,
        tags: {
          security: 'true',
          alert_type: alert.alertType,
          severity: alert.severity,
          userId: alert.userId || 'unknown',
          deviceId: alert.deviceId || 'unknown',
        },
      });
    }
  }

  // Always log security alerts locally
  logger.warn('Security Alert', {
    alertType: alert.alertType,
    severity: alert.severity,
    userId: alert.userId,
    deviceId: alert.deviceId,
    details: alert.details,
  });
}

/**
 * Specific alert for exfiltration attempts
 */
export function captureExfiltrationAlert(params: {
  userId?: string;
  deviceId?: string;
  destination: string;
  dataSize?: number;
  contentType?: string;
  riskScore: number;
  blocked: boolean;
}) {
  const alert: SecurityAlert = {
    alertType: 'exfiltration_attempt',
    severity: params.riskScore > 0.7 ? 'critical' :
               params.riskScore > 0.5 ? 'high' :
               params.riskScore > 0.3 ? 'medium' : 'low',
    userId: params.userId,
    deviceId: params.deviceId,
    details: {
      destination: params.destination,
      dataSize: params.dataSize,
      contentType: params.contentType,
      riskScore: params.riskScore,
      blocked: params.blocked,
    },
    timestamp: new Date(),
  };

  captureSecurityAlert(alert);
}

/**
 * Specific alert for DLP violations
 */
export function captureDlpViolationAlert(params: {
  userId?: string;
  deviceId?: string;
  violationType: string;
  details: string;
  blocked: boolean;
}) {
  const alert: SecurityAlert = {
    alertType: 'dlp_violation',
    severity: params.blocked ? 'high' : 'medium',
    userId: params.userId,
    deviceId: params.deviceId,
    details: {
      violationType: params.violationType,
      details: params.details,
      blocked: params.blocked,
    },
    timestamp: new Date(),
  };

  captureSecurityAlert(alert);
}

/**
 * Specific alert for egress blocking
 */
export function captureEgressBlockedAlert(params: {
  userId?: string;
  deviceId?: string;
  port: number;
  domain?: string;
  reason: string;
}) {
  const alert: SecurityAlert = {
    alertType: 'egress_blocked',
    severity: 'medium',
    userId: params.userId,
    deviceId: params.deviceId,
    details: {
      port: params.port,
      domain: params.domain,
      reason: params.reason,
    },
    timestamp: new Date(),
  };

  captureSecurityAlert(alert);
}