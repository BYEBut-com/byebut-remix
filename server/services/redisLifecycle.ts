import { logger } from './logger.js';

type RedisCloser = () => Promise<void> | void;

const redisClosers = new Map<string, RedisCloser>();

export function registerRedisCloser(name: string, close: RedisCloser): void {
  redisClosers.set(name, close);
}

export async function shutdownRedisConnections(): Promise<void> {
  const closers = [...redisClosers.entries()];
  redisClosers.clear();

  const results = await Promise.allSettled(
    closers.map(([, close]) => Promise.resolve().then(close))
  );

  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      logger.warn('[RedisLifecycle] Redis connection failed to close', {
        client: closers[index]?.[0],
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  });
}
