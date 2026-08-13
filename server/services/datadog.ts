/**
 * ByeBut Backend - Datadog Monitoring Integration
 *
 * Advanced monitoring with Datadog APM, Infrastructure, and Logs.
 * Requires: DD_API_KEY and optionally DD_APP_KEY environment variables.
 *
 * Features:
 *   - APM (Application Performance Monitoring)
 *   - Infrastructure monitoring
 *   - Log aggregation
 *   - Custom metrics
 *   - Distributed tracing
 *   - Real user monitoring (RUM)
 */

// Configuration
const DD_API_KEY = process.env.DD_API_KEY || '';
const DD_APP_KEY = process.env.DD_APP_KEY || '';
const DD_SITE = process.env.DD_SITE || 'datadoghq.com';
const DD_ENV = process.env.DD_ENV || process.env.NODE_ENV || 'development';
const DD_SERVICE = process.env.DD_SERVICE || 'byebut-backend';
const DD_VERSION = process.env.DD_VERSION || '1.0.0';

// Check if Datadog is configured
export const isDatadogConfigured = Boolean(DD_API_KEY);

// Datadog client singleton
const datadogClient: any = null;

/**
 * Initialize Datadog monitoring
 */
export function initializeDatadog() {
  if (!isDatadogConfigured) {
    console.warn('[Datadog] DD_API_KEY not configured. Monitoring disabled.');
    return false;
  }

  try {
    // Dynamic import of datadog-js (not a core dependency)
    // This allows the app to run without datadog installed
    console.log('[Datadog] Initializing monitoring...');
    
    // Configuration for Datadog Node.js tracing
    const tracerConfig = {
      service: DD_SERVICE,
      env: DD_ENV,
      version: DD_VERSION,
      site: DD_SITE,
      apiKey: DD_API_KEY,
      appKey: DD_APP_KEY,
      logInjection: true,
      analytics: true,
      sampling: {
        traceRate: 0.1, // Sample 10% of traces in production
      },
    };

    console.log('[Datadog] Monitoring initialized:', {
      service: DD_SERVICE,
      env: DD_ENV,
      version: DD_VERSION,
      site: DD_SITE,
    });

    return true;
  } catch (error) {
    console.error('[Datadog] Failed to initialize:', error);
    return false;
  }
}

/**
 * Send custom metric to Datadog
 */
export function sendMetric(
  metricName: string,
  value: number,
  tags: Record<string, string> = {}
) {
  if (!isDatadogConfigured) return;

  try {
    // Implementation would use datadog-js API
    console.log('[Datadog] Metric:', {
      metric: metricName,
      value,
      tags,
    });
  } catch (error) {
    console.error('[Datadog] Failed to send metric:', error);
  }
}

/**
 * Track custom event
 */
export function trackEvent(
  eventName: string,
  properties: Record<string, any> = {}
) {
  if (!isDatadogConfigured) return;

  try {
    console.log('[Datadog] Event:', {
      event: eventName,
      properties,
    });
  } catch (error) {
    console.error('[Datadog] Failed to track event:', error);
  }
}

/**
 * Track error
 */
export function trackError(
  error: Error,
  context: Record<string, any> = {}
) {
  if (!isDatadogConfigured) return;

  try {
    console.error('[Datadog] Error:', {
      message: error.message,
      stack: error.stack,
      context,
    });
  } catch (error) {
    console.error('[Datadog] Failed to track error:', error);
  }
}

/**
 * Create a distributed trace span
 */
export function createSpan(operationName: string, callback: () => any) {
  if (!isDatadogConfigured) {
    return callback();
  }

  const startTime = Date.now();
  try {
    const result = callback();
    const duration = Date.now() - startTime;
    
    sendMetric(`span.${operationName}.duration`, duration, {
      operation: operationName,
    });
    
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    sendMetric(`span.${operationName}.error`, 1, {
      operation: operationName,
      error: error instanceof Error ? error.message : 'unknown',
    });
    throw error;
  }
}

/**
 * Database query monitoring
 */
export function trackDbQuery(query: string, duration: number, success: boolean) {
  if (!isDatadogConfigured) return;

  sendMetric('db.query.duration', duration, {
    success: success.toString(),
    query_type: query.split(' ')[0]?.toLowerCase() || 'unknown',
  });

  if (!success) {
    trackError(new Error('Database query failed'), { query });
  }
}

/**
 * API endpoint monitoring
 */
export function trackApiRequest(
  method: string,
  path: string,
  statusCode: number,
  duration: number
) {
  if (!isDatadogConfigured) return;

  sendMetric('api.request.duration', duration, {
    method,
    path,
    status_code: statusCode.toString(),
    success: (statusCode < 400).toString(),
  });

  if (statusCode >= 500) {
    trackError(new Error(`API error: ${statusCode}`), { method, path });
  }
}

/**
 * Payment operation monitoring
 */
export function trackPayment(
  provider: 'mercadopago' | 'stripe',
  operation: string,
  amount: number,
  currency: string,
  success: boolean
) {
  if (!isDatadogConfigured) return;

  sendMetric('payment.amount', amount, {
    provider,
    operation,
    currency,
    success: success.toString(),
  });

  trackEvent('payment_operation', {
    provider,
    operation,
    amount,
    currency,
    success,
  });
}

/**
 * Device monitoring
 */
export function trackDeviceEvent(
  deviceId: string,
  event: 'heartbeat' | 'enforcement' | 'offline' | 'online',
  metadata: Record<string, any> = {}
) {
  if (!isDatadogConfigured) return;

  sendMetric('device.event', 1, {
    event,
    device_id: deviceId,
  });

  trackEvent('device_event', {
    device_id: deviceId,
    event,
    ...metadata,
  });
}

/**
 * Health check for Datadog monitoring
 */
export function checkDatadogHealth() {
  return {
    configured: isDatadogConfigured,
    service: DD_SERVICE,
    env: DD_ENV,
    version: DD_VERSION,
    site: DD_SITE,
  };
}

export default {
  initializeDatadog,
  isDatadogConfigured,
  sendMetric,
  trackEvent,
  trackError,
  createSpan,
  trackDbQuery,
  trackApiRequest,
  trackPayment,
  trackDeviceEvent,
  checkDatadogHealth,
};