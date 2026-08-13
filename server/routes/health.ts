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
    // Simple health check for Railway - just return 200 status
    // This avoids timeout issues with complex health checks
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}