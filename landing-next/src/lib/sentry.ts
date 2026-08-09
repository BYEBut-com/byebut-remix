/**
 * Sentry Configuration
 * 
 * Error tracking and performance monitoring.
 * 
 * Environment variables:
 * - NEXT_PUBLIC_SENTRY_DSN
 * - NEXT_PUBLIC_SENTRY_ENVIRONMENT
 */

import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
const SENTRY_ENVIRONMENT = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV;

if (SENTRY_DSN) {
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
      }
      
      return event;
    },
  });
}

export function captureException(error: Error, context?: Record<string, unknown>) {
  if (SENTRY_DSN) {
    Sentry.captureException(error, {
      extra: context,
    });
  }
}

export function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info') {
  if (SENTRY_DSN) {
    Sentry.captureMessage(message, level);
  }
}

export function setUser(userId: string, email?: string) {
  if (SENTRY_DSN) {
    Sentry.setUser({
      id: userId,
      email,
    });
  }
}

export function clearUser() {
  if (SENTRY_DSN) {
    Sentry.setUser(null);
  }
}
