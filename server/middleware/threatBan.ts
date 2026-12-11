/**
 * Threat Ban middleware — bloquea IPs/indicadores marcados por la red de
 * vacunas (ThreatMesh). Se monta antes del rate limiter y de las rutas de
 * negocio para que un ban de la malla P2P aplique en el edge del API.
 *
 * Fail-open: si Redis no responde, no bloquea (la malla sigue propagando
 * alertas; el ban es best-effort hasta que Redis vuelva).
 */

import type { Request, Response, NextFunction } from 'express';
import { getRedisClient } from '../lib/redis.js';
import { logger } from '../services/logger.js';

const BAN_PREFIX = 'byebut:threat:ban:';

export async function threatBanMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  // No banear health checks ni la propia malla de amenazas.
  if (req.path.startsWith('/health') || req.path.startsWith('/api/v1/threats')) {
    next();
    return;
  }

  const client = getRedisClient();
  if (!client) {
    next();
    return;
  }

  try {
    const ip = req.ip || req.socket.remoteAddress || '';
    const normalized = ip.replace(/^::ffff:/, '');
    const banned = await client.get(`${BAN_PREFIX}${normalized}`);
    if (banned) {
      let reason = 'threat_mesh_ban';
      try {
        reason = JSON.parse(banned).reason ?? reason;
      } catch {}
      logger.warn('[ThreatBan] blocked request', { ip: normalized, reason });
      res.status(403).json({
        error: 'THREAT_BAN_ACTIVE',
        message: 'IP bloqueada por la red de vacunas de seguridad.',
      });
      return;
    }
  } catch (error) {
    logger.warn('[ThreatBan] check failed, allowing request', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  next();
}
