import { randomBytes } from 'node:crypto';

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
      'STRIPE_PUBLISHABLE_KEY',
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'TOGETHER_API_KEY',
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'VERA_API_KEY',
      'VERRA_API_KEY',
    ].map((name) => [name, ''])
  );
  const localSupabaseUrl = 'http://127.0.0.1:54321';
  const localSupabaseAnonKey = randomBytes(32).toString('hex');

  return {
    ...prepared,
    ...paymentEnvironment,
    ...disabledExternalCredentials,
    NODE_ENV: 'development',
    LLM_PROVIDER: 'auto',
    DEEPSEEK_LOCAL_ENABLED: 'false',
    DEEPSEEK_LOCAL_DOWNLOAD: 'false',
    JWT_SECRET: randomBytes(32).toString('base64url'),
    DATABASE_URL: `postgresql://postgres:${databasePassword}@127.0.0.1:5432/byebut_staging`,
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'byebut_staging',
    DB_USER: 'postgres',
    DB_PASSWORD: databasePassword,
    SUPABASE_URL: localSupabaseUrl,
    SUPABASE_ANON_KEY: localSupabaseAnonKey,
    SUPABASE_SERVICE_ROLE_KEY: randomBytes(32).toString('hex'),
    NEXT_PUBLIC_SUPABASE_URL: localSupabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: localSupabaseAnonKey,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localSupabaseAnonKey,
    VITE_SUPABASE_URL: localSupabaseUrl,
    VITE_SUPABASE_ANON_KEY: localSupabaseAnonKey,
    VITE_SUPABASE_PUBLISHABLE_KEY: localSupabaseAnonKey,
    NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3002',
    NEXT_PUBLIC_BACKEND_URL: 'http://127.0.0.1:3002',
    BACKEND_URL: 'http://127.0.0.1:3002',
    RUST_SIDECAR_URL: 'http://127.0.0.1:8080',
    NEXT_PUBLIC_RUST_SIDECAR_URL: 'http://127.0.0.1:8080',
    RUST_AUTONOMOUS_SIDECAR_URL: 'http://127.0.0.1:8084',
    RUST_MEDIA_SIDECAR_URL: 'http://127.0.0.1:8083',
    RUST_PREDICTION_SIDECAR_URL: 'http://127.0.0.1:8087',
    NEXT_PUBLIC_RUST_SIDECAR_WS_URL: 'ws://127.0.0.1:8080',
    NEXT_PUBLIC_RUST_WS_URL: 'ws://127.0.0.1:8080',
    NEXT_PUBLIC_BACKEND_WS_URL: 'ws://127.0.0.1:3002',
    NEXT_PUBLIC_SWARM_API_URL: 'http://127.0.0.1:8080/api/swarm',
    NEXT_PUBLIC_WS_URL: 'ws://127.0.0.1:8080/ws',
    RUST_WS_URL: 'ws://127.0.0.1:8080',
    GO_BACKEND_URL: 'http://127.0.0.1:8081',
    FRONTEND_URL: 'http://127.0.0.1:3000',
    NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000',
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
    BICC_CACHE_URL: '',
    BICC_CACHE_TOKEN: '',
    BICC_WEBPACK_CACHE_ENABLED: 'false',
    SOLANA_RPC_URL: 'http://127.0.0.1:8899',
    SWARM_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };
}
