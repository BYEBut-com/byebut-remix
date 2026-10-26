import { randomBytes } from 'node:crypto';

export function prepareLocalEnvironment(environment = process.env) {
  const prepared = { ...environment };
  if (environment.BYEBUT_ALLOW_REMOTE_DEV_SERVICES === 'true') {
    return prepared;
  }

  return {
    ...prepared,
    NODE_ENV: 'development',
    JWT_SECRET: randomBytes(32).toString('base64url'),
    DATABASE_URL: 'postgres://byebut:local-dev-only@127.0.0.1:5432/byebut_local',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_ANON_KEY: randomBytes(32).toString('hex'),
    SUPABASE_SERVICE_ROLE_KEY: randomBytes(32).toString('hex'),
    SWARM_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    FORCE_SIMULATION_MODE: 'true',
  };
}
