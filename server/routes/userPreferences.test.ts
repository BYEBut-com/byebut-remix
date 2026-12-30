import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import http from 'node:http';

type Row = {
  id: string;
  user_id: string;
  notifications: Record<string, unknown> | null;
  updated_at: string;
};

let dbRows: Row[] = [];
let currentUserId: string | undefined = 'user-1';
let idSeq = 1;

function createMockSupabase() {
  return {
    from: (table: string) => {
      if (table !== 'user_preferences') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => {
          const filters: Array<(r: Row) => boolean> = [];
          const query = {
            eq: (col: keyof Row, val: unknown) => {
              filters.push((r) => r[col] === val);
              return query;
            },
            order: () => query,
            limit: () => query,
            maybeSingle: async () => {
              const matched = dbRows.filter((r) => filters.every((f) => f(r)));
              matched.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
              return { data: matched[0] ?? null, error: null };
            },
          };
          return query;
        },
        update: (payload: Partial<Row>) => {
          const filters: Array<(r: Row) => boolean> = [];
          const query = {
            eq: (col: keyof Row, val: unknown) => {
              filters.push((r) => r[col] === val);
              return query;
            },
            then: (resolve: (val: { error: null }) => void) => {
              for (const row of dbRows) {
                if (filters.every((f) => f(row))) {
                  Object.assign(row, payload);
                }
              }
              resolve({ error: null });
            },
          };
          return query;
        },
        insert: async (payload: {
          user_id: string;
          notifications: Record<string, unknown>;
          updated_at: string;
        }) => {
          dbRows.push({
            id: `pref-${idSeq++}`,
            user_id: payload.user_id,
            notifications: payload.notifications,
            updated_at: payload.updated_at,
          });
          return { error: null };
        },
      };
    },
  };
}

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: createMockSupabase(),
}));

vi.mock('../middleware/auth', () => ({
  authenticateUser: (
    req: express.Request & { user?: { id: string } },
    _res: express.Response,
    next: express.NextFunction
  ) => {
    if (currentUserId) {
      req.user = { id: currentUserId };
    }
    next();
  },
}));

async function loadApp() {
  vi.resetModules();
  const { default: userPreferencesRouter } = await import('./userPreferences');
  const app = express();
  app.use(express.json());
  app.use('/api/user-preferences', userPreferencesRouter);
  return app;
}

async function request(
  app: express.Express,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        return reject(new Error('Invalid address'));
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method,
          headers: payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : undefined,
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            server.close();
            resolve({
              status: res.statusCode ?? 0,
              json: data ? JSON.parse(data) : null,
            });
          });
        }
      );
      req.on('error', (err) => {
        server.close();
        reject(err);
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

describe('userPreferences route (Postgres-backed)', () => {
  beforeEach(() => {
    dbRows = [];
    currentUserId = 'user-1';
    idSeq = 1;
  });

  it('returns default preferences when user has no persisted row', async () => {
    const app = await loadApp();
    const res = await request(app, 'GET', '/api/user-preferences');
    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      storageMode: 'cloud',
      ecoAlerts: true,
      weeklyDigest: false,
    });
  });

  it('persists preferences across a logical restart (fresh router instance)', async () => {
    const app1 = await loadApp();
    const putRes = await request(app1, 'PUT', '/api/user-preferences', {
      storageMode: 'local',
      ecoAlerts: false,
      weeklyDigest: true,
    });
    expect(putRes.status).toBe(200);
    expect(putRes.json).toEqual({
      storageMode: 'local',
      ecoAlerts: false,
      weeklyDigest: true,
    });

    // Simulate restart by loading a completely new router instance
    const app2 = await loadApp();
    const getRes = await request(app2, 'GET', '/api/user-preferences');
    expect(getRes.status).toBe(200);
    expect(getRes.json).toEqual({
      storageMode: 'local',
      ecoAlerts: false,
      weeklyDigest: true,
    });
  });

  it('preserves existing notifications keys and ignores user_id in body/query', async () => {
    dbRows.push({
      id: 'pref-existing',
      user_id: 'user-1',
      notifications: { email: true, screenTime: true },
      updated_at: '2026-12-30T00:00:00.000Z',
    });

    const app = await loadApp();
    const putRes = await request(app, 'PUT', '/api/user-preferences?user_id=user-victim', {
      user_id: 'user-victim',
      storageMode: 'hybrid',
      ecoAlerts: true,
      weeklyDigest: true,
    });

    expect(putRes.status).toBe(200);
    expect(putRes.json).toEqual({
      storageMode: 'hybrid',
      ecoAlerts: true,
      weeklyDigest: true,
    });
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0].user_id).toBe('user-1');
    expect(dbRows[0].notifications).toEqual({
      email: true,
      screenTime: true,
      storageMode: 'hybrid',
      ecoAlerts: true,
      weeklyDigest: true,
    });

    // Different user must still see defaults
    currentUserId = 'user-victim';
    const victimRes = await request(app, 'GET', '/api/user-preferences');
    expect(victimRes.status).toBe(200);
    expect(victimRes.json).toEqual({
      storageMode: 'cloud',
      ecoAlerts: true,
      weeklyDigest: false,
    });
  });

  it('returns 400 on invalid preferences and 401 when unauthenticated', async () => {
    const app = await loadApp();
    const badRes = await request(app, 'PUT', '/api/user-preferences', {
      storageMode: 'invalid-mode',
    });
    expect(badRes.status).toBe(400);
    expect(badRes.json.error).toBe('INVALID_PREFERENCES');

    currentUserId = undefined;
    const unauthRes = await request(app, 'GET', '/api/user-preferences');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.json.error).toBe('UNAUTHORIZED');
  });
});
