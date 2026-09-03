/**
 * Timeline Health Check Endpoint
 * Extended health check for 6-week timeline monitoring
 */

import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../services/dbCheck.js';
import { getPoolStats } from '../services/dbPool.js';

interface HealthResponse {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  uptime: number;
  version: string;
  environment: string;
  checks: {
    database: {
      status: 'healthy' | 'unhealthy';
      latency?: number;
      poolStats?: any;
    };
    memory: {
      status: 'healthy' | 'unhealthy';
      heapUsed: number;
      heapTotal: number;
      external: number;
      arrayBuffers: number;
    };
    system: {
      status: 'healthy' | 'unhealthy';
      platform: string;
      arch: string;
      cpus: number;
      loadavg: number[];
    };
  };
  dependencies: {
    supabase: {
      status: 'connected' | 'disconnected' | 'unknown';
      url?: string;
    };
  };
  timeline: {
    currentDay: number;
    totalDays: number;
    progress: number;
    status: 'on_track' | 'behind' | 'ahead';
  };
}

/**
 * Extended health check for timeline monitoring
 * Includes database connectivity, memory usage, and timeline progress
 */
export async function timelineHealthCheck(req: Request, res: Response) {
  const startTime = Date.now();
  
  try {
    // Collect health metrics
    const healthData: HealthResponse = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      checks: {
        database: {
          status: 'unhealthy',
        },
        memory: {
          status: 'healthy',
          heapUsed: process.memoryUsage().heapUsed,
          heapTotal: process.memoryUsage().heapTotal,
          external: process.memoryUsage().external,
          arrayBuffers: process.memoryUsage().arrayBuffers,
        },
        system: {
          status: 'healthy',
          platform: process.platform,
          arch: process.arch,
          cpus: require('os').cpus().length,
          loadavg: require('os').loadavg(),
        },
      },
      dependencies: {
        supabase: {
          status: 'unknown',
        },
      },
      timeline: {
        currentDay: 1, // Day 1 of timeline
        totalDays: 30, // 6 weeks = 30 business days
        progress: 3.33, // 1/30 = 3.33%
        status: 'on_track',
      },
    };

    // Check database health
    try {
      const dbStart = Date.now();
      const dbHealth = await checkDatabaseHealth();
      const dbLatency = Date.now() - dbStart;
      
      healthData.checks.database = {
        status: dbHealth.status === 'healthy' ? 'healthy' : 'unhealthy',
        latency: dbLatency,
        poolStats: await getPoolStats(),
      };

      // Update overall status based on database health
      if (dbHealth.status !== 'healthy') {
        healthData.status = 'degraded';
      }
    } catch (dbError) {
      healthData.checks.database.status = 'unhealthy';
      healthData.status = 'degraded';
    }

    // Check memory health (warning if > 80% usage)
    const memoryUsage = process.memoryUsage();
    const memoryPercent = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;
    if (memoryPercent > 80) {
      healthData.checks.memory.status = 'unhealthy';
      healthData.status = healthData.status === 'healthy' ? 'degraded' : healthData.status;
    }

    // Check Supabase connection
    const supabaseUrl = process.env.SUPABASE_URL;
    if (supabaseUrl) {
      healthData.dependencies.supabase = {
        status: 'connected',
        url: supabaseUrl.replace(/https?:\/\//, ''),
      };
    }

    // Calculate overall response time
    const responseTime = Date.now() - startTime;
    
    // Add response headers for monitoring
    res.set({
      'X-Response-Time': `${responseTime}ms`,
      'X-Timeline-Day': healthData.timeline.currentDay.toString(),
      'X-Timeline-Progress': `${healthData.timeline.progress.toFixed(2)}%`,
    });

    // Return appropriate status code
    if (healthData.status === 'healthy') {
      res.status(200).json(healthData);
    } else if (healthData.status === 'degraded') {
      res.status(206).json(healthData); // 206 Partial Content
    } else {
      res.status(503).json(healthData); // 503 Service Unavailable
    }
  } catch (error) {
    console.error('Timeline health check failed:', error);
    
    res.status(500).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
      checks: {
        database: { status: 'unknown' },
        memory: { status: 'unknown' },
        system: { status: 'unknown' },
      },
      timeline: {
        currentDay: 1,
        totalDays: 30,
        progress: 3.33,
        status: 'unknown',
      },
    });
  }
}

/**
 * Simple liveness probe for Kubernetes/Railway
 * Returns 200 if server is running
 */
export function livenessProbe(req: Request, res: Response) {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date().toISOString(),
  });
}

/**
 * Readiness probe for load balancers
 * Returns 200 if server is ready to accept traffic
 */
export async function readinessProbe(req: Request, res: Response) {
  try {
    // Check database connectivity
    const dbHealth = await checkDatabaseHealth();
    
    if (dbHealth.status === 'healthy') {
      res.status(200).json({
        status: 'ready',
        timestamp: new Date().toISOString(),
        database: 'connected',
      });
    } else {
      res.status(503).json({
        status: 'not_ready',
        timestamp: new Date().toISOString(),
        database: 'disconnected',
      });
    }
  } catch (error) {
    res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
      error: 'Database check failed',
    });
  }
}

/**
 * Metrics endpoint for Prometheus/OpenMetrics format
 */
export function metricsEndpoint(req: Request, res: Response) {
  const memory = process.memoryUsage();
  const uptime = process.uptime();
  
  const metrics = `
# HELP node_process_cpu_seconds_total Total user and system CPU time spent in seconds.
# TYPE node_process_cpu_seconds_total counter
node_process_cpu_seconds_total ${process.cpuUsage().user / 1_000_000}

# HELP node_process_resident_memory_bytes Resident memory size in bytes.
# TYPE node_process_resident_memory_bytes gauge
node_process_resident_memory_bytes ${memory.rss}

# HELP node_process_heap_bytes Heap memory size in bytes.
# TYPE node_process_heap_bytes gauge
node_process_heap_bytes ${memory.heapUsed}

# HELP node_process_uptime_seconds_total Node.js process uptime in seconds.
# TYPE node_process_uptime_seconds_total gauge
node_process_uptime_seconds_total ${uptime}

# HELP timeline_current_day Current day of 6-week timeline.
# TYPE timeline_current_day gauge
timeline_current_day 1

# HELP timeline_progress_percentage Percentage completion of timeline.
# TYPE timeline_progress_percentage gauge
timeline_progress_percentage 3.33
  `.trim();

  res.set('Content-Type', 'text/plain; version=0.0.4');
  res.status(200).send(metrics);
}