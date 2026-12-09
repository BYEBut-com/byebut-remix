import { Router, Request, Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { extractJWTDevBypass, authenticateUserDevBypass } from '../middleware/auth.js';
import { isResponsibleGamingBlocked } from './casinoLimits.js';

// ============================================================================
// GAME DEV SIDECAR PROXY
// ============================================================================
// Generic authenticated proxy to rust-game-dev-sidecar (port 8090).
//
// Express path → upstream mapping:
//   /api/v1/game-dev/unity/*    → /api/v1/unity/*       (engine endpoints)
//   /api/v1/game-dev/unreal/*   → /api/v1/unreal/*
//   /api/v1/game-dev/godot/*    → /api/v1/godot/*
//   /api/v1/game-dev/assets/*   → /api/v1/assets/*
//   /api/v1/game-dev/<other>    → /api/v1/game-dev/<other>
//                                 (learning/*, design, translate, consistency,
//                                  casino/* — juegos play-money provably-fair)
// ============================================================================

const PROXY_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE']);
const DEFAULT_GAME_DEV_URL = 'http://127.0.0.1:8090';
const ENGINE_PREFIXES = ['unity/', 'unreal/', 'godot/', 'assets/'];

const router = Router();
const bridge = new RustSidecarBridge(process.env.GAME_DEV_SIDECAR_URL || DEFAULT_GAME_DEV_URL);

// DevBypass: en NODE_ENV=development no exige JWT (dev@byebut.local mock);
// en producción cae al auth real. El sidecar sigue exigiendo x-sidecar-key,
// que RustSidecarBridge inyecta server-side.

// GET /casino/export/:game — export B2B descargable. Ruta dedicada (antes
// del wildcard) para poder setear Content-Disposition: el wildcard
// responde JSON inline sin headers de descarga. Upstream:
//   /api/v1/game-dev/casino/export/{game} → sidecar /api/v1/game-dev/casino/export/{game}
router.get(
  '/casino/export/:game',
  extractJWTDevBypass(),
  authenticateUserDevBypass(),
  async (req: Request, res: Response) => {
    try {
      const game = String(req.params.game ?? '');
      const qsIndex = req.originalUrl.indexOf('?');
      const queryString = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : '';
      const data = await bridge.proxyRequest<unknown>(
        'GET',
        `/api/v1/game-dev/casino/export/${encodeURIComponent(game)}${queryString}`
      );
      const filename = `${game.replace(/[^a-zA-Z0-9_-]/g, '-')}-export.json`;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).json(data);
    } catch (error: any) {
      const status = error?.response?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        return res.status(status).json(error?.response?.data ?? { error: 'upstream_error' });
      }
      return res.status(502).json({
        error: 'upstream_unavailable',
        message: error?.message || 'Game Dev sidecar unavailable',
      });
    }
  }
);

router.all(
  '/*',
  extractJWTDevBypass(),
  authenticateUserDevBypass(),
  async (req: Request, res: Response) => {
    if (!PROXY_METHODS.has(req.method)) {
      return res.status(405).json({ error: 'method_not_allowed' });
    }
    try {
      const splat = (req.params as Record<string, string>)[0] ?? '';
      // Juego responsable: auto-exclusión/cool-off activos bloquean los plays
      // de casino (POST .../play). Fail-open si la query falla — el limits
      // service es best-effort, no debe tirar el juego abajo.
      if (req.method === 'POST' && /^casino\/.*\/play$/.test(splat)) {
        const uid = (req as Request & { user?: { id?: string } }).user?.id;
        if (uid) {
          try {
            if (await isResponsibleGamingBlocked(uid)) {
              return res.status(403).json({
                error: 'RESPONSIBLE_GAMING_BLOCKED',
                message:
                  'Tu cuenta está en auto-exclusión o período de pausa. No se pueden jugar partidas.',
              });
            }
          } catch {
            // fail-open: si no se puede verificar, no bloquear el juego
          }
        }
      }
      // req.params no incluye el query string — hay que reenviarlo a mano
      // o el sidecar nunca ve ?config=1 / ?reveal=true (casino fairness).
      const qsIndex = req.originalUrl.indexOf('?');
      const queryString = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : '';
      const upstream =
        splat === 'health'
          ? '/health'
          : ENGINE_PREFIXES.some((p) => splat.startsWith(p))
            ? `/api/v1/${splat}`
            : `/api/v1/game-dev/${splat}`;
      const data = await bridge.proxyRequest<unknown>(
        req.method as 'GET' | 'POST' | 'PUT' | 'DELETE',
        upstream + queryString,
        req.method === 'GET' || req.method === 'DELETE' ? undefined : req.body
      );
      return res.status(200).json(data);
    } catch (error: any) {
      const status = error?.response?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        return res.status(status).json(error?.response?.data ?? { error: 'upstream_error' });
      }
      return res.status(502).json({
        error: 'upstream_unavailable',
        message: error?.message || 'Game Dev sidecar unavailable',
      });
    }
  }
);

export const gameDevRoutes = router;
