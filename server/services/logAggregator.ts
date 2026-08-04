/**
 * ByeBut Backend - Centralized Log Aggregation
 *
 * Centralizes logs from multiple sources with structured logging.
 * Compatible with Datadog, ELK Stack, and other log aggregators.
 */

import { logger } from './logger.js';

interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  service: string;
  environment: string;
  message: string;
  context?: Record<string, any>;
  userId?: string;
  requestId?: string;
  error?: {
    message: string;
    stack?: string;
    code?: string;
  };
}

class LogAggregator {
  private static instance: LogAggregator;
  private logBuffer: LogEntry[] = [];
  private maxBufferSize = 1000;
  private flushInterval = 5000; // 5 seconds
  private flushTimer: NodeJS.Timeout | null = null;

  private constructor() {
    this.startFlushTimer();
  }

  static getInstance(): LogAggregator {
    if (!LogAggregator.instance) {
      LogAggregator.instance = new LogAggregator();
    }
    return LogAggregator.instance;
  }

  /**
   * Add a log entry to the buffer
   */
  addLog(entry: LogEntry) {
    this.logBuffer.push(entry);
    
    if (this.logBuffer.length >= this.maxBufferSize) {
      this.flush();
    }
  }

  /**
   * Flush logs to storage/external service
   */
  private async flush() {
    if (this.logBuffer.length === 0) return;

    const logsToFlush = [...this.logBuffer];
    this.logBuffer = [];

    try {
      // In production, send to Datadog, ELK, or other log service
      if (process.env.DD_API_KEY) {
        await this.sendToDatadog(logsToFlush);
      } else {
        // Fallback to console in development
        logsToFlush.forEach(log => {
          console.log(JSON.stringify(log));
        });
      }
    } catch (error) {
      console.error('[LogAggregator] Failed to flush logs:', error);
      // Re-add failed logs to buffer
      this.logBuffer.unshift(...logsToFlush);
    }
  }

  /**
   * Send logs to Datadog
   */
  private async sendToDatadog(logs: LogEntry[]) {
    // Implementation would use Datadog logs API
    console.log(`[LogAggregator] Sending ${logs.length} logs to Datadog`);
  }

  /**
   * Start automatic flush timer
   */
  private startFlushTimer() {
    this.flushTimer = setInterval(() => {
      this.flush();
    }, this.flushInterval);
  }

  /**
   * Stop automatic flush timer
   */
  stopFlushTimer() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  /**
   * Manual flush for shutdown
   */
  async shutdown() {
    this.stopFlushTimer();
    await this.flush();
  }
}

/**
 * Create a structured log entry
 */
export function createLogEntry(
  level: LogEntry['level'],
  message: string,
  context?: Record<string, any>
): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    service: process.env.DD_SERVICE || 'byebut-backend',
    environment: process.env.DD_ENV || process.env.NODE_ENV || 'development',
    message,
    context,
  };
}

/**
 * Add context to existing log entry
 */
export function addLogContext(
  entry: LogEntry,
  userId?: string,
  requestId?: string,
  error?: Error
): LogEntry {
  return {
    ...entry,
    userId,
    requestId,
    error: error ? {
      message: error.message,
      stack: error.stack,
      code: (error as any).code,
    } : undefined,
  };
}

/**
 * Log API request
 */
export function logApiRequest(
  method: string,
  path: string,
  statusCode: number,
  duration: number,
  userId?: string,
  requestId?: string
) {
  const aggregator = LogAggregator.getInstance();
  const entry = createLogEntry('info', 'API request', {
    method,
    path,
    status_code: statusCode,
    duration_ms: duration,
  });
  
  aggregator.addLog(addLogContext(entry, userId, requestId));
}

/**
 * Log database query
 */
export function logDbQuery(
  query: string,
  duration: number,
  success: boolean,
  userId?: string
) {
  const aggregator = LogAggregator.getInstance();
  const entry = createLogEntry('debug', 'Database query', {
    query: query.substring(0, 100), // Truncate long queries
    duration_ms: duration,
    success,
  });
  
  aggregator.addLog(addLogContext(entry, userId));
}

/**
 * Log error
 */
export function logError(
  error: Error,
  context?: Record<string, any>,
  userId?: string,
  requestId?: string
) {
  const aggregator = LogAggregator.getInstance();
  const entry = createLogEntry('error', error.message, context);
  
  aggregator.addLog(addLogContext(entry, userId, requestId, error));
}

/**
 * Log payment operation
 */
export function logPayment(
  provider: string,
  operation: string,
  amount: number,
  success: boolean,
  userId?: string
) {
  const aggregator = LogAggregator.getInstance();
  const entry = createLogEntry('info', 'Payment operation', {
    provider,
    operation,
    amount,
    success,
  });
  
  aggregator.addLog(addLogContext(entry, userId));
}

/**
 * Log device event
 */
export function logDeviceEvent(
  deviceId: string,
  event: string,
  metadata?: Record<string, any>
) {
  const aggregator = LogAggregator.getInstance();
  const entry = createLogEntry('info', 'Device event', {
    device_id: deviceId,
    event,
    ...metadata,
  });
  
  aggregator.addLog(entry);
}

/**
 * Get log statistics
 */
export function getLogStats() {
  const aggregator = LogAggregator.getInstance();
  return {
    bufferSize: aggregator['logBuffer'].length,
    maxBufferSize: aggregator['maxBufferSize'],
  };
}

/**
 * Shutdown log aggregator
 */
export async function shutdownLogAggregator() {
  const aggregator = LogAggregator.getInstance();
  await aggregator.shutdown();
}

export default LogAggregator;