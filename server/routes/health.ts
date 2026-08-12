/**
 * Health Check Endpoint for Railway
 * This endpoint is used by Railway to monitor service health
 */

import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../services/dbCheck.js';
import { checkR2Health } from '../services/storageR2.js';
import { getPoolStats } from '../services/dbPool.js';

export async function healthCheck(req: Request, res: Response) {
  try {
    const startTime = Date.now();

    // Check database connection
    const dbHealth = await checkDatabaseHealth();
    const dbStats = await getPoolStats();

    // Check R2 storage
    const r2Health = await checkR2Health();

    // Check Rust Sidecar connection
    const rustSidecarUrl = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
    let rustHealth = { status: 'unknown', latency: 0 };

    try {
      const rustStart = Date.now();
      const rustResponse = await fetch(`${rustSidecarUrl}/api/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000), // 5 second timeout
      });
      const rustLatency = Date.now() - rustStart;

      if (rustResponse.ok) {
        rustHealth = {
          status: 'healthy',
          latency: rustLatency,
        };
      } else {
        rustHealth = {
          status: 'unhealthy',
          latency: rustLatency,
          error: `HTTP ${rustResponse.status}`,
        };
      }
    } catch (error) {
      rustHealth = {
        status: 'unreachable',
        latency: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }

    const overallHealth = 
      dbHealth.status === 'healthy' && 
      r2Health.status === 'healthy' &&
      (rustHealth.status === 'healthy' || rustHealth.status === 'unknown')
        ? 'healthy'
        : 'degraded';

    const response = {
      status: overallHealth,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      version: process.env.npm_package_version || '0.0.0',
      services: {
        database: {
          status: dbHealth.status,
          latency: dbHealth.latency,
          pool: dbStats,
        },
        storage: {
          status: r2Health.status,
          latency: r2Health.latency,
        },
        rustSidecar: rustHealth,
      },
      responseTime: Date.now() - startTime,
    };

    // Return appropriate HTTP status
    const statusCode = overallHealth === 'healthy' ? 200 : 503;
    res.status(statusCode).json(response);

  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}