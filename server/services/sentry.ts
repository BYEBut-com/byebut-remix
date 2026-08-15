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