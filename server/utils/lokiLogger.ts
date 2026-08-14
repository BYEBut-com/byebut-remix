/**
 * Loki Log Aggregation Service
 * 
 * Purpose:
 * - Send application logs to Grafana Loki for centralized log aggregation
 * - Support structured logging with labels
 * - Batch log sending for efficiency
 * - Fallback to console if Loki is unavailable
 * 
 * Configuration:
 * - LOKI_URL: Loki server URL (default: http://localhost:3100)
 * - LOKI_USERNAME: Loki username (optional)
 * - LOKI_PASSWORD: Loki password (optional)
 * - LOKI_BATCH_SIZE: Number of logs to batch before sending (default: 10)
 * - LOKI_BATCH_INTERVAL_MS: Time to wait before sending batch (default: 5000ms)
 */

import { lokiBreaker, redisFallback } from './circuitBreaker.js';

interface LokiLogEntry {
  stream: Record<string, string>;
  values: [number, string][];
}

interface LokiPushRequest {
  streams: LokiLogEntry[];
}

class LokiLogger {
  private url: string;
  private username?: string;
  private password?: string;
  private batchSize: number;
  private batchIntervalMs: number;
  private batch: LokiLogEntry[] = [];
  private batchTimer?: NodeJS.Timeout;
  private labels: Record<string, string> = {};

  constructor() {
    this.url = process.env.LOKI_URL || 'http://localhost:3100/loki/api/v1/push';
    this.username = process.env.LOKI_USERNAME;
    this.password = process.env.LOKI_PASSWORD;
    this.batchSize = parseInt(process.env.LOKI_BATCH_SIZE || '10', 10);
    this.batchIntervalMs = parseInt(process.env.LOKI_BATCH_INTERVAL_MS || '5000', 10);
    
    // Set default labels
    this.labels = {
      service: 'byebut-backend',
      environment: process.env.NODE_ENV || 'development',
      version: process.env.VERCEL_GIT_COMMIT_SHA || 'development',
    };
    
    // Start batch timer
    this.startBatchTimer();
    
    console.log('[Loki] Logger initialized', {
      url: this.url,
      batchSize: this.batchSize,
      batchIntervalMs: this.batchIntervalMs,
    });
  }

  /**
   * Set additional labels for all logs
   */
  setLabels(labels: Record<string, string>): void {
    this.labels = { ...this.labels, ...labels };
  }

  /**
   * Log a message with level and context
   */
  log(level: 'info' | 'warn' | 'error' | 'debug', message: string, context?: Record<string, any>): void {
    const timestamp = Date.now() * 1000000; // Loki expects nanoseconds
    
    const logEntry: LokiLogEntry = {
      stream: {
        ...this.labels,
        level,
      },
      values: [[timestamp, this.formatMessage(message, context)]],
    };
    
    // Add context as labels if provided
    if (context) {
      Object.entries(context).forEach(([key, value]) => {
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          logEntry.stream[key] = String(value);
        }
      });
    }
    
    this.batch.push(logEntry);
    
    // Send batch if size limit reached
    if (this.batch.length >= this.batchSize) {
      this.sendBatch();
    }
  }

  /**
   * Convenience methods for different log levels
   */
  info(message: string, context?: Record<string, any>): void {
    this.log('info', message, context);
    console.log(`[INFO] ${message}`, context || '');
  }

  warn(message: string, context?: Record<string, any>): void {
    this.log('warn', message, context);
    console.warn(`[WARN] ${message}`, context || '');
  }

  error(message: string, context?: Record<string, any>): void {
    this.log('error', message, context);
    console.error(`[ERROR] ${message}`, context || '');
  }

  debug(message: string, context?: Record<string, any>): void {
    this.log('debug', message, context);
    if (process.env.LOG_LEVEL === 'debug') {
      console.log(`[DEBUG] ${message}`, context || '');
    }
  }

  /**
   * Format log message with context
   */
  private formatMessage(message: string, context?: Record<string, any>): string {
    if (!context) return message;
    
    const contextStr = Object.entries(context)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join(' ');
    
    return `${message} ${contextStr}`;
  }

  /**
   * Start batch timer for periodic sending
   */
  private startBatchTimer(): void {
    this.batchTimer = setInterval(() => {
      if (this.batch.length > 0) {
        this.sendBatch();
      }
    }, this.batchIntervalMs);
  }

  /**
   * Send batch of logs to Loki
   */
  private async sendBatch(): Promise<void> {
    if (this.batch.length === 0) return;
    
    const batchToSend = [...this.batch];
    this.batch = [];
    
    try {
      await lokiBreaker.execute(async () => {
        const request: LokiPushRequest = {
          streams: batchToSend,
        };
        
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        
        if (this.username && this.password) {
          headers['Authorization'] = `Basic ${Buffer.from(`${this.username}:${this.password}`).toString('base64')}`;
        }
        
        const response = await fetch(this.url, {
          method: 'POST',
          headers,
          body: JSON.stringify(request),
        });
        
        if (!response.ok) {
          throw new Error(`Loki push failed: ${response.status} ${response.statusText}`);
        }
        
        console.log(`[Loki] Sent ${batchToSend.length} logs successfully`);
      });
    } catch (error) {
      console.error('[Loki] Failed to send logs:', error);
      // Re-add failed logs to batch for retry
      this.batch = [...batchToSend, ...this.batch];
    }
  }

  /**
   * Force send any remaining logs
   */
  async flush(): Promise<void> {
    if (this.batchTimer) {
      clearInterval(this.batchTimer);
    }
    if (this.batch.length > 0) {
      await this.sendBatch();
    }
  }

  /**
   * Get Loki health status
   */
  async getHealth(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const healthUrl = this.url.replace('/loki/api/v1/push', '/ready');
      const response = await fetch(healthUrl);
      
      return {
        healthy: response.ok,
        error: response.ok ? undefined : `Loki not ready: ${response.status}`,
      };
    } catch (error: any) {
      return {
        healthy: false,
        error: error.message,
      };
    }
  }
}

// Global logger instance
export const lokiLogger = new LokiLogger();

// Export convenience functions
export const log = {
  info: (message: string, context?: Record<string, any>) => lokiLogger.info(message, context),
  warn: (message: string, context?: Record<string, any>) => lokiLogger.warn(message, context),
  error: (message: string, context?: Record<string, any>) => lokiLogger.error(message, context),
  debug: (message: string, context?: Record<string, any>) => lokiLogger.debug(message, context),
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[Loki] Flushing logs before shutdown...');
  await lokiLogger.flush();
});

process.on('SIGINT', async () => {
  console.log('[Loki] Flushing logs before shutdown...');
  await lokiLogger.flush();
});
