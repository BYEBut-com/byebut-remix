import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

function mercadoPagoMode(environment) {
  const mode = environment.BYEBUT_MERCADOPAGO_MODE || 'simulation';
  if (mode !== 'simulation' && mode !== 'test') {
    throw new Error('BYEBUT_MERCADOPAGO_MODE must be "simulation" or "test" for local runs.');
  }

  if (mode === 'test') {
    const required = [
      'MERCADOPAGO_ACCESS_TOKEN',
      'MERCADOPAGO_PUBLIC_KEY',
      'MERCADOPAGO_WEBHOOK_SECRET',
    ];
    const missing = required.filter((name) => {
      const value = environment[name]?.trim();
      return !value || /your[-_]|placeholder|replace[-_ ]?me|change[-_ ]?me/i.test(value);
    });

    if (missing.length > 0) {
      throw new Error(
        `Mercado Pago test mode requires configured test credentials: ${missing.join(', ')}.`
      );
    }

    if (
      !environment.MERCADOPAGO_ACCESS_TOKEN.startsWith('TEST-') ||
      !environment.MERCADOPAGO_PUBLIC_KEY.startsWith('TEST-')
    ) {
      throw new Error(
        'Mercado Pago local test mode only accepts TEST- access tokens and public keys.'
      );
    }
  }

  return mode;
}

export function prepareLocalEnvironment(environment = process.env) {
  if (environment.BYEBUT_ALLOW_REMOTE_DEV_SERVICES === 'true') {
    throw new Error('Remote development services are disabled for local runs.');
  }

  const prepared = { ...environment };
  const paymentMode = mercadoPagoMode(environment);
  const simulatedMercadoPagoCredentials =
    paymentMode === 'simulation'
      ? {
          MERCADOPAGO_ACCESS_TOKEN: 'SIMULATION_TOKEN',
          MERCADOPAGO_PUBLIC_KEY: 'SIMULATION_PUBLIC_KEY',
          MERCADOPAGO_APP_ID: '',
          MERCADOPAGO_APP_SECRET: '',
          MERCADOPAGO_WEBHOOK_SECRET: '',
        }
      : {};
  const paymentEnvironment = {
    ...simulatedMercadoPagoCredentials,
    BYEBUT_MERCADOPAGO_MODE: paymentMode,
    FORCE_SIMULATION_MODE: paymentMode === 'test' ? 'false' : 'true',
    USE_DYNAMIC_MERCADOPAGO_TOKEN: 'false',
  };

  const databasePassword = environment.POSTGRES_PASSWORD?.trim();
  if (!databasePassword || !/^[A-Za-z0-9._~-]+$/.test(databasePassword)) {
    throw new Error(
      'Local mode requires POSTGRES_PASSWORD with a URL-safe value matching the local Docker Compose database.'
    );
  }

  const disabledExternalCredentials = Object.fromEntries(
    [
      'ANTHROPIC_API_KEY',
      'BRAVE_SEARCH_API_KEY',
      'CLOUDFLARE_API_KEY',
      'CLIMATETRADE_API_KEY',
      'DD_API_KEY',
      'DEEPSEEK_API_KEY',
      'DEEPSEEK_API_BASE_URL',
      'GEMINI_API_KEY',
      'GOLD_STANDARD_API_KEY',
      'GROQ_API_KEY',
      'HUGGINGFACE_HUB_TOKEN',
      'LLM_API_URL',
      'LLM_API_KEY',
      'OPENAI_API_KEY',
      'OPENROUTER_API_KEY',
      'PINATA_API_KEY',
      'REDIS_CLOUD_API_KEY',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'SENDGRID_API_KEY',
      'SLACK_WEBHOOK_URL',
      'TOGETHER_API_KEY',
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'VERA_API_KEY',
      'VERRA_API_KEY',
    ].map((name) => [name, ''])
  );
  // Supabase local (CLI) credentials. Random hex strings are NOT valid Supabase
  // keys — GoTrue/PostgREST reject them. Read the real keys from
  // `supabase status -o env`; fall back to the well-known local demo JWTs
  // (deterministic for the default local JWT secret, safe for dev only).
  const localSupabase = resolveLocalSupabaseCredentials(environment);
  const localSupabaseUrl = localSupabase.apiUrl;
  const localSupabaseAnonKey = localSupabase.anonKey;
  const localSupabaseServiceKey = localSupabase.serviceRoleKey;
  const localSupabaseDbUrl = localSupabase.dbUrl;

  return {
    ...prepared,
    ...paymentEnvironment,
    ...disabledExternalCredentials,
    NODE_ENV: 'development',
    LLM_PROVIDER: 'auto',
    DEEPSEEK_LOCAL_ENABLED: 'false',
    DEEPSEEK_LOCAL_DOWNLOAD: 'false',
    JWT_SECRET: randomBytes(32).toString('base64url'),
    // Single data source: the Supabase local Postgres (:54322). The compose
    // `db` service (:5433) is only for the containerized path, not host dev.
    DATABASE_URL: localSupabaseDbUrl,
    DB_HOST: '127.0.0.1',
    DB_PORT: '54322',
    DB_NAME: 'postgres',
    DB_USER: 'postgres',
    DB_PASSWORD: 'postgres',
    SUPABASE_URL: localSupabaseUrl,
    SUPABASE_ANON_KEY: localSupabaseAnonKey,
    SUPABASE_SERVICE_ROLE_KEY: localSupabaseServiceKey,
    NEXT_PUBLIC_SUPABASE_URL: localSupabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: localSupabaseAnonKey,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localSupabase.publishableKey,
    VITE_SUPABASE_URL: localSupabaseUrl,
    VITE_SUPABASE_ANON_KEY: localSupabaseAnonKey,
    VITE_SUPABASE_PUBLISHABLE_KEY: localSupabase.publishableKey,
    // La Aduana (:4040) es el edge filter: TODO el tráfico /api/* del
    // frontend pasa por ella (scanning + métricas + persistencia) y ella
    // forwardea a Express :3102, que sigue siendo el router de dominio
    // (blue-green, x-sidecar-key, agent VC). BACKEND_URL = edge, no Express.
    NEXT_PUBLIC_API_URL: 'http://127.0.0.1:4040',
    NEXT_PUBLIC_BACKEND_URL: 'http://127.0.0.1:4040',
    BACKEND_URL: 'http://127.0.0.1:4040',
    RUST_SIDECAR_URL: 'http://127.0.0.1:8080',
    NEXT_PUBLIC_RUST_SIDECAR_URL: 'http://127.0.0.1:8080',
    RUST_AUTONOMOUS_SIDECAR_URL: 'http://127.0.0.1:8084',
    RUST_MEDIA_SIDECAR_URL: 'http://127.0.0.1:8083',
    RUST_PREDICTION_SIDECAR_URL: 'http://127.0.0.1:8087',
    NEXT_PUBLIC_RUST_SIDECAR_WS_URL: 'ws://127.0.0.1:8080',
    NEXT_PUBLIC_RUST_WS_URL: 'ws://127.0.0.1:8080',
    NEXT_PUBLIC_BACKEND_WS_URL: 'ws://127.0.0.1:3102',
    NEXT_PUBLIC_SWARM_API_URL: 'http://127.0.0.1:8080/api/swarm',
    NEXT_PUBLIC_WS_URL: 'ws://127.0.0.1:8080/ws',
    RUST_WS_URL: 'ws://127.0.0.1:8080',
    GO_BACKEND_URL: 'http://127.0.0.1:8081',
    FRONTEND_URL: 'http://127.0.0.1:3100',
    NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3100',
    NEXT_PUBLIC_AGENT_URL: '',
    NEXT_PUBLIC_AGENT_APPLY_FIX_URL: '',
    NEXT_PUBLIC_AGENT_FILE_READ_URL: '',
    NEXT_PUBLIC_AGENT_FILE_WRITE_URL: '',
    NEXT_PUBLIC_AGENT_HEALTH_URL: '',
    NEXT_PUBLIC_AGENT_INSPECT_URL: '',
    NEXT_PUBLIC_AGENT_SHELL_URL: '',
    NEXT_PUBLIC_CRM_ENDPOINT: '',
    NEXT_PUBLIC_CRM_ENABLED: 'false',
    NEXT_PUBLIC_CRM_PROVIDER: 'none',
    NEXT_PUBLIC_CRM_API_KEY: '',
    CDN_URL: '',
    LOKI_URL: '',
    R2_ACCOUNT_ID: '',
    R2_ACCESS_KEY_ID: '',
    R2_SECRET_ACCESS_KEY: '',
    R2_ENDPOINT: 'http://127.0.0.1:9000',
    R2_PUBLIC_BASE_URL: '',
    REDIS_URL: '',
    BICC_CACHE_URL: 'http://127.0.0.1:8088',
    BICC_CACHE_TOKEN: 'dev-token-2026',
    BICC_WEBPACK_CACHE_ENABLED: 'false',
    SOLANA_RPC_URL: 'http://127.0.0.1:8899',
    SWARM_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };
}

// Well-known Supabase CLI local dev credentials (public demo values, only
// valid against `supabase start` local stacks — never against hosted projects).
const LOCAL_SUPABASE_FALLBACK = {
  apiUrl: 'http://127.0.0.1:54321',
  dbUrl: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  anonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
  serviceRoleKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU',
  publishableKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
};

/**
 * Resolve real credentials of the running local Supabase CLI stack.
 * Runs `npx supabase status -o env` (same output consumed by developers) and
 * parses KEY="value" lines. Falls back to the standard local demo keys when
 * the CLI is unavailable — those are deterministic per local install.
 */
let cachedLocalSupabase = null;

function resolveLocalSupabaseCredentials() {
  if (cachedLocalSupabase) return cachedLocalSupabase;
  try {
    const isWindows = process.platform === 'win32';
    const result = spawnSync(isWindows ? 'npx.cmd' : 'npx', ['supabase', 'status', '-o', 'env'], {
      encoding: 'utf8',
      timeout: 30000,
      windowsHide: true,
    });
    if (result.status === 0 && result.stdout) {
      const vars = {};
      for (const line of result.stdout.split(/\r?\n/)) {
        const match = line.match(/^([A-Z_]+)="?(.*?)"?\s*$/);
        if (match) vars[match[1]] = match[2];
      }
      if (vars.API_URL && vars.ANON_KEY && vars.SERVICE_ROLE_KEY) {
        cachedLocalSupabase = {
          apiUrl: vars.API_URL,
          dbUrl: vars.DB_URL || LOCAL_SUPABASE_FALLBACK.dbUrl,
          anonKey: vars.ANON_KEY,
          serviceRoleKey: vars.SERVICE_ROLE_KEY,
          publishableKey: vars.PUBLISHABLE_KEY || vars.ANON_KEY,
        };
        return cachedLocalSupabase;
      }
    }
  } catch {
    // CLI not available — use fallback demo credentials below.
  }
  cachedLocalSupabase = { ...LOCAL_SUPABASE_FALLBACK };
  return cachedLocalSupabase;
}
