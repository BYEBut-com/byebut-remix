import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  windowStart: number;
  consecutiveFailures: number;
  blockedUntil?: number;
}

const WINDOW_MS = 60 * 1000; // 1 minuto
const MAX_PER_WINDOW = 5;
const CIRCUIT_BREAK_THRESHOLD = 10;
const CIRCUIT_BREAK_DURATION_MS = 5 * 60 * 1000; // 5 minutos

const store = new Map<string, RateLimitEntry>();

export function apoptosisRateLimiter(req: Request, res: Response, next: NextFunction): void {
  // Extraer userId del JWT (ya validado por auth middleware)
  const userId = (req as any).user?.id ?? req.ip ?? 'anonymous';
  const now = Date.now();

  let entry = store.get(userId) ?? { count: 0, windowStart: now, consecutiveFailures: 0 };

  // Circuit breaker
  if (entry.blockedUntil && now < entry.blockedUntil) {
    res.status(429).json({
      error: 'Circuit breaker active',
      retryAfter: Math.ceil((entry.blockedUntil - now) / 1000),
      code: 'CIRCUIT_BREAKER_OPEN',
    });
    return;
  }

  // Reset ventana si expiró
  if (now - entry.windowStart > WINDOW_MS) {
    entry = { count: 0, windowStart: now, consecutiveFailures: entry.consecutiveFailures };
  }

  // Rate limit
  if (entry.count >= MAX_PER_WINDOW) {
    entry.consecutiveFailures++;
    if (entry.consecutiveFailures >= CIRCUIT_BREAK_THRESHOLD) {
      entry.blockedUntil = now + CIRCUIT_BREAK_DURATION_MS;
    }
    store.set(userId, entry);
    res.status(429).json({
      error: 'Rate limit exceeded',
      limit: MAX_PER_WINDOW,
      windowSeconds: WINDOW_MS / 1000,
      code: 'RATE_LIMIT_EXCEEDED',
    });
    return;
  }

  entry.count++;
  store.set(userId, entry);
  return next();
}

// Reset failures en éxito (llamar desde el handler después de apoptosis exitosa)
export function recordApoptosisSuccess(userId: string) {
  const entry = store.get(userId);
  if (entry) {
    entry.consecutiveFailures = 0;
    entry.blockedUntil = undefined;
    store.set(userId, entry);
  }
}

// Record failure (llamar cuando apoptosis falla)
export function recordApoptosisFailure(userId: string) {
  const entry = store.get(userId) || {
    count: 0,
    windowStart: Date.now(),
    consecutiveFailures: 0,
  };

  entry.consecutiveFailures++;

  if (entry.consecutiveFailures >= CIRCUIT_BREAK_THRESHOLD) {
    entry.blockedUntil = Date.now() + CIRCUIT_BREAK_DURATION_MS;
  }

  store.set(userId, entry);
}
