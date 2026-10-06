/**
 * Health Check Endpoint for Railway
 * This endpoint is used by Railway to monitor service health
 */

import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../services/dbCheck.js';

export function healthCheck(_req: Request, res: Response) {
  res.status(200).json({
    status: 'ok',
    check: 'liveness',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

export async function readinessCheck(_req: Request, res: Response) {
  const database = await checkDatabaseHealth();
  const ready = database.status === 'healthy';

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    check: 'readiness',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        status: database.status,
        latencyMs: database.latencyMs,
      },
    },
  });
}
