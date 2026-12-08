import { Router, type Request, type Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { extractJWTDevBypass, authenticateUserDevBypass } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

type JsonRecord = Record<string, unknown>;

interface CasinoGame {
  game_id: string;
  name: string;
  type: string;
  source: string;
  provably_fair: boolean;
  pot: number | null;
  plays: number;
  wins: number;
  volume: number;
  returned: number;
}

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function nonNegativeNumber(record: JsonRecord, key: string, context: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid casino metric: ${context}.${key}`);
  }
  return value;
}

function buildCasinoFloorStatus(catalogData: unknown, statsData: unknown) {
  const catalog = asRecord(catalogData);
  const stats = asRecord(statsData);
  if (!catalog || !Array.isArray(catalog.games) || !stats || !asRecord(stats.games)) {
    throw new Error('Casino sidecar returned an invalid catalog or stats payload');
  }
  if (typeof stats.timestamp !== 'string' || !Number.isFinite(Date.parse(stats.timestamp))) {
    throw new Error('Casino sidecar returned an invalid stats timestamp');
  }
  if (stats.pots !== undefined && !asRecord(stats.pots)) {
    throw new Error('Casino sidecar returned an invalid pots payload');
  }

  const statsByGame = asRecord(stats.games) as JsonRecord;
  const pots = asRecord(stats.pots) ?? {};
  const games: CasinoGame[] = catalog.games.map((item, index) => {
    const game = asRecord(item);
    if (
      !game ||
      typeof game.game_id !== 'string' ||
      typeof game.name !== 'string' ||
      typeof game.type !== 'string' ||
      typeof game.source !== 'string' ||
      typeof game.provably_fair !== 'boolean'
    ) {
      throw new Error(`Casino sidecar returned an invalid game at index ${index}`);
    }

    const rawGameStats = statsByGame[game.game_id];
    const gameStats =
      rawGameStats === undefined
        ? { plays: 0, wins: 0, volume: 0, returned: 0 }
        : asRecord(rawGameStats);
    if (!gameStats) {
      throw new Error(`Casino sidecar returned invalid stats for ${game.game_id}`);
    }
    const pot = pots[game.game_id];
    if (pot !== undefined && (typeof pot !== 'number' || !Number.isSafeInteger(pot) || pot < 0)) {
      throw new Error(`Casino sidecar returned an invalid pot for ${game.game_id}`);
    }

    return {
      game_id: game.game_id,
      name: game.name,
      type: game.type,
      source: game.source,
      provably_fair: game.provably_fair,
      pot: typeof pot === 'number' ? pot : null,
      plays: nonNegativeNumber(gameStats, 'plays', game.game_id),
      wins: nonNegativeNumber(gameStats, 'wins', game.game_id),
      volume: nonNegativeNumber(gameStats, 'volume', game.game_id),
      returned: nonNegativeNumber(gameStats, 'returned', game.game_id),
    };
  });

  const totals = games.reduce(
    (result, game) => ({
      plays: result.plays + game.plays,
      wins: result.wins + game.wins,
      volume: result.volume + game.volume,
      returned: result.returned + game.returned,
    }),
    { plays: 0, wins: 0, volume: 0, returned: 0 }
  );
  if (!Object.values(totals).every(Number.isSafeInteger)) {
    throw new Error('Casino sidecar stats exceed safe numeric precision');
  }
  const houseNet = totals.volume - totals.returned;
  if (!Number.isSafeInteger(houseNet)) {
    throw new Error('Casino sidecar net balance exceeds safe numeric precision');
  }

  return {
    source: 'rust-game-dev-sidecar',
    updated_at: stats.timestamp,
    games_available: games.length,
    games,
    players: { active: null, instrumented: false },
    totals: {
      ...totals,
      house_net: houseNet,
      unit: 'play-money credits',
    },
  };
}

const router = Router();
const DEFAULT_GAME_DEV_URL = 'http://127.0.0.1:8090';
const bridge = new RustSidecarBridge(process.env.GAME_DEV_SIDECAR_URL || DEFAULT_GAME_DEV_URL);

router.get(
  '/status',
  extractJWTDevBypass(),
  authenticateUserDevBypass(),
  async (_req: Request, res: Response) => {
    try {
      const [catalog, stats] = await Promise.all([
        bridge.proxyRequest<unknown>('GET', '/api/v1/game-dev/casino/games'),
        bridge.proxyRequest<unknown>('GET', '/api/v1/game-dev/casino/stats'),
      ]);
      return res.status(200).json(buildCasinoFloorStatus(catalog, stats));
    } catch (error) {
      logger.error('[casino-floor] status request failed', error);
      return res.status(502).json({
        error: 'casino_floor_unavailable',
        message: 'No se pudo obtener el estado actual del casino floor.',
      });
    }
  }
);

export const casinoFloorRoutes = router;
export { buildCasinoFloorStatus };
