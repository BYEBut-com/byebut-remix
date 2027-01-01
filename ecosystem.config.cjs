// PM2 ecosystem — servicios ByeBut que deben sobrevivir al cierre de sesión.
// Uso:
//   pm2 start ecosystem.config.cjs
//   pm2 save                       # guardar lista para resurrect
//   pm2-startup install && pm2 save # auto-arranque en login de Windows
// Logs: logs/pm2-<name>.log

const path = require('path');
const fs = require('fs');
const ROOT = __dirname;

// Lee una var del .env raíz sin exponerla en logs.
function envFromFile(key, relPath = '.env') {
  try {
    const env = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    const line = env.split(/\r?\n/).find((l) => l.startsWith(key + '='));
    return line ? line.slice(key.length + 1).trim() : undefined;
  } catch {
    return undefined;
  }
}

function firstFactcheckKey() {
  const explicit = envFromFile('BYEBUT_FACTCHECK_KEY');
  if (explicit) return explicit;
  const raw =
    envFromFile('BYEBUT_FACTCHECK_API_KEYS', path.join('rust-prediction-sidecar', '.env')) ||
    envFromFile('BYEBUT_FACTCHECK_API_KEYS');
  if (!raw) return undefined;
  const first = raw.split(',')[0]?.split(':')[0]?.trim();
  return first || undefined;
}

const SIDECAR_API_KEY = envFromFile('SIDECAR_API_KEY');
const FACTCHECK_KEY = firstFactcheckKey();

// Evita heredar http_proxy/https_proxy efímeros del entorno de shell/IDE que rompen reqwest hacia 127.0.0.1.
const cleanProxyEnv = {
  http_proxy: '',
  https_proxy: '',
  HTTP_PROXY: '',
  HTTPS_PROXY: '',
  all_proxy: '',
  ALL_PROXY: '',
  NO_PROXY: '127.0.0.1,localhost',
  no_proxy: '127.0.0.1,localhost',
};

const base = {
  autorestart: true,
  // Ventana de gracia amplia: un huérfano puede retener el puerto hasta que
  // auto-remediate lo mate (ciclo ~minutos). Con max_restarts bajo el proceso
  // caía en restart-loop y pm2 lo daba por muerto ("swarm caído").
  max_restarts: 50,
  restart_delay: 3000,
  exp_backoff_restart_delay: 2000,
  merge_logs: true,
};

const logs = (name) => ({
  out_file: path.join(ROOT, 'logs', `pm2-${name}.out.log`),
  error_file: path.join(ROOT, 'logs', `pm2-${name}.err.log`),
});

module.exports = {
  apps: [
    {
      name: 'byebut-landing',
      cwd: path.join(ROOT, 'landing-next'),
      script: 'C:\\Program Files\\nodejs\\node.exe',
      // Auto-switch dev/prod: si existe .next/BUILD_ID (salida de `next build`)
      // sirve el bundle de producción (~400MB RAM) en vez de `next dev`
      // (~1.5-2GB + compiles on-demand que OOM-ean con el host al ~95% RAM).
      // Sin BUILD_ID cae a dev — el modo de trabajo normal no cambia.
      // Para volver a dev: borrar landing-next/.next/BUILD_ID.
      args: fs.existsSync(path.join(ROOT, 'landing-next', '.next', 'BUILD_ID'))
        ? 'node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100'
        : 'node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3100',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
        NEXT_PRIVATE_DISABLE_TURBOPACK: '1',
        NODE_ENV: 'development',
        // Next rewrites /api/* → la Aduana (:4040, edge filter que forwardea
        // a Express :3102). BACKEND_URL = edge, no Express directo.
        BACKEND_URL: 'http://127.0.0.1:4040',
        // Área interna (/admin/internal/*, /ide): sin esto el build de prod
        // la oculta con 404 (checkAdminAccess → 'hidden'). Solo loopback local.
        ENABLE_INTERNAL_IDE: 'true',
        // Supabase vars requeridas por proxy.ts SSR (NEXT_PUBLIC_* son necesarias en runtime)
        NEXT_PUBLIC_SUPABASE_URL: envFromFile('NEXT_PUBLIC_SUPABASE_URL'),
        NEXT_PUBLIC_SUPABASE_ANON_KEY: envFromFile('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: envFromFile('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
      },
      ...base,
      max_memory_restart: '2G',
      ...logs('landing'),
    },
    {
      name: 'byebut-api',
      cwd: ROOT,
      // script=node.exe (binario) en vez de .js: pm2 lo spawnea como exe con
      // windowsHide → sin ventana negra. Como .js usaba fork() y mostraba consola.
      script: 'C:\\Program Files\\nodejs\\node.exe',
      // node + loader tsx directo = UN solo proceso (sin el hijo que spawnea
      // `tsx` cli) → pm2 lo oculta con windowsHide y no hay ventana negra.
      args: '--require ./node_modules/tsx/dist/preflight.cjs --import file:///C:/Users/byebu/Desktop/ByeBut%20Remix/node_modules/tsx/dist/loader.mjs server/index.ts',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
        PORT: '3102',
        FRONTEND_URL: 'http://localhost:3100',
        // El server ejecuta `byebut-sculpt` (binario del motor 3D) por PATH para
        // /api/v1/assets/generate — exponer el dir de binarios del sidecar.
        PATH: [path.join(ROOT, 'rust-media-sidecar', 'bin'), process.env.PATH]
          .filter(Boolean)
          .join(';'),
        // api.byebut.com (Cloudflare Tunnel → este mismo :3102) es el origen
        // público del backend — el frontend en Vercel lo consume vía rewrites.
        ALLOWED_ORIGINS:
          'http://localhost:3100,http://localhost:3102,https://byebut.com,https://www.byebut.com',
        CORS_ALLOWED_ORIGINS:
          'http://localhost:3100,http://localhost:3102,https://byebut.com,https://www.byebut.com',
        // dotenv no pisa vars ya presentes en el entorno del daemon PM2 —
        // inyectar explícito garantiza que el server use las keys de .env.
        ...(envFromFile('SUPABASE_URL') ? { SUPABASE_URL: envFromFile('SUPABASE_URL') } : {}),
        ...(envFromFile('SUPABASE_SERVICE_ROLE_KEY')
          ? { SUPABASE_SERVICE_ROLE_KEY: envFromFile('SUPABASE_SERVICE_ROLE_KEY') }
          : {}),
        ...(envFromFile('SUPABASE_ANON_KEY')
          ? { SUPABASE_ANON_KEY: envFromFile('SUPABASE_ANON_KEY') }
          : {}),
        ...(envFromFile('NEXT_PUBLIC_SUPABASE_URL')
          ? { NEXT_PUBLIC_SUPABASE_URL: envFromFile('NEXT_PUBLIC_SUPABASE_URL') }
          : {}),
        ...(envFromFile('NEXT_PUBLIC_SUPABASE_ANON_KEY')
          ? { NEXT_PUBLIC_SUPABASE_ANON_KEY: envFromFile('NEXT_PUBLIC_SUPABASE_ANON_KEY') }
          : {}),
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...base,
      max_memory_restart: '1G',
      ...logs('api'),
    },
    // PHASE 1 MITIGATION (2026-12-28): Commented out non-critical sidecars to free ~200MB RAM
    // Restore by uncommenting after OOM resolved
    // {
    //   name: 'byebut-sidecar-l1',
    //   cwd: path.join(ROOT, 'rust-sidecar'),
    //   script: path.join(ROOT, 'target', 'release', 'byebut-sidecar.exe'),
    //   env: {
    //     ...cleanProxyEnv,
    //     RUST_LOG: 'info',
    //     // HOST loopback + NODE_ENV dev + RAILWAY_ENVIRONMENT vacío: el monolito
    //     // carga ../.env (raíz) vía dotenvy, que trae RAILWAY_ENVIRONMENT=production.
    //     // Sin estos overrides entra en modo producción → bindea 0.0.0.0 y NO monta
    //     // /api/v1/autonomous/* (solo en dev). Espejo de start-local.ps1.
    //     HOST: '127.0.0.1',
    //     NODE_ENV: 'development',
    //     RAILWAY_ENVIRONMENT: '',
    //     // Express bajo PM2 corre en :3102 (sin esto DRP usaba :3102 y flooded pm2-sidecar-l1.out.log).
    //     EXPRESS_URL: 'http://127.0.0.1:3102',
    //   },
    //   ...base,
    //   ...logs('sidecar-l1'),
    // },
    {
      name: 'byebut-prediction-sidecar',
      cwd: path.join(ROOT, 'rust-prediction-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-prediction-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        HOST: '127.0.0.1',
        RUST_LOG: 'info',
        // Embeddings locales vía :8092 → Ollama real (nomic-embed-text, 768d).
        // 2026-12-01: gemini-embedding-001 agotaba la cuota free-tier de Google
        // (1000 req/día) → 97% remote_error en llm_requests. nomic vuelve a
        // funcionar porque BYEBUT_LLM_DISABLE_LOCAL=0 en byebut-llm-sidecar.
        // OJO: vectores en espacio nomic/768 — los de Gemini (3072d) quedan en
        // semantic_store pero no se mezclan (key por modelo).
        BYEBUT_EMBED_MODEL: 'nomic-embed-text:latest',
        // Autopilot en modo apply: el flag vive en el .env raíz pero este
        // proceso carga rust-prediction-sidecar/.env (dotenv se detiene en
        // el .env más cercano) → hay que inyectarlo explícito. La promoción
        // real sigue gated por evidencia (win_rate ≥0.6 + eligible_for_promotion).
        BYEBUT_AUTOPILOT_PROMOTE: 'on',
        // Host governor (2026-12-27): el sidecar es el proceso pm2 más
        // pesado (~1GB + picos de CPU por scans del corpus canónico).
        // BelowNormal le cede CPU al IDE/browser; el TTL de reportes
        // sube a 5min — los agregados de battery toleran staleness y
        // cada miss re-parsea ~500MB de JSONL (segundos de CPU).
        BYEBUT_PROCESS_PRIORITY: 'below_normal',
        BYEBUT_BATTERY_REPORT_TTL_SECS: '300',
      },
      ...base,
      // ~1GB + picos de CPU por scans del corpus — sin tope un leak
      // contribuye al OOM del host (93% RAM observado 2026-12-31).
      max_memory_restart: '1536M',
      ...logs('prediction'),
    },
    {
      name: 'byebut-media-sidecar',
      cwd: path.join(ROOT, 'rust-media-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-media-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        RUST_MEDIA_SIDECAR_HOST: '127.0.0.1',
        RUST_MEDIA_SIDECAR_PORT: '8083',
        RUST_LOG: 'info',
      },
      ...base,
      ...logs('media'),
    },
    {
      name: 'byebut-autonomous-sidecar',
      cwd: path.join(ROOT, 'rust-autonomous-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-autonomous-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        HOST: '127.0.0.1',
        RUST_LOG: 'info',
        // Battery verifier cada 6h (default code). 600s saturaba el swarm:
        // ~430 ejecuciones/día de PredictionValidation/UnitTest/WiringAudit
        // con valor marginal — los records verified siguen fluyendo a 6h.
        BATTERY_VERIFIER_INTERVAL_SECS: '21600',
        // Semantic RAG rebuild: 4 workers de embeddings saturaban CPU y
        // congelaban actix. 1 worker = lento pero el sidecar responde.
        BYEBUT_EMBED_WORKERS: '1',
        // SwarmTrainer OFF (2026-12-25, sanitización de loops): generaba una
        // sesión cada 300s = 3 llamadas LLM sobre snippets sintéticos
        // (is_prime, calculate_total) — ~860 runs/día de XP/gamificación sin
        // valor de producto y quemando cuota de providers remotos.
        // Para reactivar: subir el intervalo (ej. '7200') o '0'=off.
        // Si se quiere entrenamiento real, rediseñar generate_task_content
        // para consumir gaps reales (PENDIENTES/failed missions), no toys.
        BYEBUT_SWARM_TRAINER_INTERVAL_SECS: '0',
        // Self-audit del swarm cada 1h en desarrollo activo (default code: 6h).
        BYEBUT_SELF_AUDIT_SECS: '3600',
        // Programa swarm 6-missions (2026-11-28): bypass del capability gate
        // para process_control — los agentes escriben código sin aprobación
        // humana por task. destructive (borrados) SIGUE gated siempre.
        // Sacar esta línea para volver al gate humano (mission-bridge).
        BYEBUT_REPAIR_REQUIRE_APPROVAL: 'off',
        // Debate 2026-12-27 (debates/2026-12-27-debate/actions.json, P0):
        // pausar los dúos con convergencia ~0% medida en duo_traces.jsonl
        // hasta blindar contratos/gates Nervio. codegen-verify 7% approve
        // (31 proposer_failed), security-duo 0%, docs-duo 0%,
        // analysis-duo 10%. plan-verify (57%) y patch-verify (pending_
        // approval sano) siguen activos. Para rehabilitar un par, sacarlo
        // de la lista. Admite 'custom' para dúos sin par declarado.
        BYEBUT_DUO_DISABLE: 'codegen-verify,security-duo,docs-duo,analysis-duo',
        // Auto-aprobación destructive (2026-12-16, directiva usuario):
        // 'smart' deja pasar todo lo que no huela a destrucción real
        // (denylist: cleanup/delete/drop/reset/shutdown/kill/purge…).
        // Lo genuinamente destructivo SIGUE yendo a cola humana.
        // Auditoría append-only: .agents/data/repair_auto_approvals.jsonl
        BYEBUT_REPAIR_AUTO_APPROVE: 'smart',
        // Binning 2D + risk gate en enforce (2026-12-16, directiva usuario):
        // el grade por (agente × task_family) ya no es advisory — un die
        // bajo-spec es rechazado y el failover reroutea al siguiente
        // mejor candidato; si ninguno sirve, SILICON REJECTED.
        // failure_risk >= BYEBUT_RISK_HIGH (0.4) también bloquea tasks
        // que exigen grado B+. Datos: would_reject=3, risk_would_reject=0.
        BYEBUT_BINNING_MODE: 'enforce',
        BYEBUT_RISK_GATE: 'enforce',
        // Loop self-heal (doctrina teaching): self-heal-scan cada 6h.
        // Primera corrida ~2min post-boot (warmup del scheduler).
        BYEBUT_MISSION_SCHEDULE: 'self-heal-scan:21600',
        // LLM mesh remoto (2026-11-28): los agentes vuelven a generar,
        // pero TODO pega a :8092 → providers remotos (Groq/Gemini free).
        // llama.cpp sigue muerto: :8092 rechaza spawn local
        // (BYEBUT_LLM_DISABLE_LOCAL=1) — imposible que reviva.
        // Modelos por env (los agentes leen estos overrides).
        // 2026-11-30: gpt-oss-120b (Groq) devuelve respuesta VACÍA (proveedor
        // saturado), deepseek-chat 402 sin saldo, byebut-mistral local
        // deshabilitado. Único verificado respondiendo: gemini-flash-lite.
        // 2026-12-25: Gemini key MUERTA (401 en :8092) y claude-sonnet
        // (Kaggle) sin cuota — reserva de $0.04 por request de 3000
        // tokens → 403 → 502 para todo el swarm. qwen3.8-27b (Groq) es
        // el único verificado respondiendo en vivo. Re-apuntar a
        // claude/gemini cuando se renueven key y cuota.
        BYEBUT_LLM_MODEL: 'qwen/qwen3.8-27b',
        BYEBUT_FAST_MODEL: 'qwen2.5:1.5b-instruct',
        // Model tiering (2026-12-20): planeación/review/surgeon/oracle a
        // claude-sonnet-5@default — verificado respondiendo por el mesh :8092
        // (~400ms). Volumen bajo, stakes alto. La ejecución masiva queda en
        // gemini-flash-lite/qwen (FAST/LLM/CODEGEN) para no quemar cuota.
        BYEBUT_PLANNING_MODEL: 'qwen/qwen3.8-27b',
        BYEBUT_ORACLE_MODEL: 'qwen/qwen3.8-27b',
        // Modo generativo ON: antes default 'fast' (template determinista)
        // porque Ollama local tardaba minutos; con :8092 remoto vuela.
        BYEBUT_PLANNING_MODE: 'llm',
        BYEBUT_CODEGEN_MODEL: 'qwen/qwen3.8-27b',
        BYEBUT_CODEGEN_FALLBACK_MODEL: 'anthropic/claude-sonnet-5@default',
        // Multi-root (producto-sonda): roots extra de escritura para los
        // agentes mutantes. `workspace` en task.parameters selecciona el
        // root por nombre — allowlist de env, nunca paths arbitrarios.
        // Sin esta línea el swarm solo escribe en este monorepo.
        BYEBUT_WORKSPACE_ROOTS:
          'abisalis=C:\\Users\\byebu\\Desktop\\AbisaliS;orbita=C:\\Users\\byebu\\Desktop\\ssgrok-workspace;opiticode=C:/Users/byebu/Downloads/opiticode;kova=C:/Users/byebu/Downloads/kova-club;nomad=C:/Users/byebu/Downloads/nomad-hacker-kit;aurelia=C:/Users/byebu/Downloads/aurelia-xr-casino;superarita=C:/Users/byebu/Downloads/superarita',
        // DiffReviewAgent defaulteaba a qwen2.5-coder:7b (Ollama muerto → 503
        // en cohesion-remediate step 9). Apuntar al mesh :8092.
        BYEBUT_REVIEW_MODEL: 'qwen/qwen3.8-27b',
        BYEBUT_SURGEON_MODEL: 'anthropic/claude-sonnet-5@default',
        // Embeddings locales vía :8092 → Ollama real (nomic-embed-text, 768d).
        // Gemini-embedding free-tier quedaba en quota 1000/día → remote_error.
        BYEBUT_EMBED_MODEL: 'nomic-embed-text:latest',
        // E2ETestAgent → playwright reutiliza la landing viva (:3100) en vez
        // de spawnear un segundo `next dev` en :3100 (webServer.reuseExistingServer).
        PLAYWRIGHT_BASE_URL: 'http://localhost:3100',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
        ...(FACTCHECK_KEY ? { BYEBUT_FACTCHECK_KEY: FACTCHECK_KEY } : {}),
      },
      ...base,
      ...logs('autonomous'),
    },
    {
      name: 'byebut-ws-server',
      cwd: path.join(ROOT, 'rust-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'ws-server.exe'),
      env: {
        ...cleanProxyEnv,
        WS_HOST: '127.0.0.1',
        WS_PORT: '8085',
        RUST_LOG: 'info',
        // /ws auth: GoTrue verifica la firma del JWT y PostgREST valida el
        // binding account_id↔user (la RLS de account_members es recursiva —
        // se usa service role con filtro explícito user_id=eq.<sub>).
        // /broadcast exige x-sidecar-key.
        ...(envFromFile('SUPABASE_URL') ? { SUPABASE_URL: envFromFile('SUPABASE_URL') } : {}),
        ...(envFromFile('SUPABASE_ANON_KEY')
          ? { SUPABASE_ANON_KEY: envFromFile('SUPABASE_ANON_KEY') }
          : {}),
        ...(envFromFile('SUPABASE_SERVICE_ROLE_KEY')
          ? { SUPABASE_SERVICE_ROLE_KEY: envFromFile('SUPABASE_SERVICE_ROLE_KEY') }
          : {}),
        ...(envFromFile('SIDECAR_API_KEY') ? { SIDECAR_API_KEY } : {}),
        ...(envFromFile('INTERNAL_BROADCAST_SECRET')
          ? { INTERNAL_BROADCAST_SECRET: envFromFile('INTERNAL_BROADCAST_SECRET') }
          : {}),
      },
      ...base,
      ...logs('ws-server'),
    },
    {
      name: 'byebut-llm-sidecar',
      // cwd=ROOT a propósito: su DB viva es ./llm_sidecar.db (1.3MB,_usage/api keys).
      // Si se corre desde rust-llm-sidecar crearía una DB vacía nueva.
      cwd: ROOT,
      script: path.join(ROOT, 'target', 'release', 'rust-llm-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        BYEBUT_LLM_SIDECAR_HOST: '127.0.0.1',
        BYEBUT_LLM_SIDECAR_PORT: '8092',
        RUST_LOG: 'info',
        // LLM local propio (2026-12-01): llama-server bundled de Ollama +
        // GGUFs sueltos en ./models (gitignored). byebut-qwen3-4b-Q4_K_M.gguf
        // llega desde Kaggle (scripts/training/kaggle-kernel). Modelos
        // remotos Groq/Gemini siguen intactos — son opt-in por nombre.
        BYEBUT_LLM_DISABLE_LOCAL: '0',
        BYEBUT_LLM_MODELS_DIR: path.join(ROOT, 'models'),
        BYEBUT_LLM_PARALLEL: '4',
        BYEBUT_FUSION_MAIN_MODEL: 'gemini-3.6-flash',
        BYEBUT_FUSION_SIDEKICK_MODEL: 'gemini-flash-lite-latest',
        // Cadena de fallback cross-provider para remote:* (2026-12-25):
        // prioriza providers sanos (Groq/SambaNova) antes de Kaggle/Gemini;
        // si Gemini devuelve 401 el breaker interno lo salta por 15m.
        BYEBUT_LLM_REMOTE_FALLBACKS: '4',
        BYEBUT_LLM_FALLBACK_MODELS:
          'openai/gpt-oss-120b,qwen/qwen3.8-27b,GLM-5.3,anthropic/claude-sonnet-5@default,gemini-3.5-flash,gemini-flash-lite-latest',
      },
      ...base,
      // BYEBUT_LLM_PARALLEL=4 + llama-server local: picos de RAM sin tope.
      max_memory_restart: '1G',
      ...logs('llm'),
    },
    {
      name: 'byebut-sidecar-core',
      cwd: path.join(ROOT, 'rust-sidecar-core'),
      script: path.join(ROOT, 'target', 'release', 'rust-sidecar-core.exe'),
      env: {
        ...cleanProxyEnv,
        HOST: '127.0.0.1',
        RUST_SIDECAR_CORE_PORT: '8091',
        RUST_MEDIA_SIDECAR_URL: 'http://127.0.0.1:8083',
        RUST_LOG: 'info',
      },
      ...base,
      ...logs('sidecar-core'),
    },
    {
      name: 'byebut-game-dev-sidecar',
      cwd: path.join(ROOT, 'rust-game-dev-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-game-dev-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        GAME_DEV_SIDECAR_HOST: '127.0.0.1',
        GAME_DEV_SIDECAR_PORT: '8090',
        RUST_LOG: 'info',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...base,
      ...logs('game-dev'),
    },
    {
      name: 'byebut-dev-gateway',
      cwd: path.join(ROOT, 'rust-dev-core-gateway'),
      script: path.join(ROOT, 'target', 'release', 'rust-dev-core-gateway.exe'),
      env: {
        ...cleanProxyEnv,
        GATEWAY_PORT: '4040',
        RUST_LOG: 'info',
        // Workspace root = repo root: sensor JSONL en .agents/data/gateway/.
        GATEWAY_WORKSPACE_ROOT: ROOT,
        GATEWAY_ENFORCE_MODE: 'audit',
        // Debate 2026-12-27 (actions.json, P0): enforce progresivo — en
        // audit global, estos prefijos escalan a enforce (403 en findings
        // HIGH/CRITICAL: inyección, canary replay). Superficies con
        // credenciales/pagos/admin: /api/v1/auth (+mfa/webauthn/signup),
        // /api/v1/oauth, /api/v1/kyc, /api/v1/payments, /api/v1/admin/*
        // (sub-routers admin bajo v1 — /api/admin solo no los cubre),
        // /api/v1/subagents (execute/approve = acciones semi-autónomas,
        // instructions = vector de prompt injection), /api/v1/ai.
        // Resto del tráfico sigue en audit. Ampliar la lista para escalar.
        GATEWAY_ENFORCE_PATHS:
          '/api/v1/subagents,/api/v1/ai,/api/v1/auth,/api/v1/admin,/api/v1/payments,/api/v1/oauth,/api/v1/kyc,/api/admin',
        // Upstreams reales del stack pm2 (el gateway no carga .env).
        EXPRESS_BACKEND_URL: 'http://127.0.0.1:3102',
        NEXT_FRONTEND_URL: 'http://127.0.0.1:3100',
        RUST_SIDECAR_CORE_URL: 'http://127.0.0.1:8091',
      },
      ...base,
      ...logs('dev-gateway'),
    },
    {
      // Motor analítico in-memory (Arrow2/DataFusion) — telemetría predictiva
      // real en RAM + SQL endpoint. Patrón "HANA open-source" (Fase 1, 2026-12-14).
      name: 'byebut-analytics-engine',
      cwd: path.join(ROOT, 'rust-analytics-engine'),
      script: path.join(ROOT, 'rust-analytics-engine', 'target', 'release', 'serve.exe'),
      env: {
        ...cleanProxyEnv,
        ANALYTICS_PORT: '8093',
        ANALYTICS_JSONL_PATH: path.join(ROOT, '.agents', 'state', 'prediction_execution_records.jsonl'),
        RUST_LOG: 'info',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...base,
      ...logs('analytics'),
    },
    {
      // TECH_LEAD — director técnico autónomo del swarm (observa agentes,
      // diagnostica código Rust, propone/verifica/mejora con cargo check).
      name: 'byebut-tech-lead',
      cwd: path.join(ROOT, 'rust-tech-lead-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-tech-lead-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        BYEBUT_TECHLEAD_HOST: '127.0.0.1',
        BYEBUT_TECHLEAD_PORT: '8094',
        RUST_LOG: 'info',
        BYEBUT_TECHLEAD_MODE: 'auto',
        BYEBUT_TECHLEAD_INTERVAL_SECS: '1800',
        // Routing off: el UCB1 del mesh manda techlead_* a gemini-3.6-flash
        // (34s+ por prompt chico — timeout de 180s en prompts grandes).
        // Con models pineados: diagnose=gemini-flash-lite (~1.5s),
        // code=qwen3.8-27b (~1s). Más rápido y predecible.
        BYEBUT_LLM_ROUTE_VIA_SIDECAR: 'off',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
        // VC para llamar /api/v1/subagents/patch-edits del swarm
        // (BYEBUT_AGENT_VC_MODE=enforce → sin x-agent-vc = 401).
        ...(envFromFile('BYEBUT_AGENT_VC')
          ? { BYEBUT_AGENT_VC: envFromFile('BYEBUT_AGENT_VC') }
          : {}),
      },
      ...base,
      ...logs('tech-lead'),
    },
    {
      // SUPERARITA — gemelo digital robótico 3D (Bevy render + Actix Web API).
      // Puerto 8096 (8095 = stt_server.py whisper). OJO: levanta ventana
      // Bevy en el escritorio — es la vista 3D del gemelo, no un servicio headless.
      name: 'byebut-superarita',
      cwd: path.join(ROOT, 'rust-superarita-sidecar'),
      script: path.join(ROOT, 'target', 'release', 'rust-superarita-sidecar.exe'),
      env: {
        ...cleanProxyEnv,
        HOST: '127.0.0.1',
        SUPERARITA_SIDECAR_PORT: '8096',
        RUST_LOG: 'info',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...base,
      ...logs('superarita'),
    },
    {
      // SCRIBE daemon — escritor único del observer (hooks → curl POST /event).
      // Si está down, los hooks caen a capture.mjs (mismo ingest local).
      name: 'byebut-scribe',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/agent-observer/daemon.mjs',
      interpreter: 'none',
      env: { ...cleanProxyEnv, BYEBUT_SCRIBE_PORT: '8790' },
      ...base,
      ...logs('scribe'),
    },
    {
      // Simulador de sensor agro para demos — escribe lecturas realistas en
      // agro_sensor_readings (org byebut-demo-uy) cada
      // BYEBUT_AGRO_SENSOR_INTERVAL segundos para que /dashboard/agro se vea
      // vivo sin hardware. Para apagarlo: pm2 stop byebut-agro-sensor-sim.
      name: 'byebut-agro-sensor-sim',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: '--import tsx scripts/demo/agro-sensor-sim.ts',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
        ALLOW_REMOTE_SEED: 'true',
        BYEBUT_AGRO_SENSOR_INTERVAL: '300',
      },
      ...base,
      ...logs('agro-sensor-sim'),
    },
    {
      name: 'improvement-auto-apply',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/auto-apply-loop.mjs --scope rust-shared-modules --max 30',
      interpreter: 'none',
      cron_restart: '0 2 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('improvement-auto-apply'),
    },
    {
      // debt-triage — puente DebtTrackerAgent/DIANA → PlanningAgent:
      // escanea UN scope por día (rotación semanal), dedup de hallazgos
      // por fingerprint y encola planes de remediación HIGH/CRITICAL en la
      // cola del improvement-loop (.agents/loop/queue.jsonl, frente
      // simplify). Cierra el loop que antes moría en reportes sin consumidor.
      // Estado: .agents/data/debt-triage-{state,latest}.json + .log.jsonl
      name: 'debt-triage',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/debt-triage.mjs',
      interpreter: 'none',
      cron_restart: '30 3 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('debt-triage'),
    },
    {
      name: 'duo-loop',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/duo-loop.mjs --pair=plan-verify --pattern=session:check --paths=docs,AGENTS.md',
      interpreter: 'none',
      cron_restart: '0 1 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('duo-loop'),
    },
    {
      // Debate→trabajo: dispatch cada 6h drena .agents/data/debate_actions.jsonl
      // (pending) al swarm — es el eslabón que IMPLEMENTA lo que los debates
      // producen (gen-debate --extract-actions). Outcomes se anclan en L1.
      // Estado: .agents/data/debate-cycle.{jsonl,state.json,lock}
      name: 'debate-dispatch',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/debate/debate-cycle.mjs dispatch',
      interpreter: 'none',
      cron_restart: '20 */6 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('debate-dispatch'),
    },
    {
      // Debate semanal automático: fuentes rotativas de docs/ + --live
      // (capacity del swarm) → guion → MP3 + destilado a la battery
      // canónica (--emit-jsonl) + acciones al ledger (--extract-actions).
      // Min interval 20h (BYEBUT_DEBATE_GEN_MIN_INTERVAL_H) evita doble gen.
      // Kill switches: BYEBUT_DEBATE_NO_TTS=1, BYEBUT_DEBATE_SOURCES=csv.
      name: 'debate-gen',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/debate/debate-cycle.mjs gen',
      interpreter: 'none',
      cron_restart: '0 8 * * 6',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('debate-gen'),
    },
    {
      name: 'swarm-digest',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/swarm-digest.mjs',
      interpreter: 'none',
      cron_restart: '15 * * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('swarm-digest'),
    },
    {
      // Bench semanal de capacidades del swarm: 15 agentes read-only vía
      // :9084 → .agents/data/swarm-bench/bench-<fecha>.jsonl. Serie temporal
      // para comparar capacidades entre semanas (npm run swarm:bench a mano).
      name: 'swarm-bench',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/metrics/swarm-bench.mjs --concurrency 3 --timeout 180000',
      interpreter: 'none',
      cron_restart: '0 7 * * 1',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
        ...(envFromFile('BYEBUT_AGENT_VC') ? { BYEBUT_AGENT_VC: envFromFile('BYEBUT_AGENT_VC') } : {}),
      },
      ...logs('swarm-bench'),
    },
    {
      name: 'cohesion-sweep',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/cohesion-sweep.mjs',
      interpreter: 'none',
      cron_restart: '0 4 * * 0',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('cohesion-sweep'),
    },
    {
      name: 'kaggle-token-refresh',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/kaggle-token-refresh.mjs',
      interpreter: 'none',
      // MODEL_PROXY (Kaggle Model Proxy: claude-sonnet/gpt-5 gratis) expira ~1-2h.
      cron_restart: '*/45 * * * *',
      autorestart: false,
      env: { ...cleanProxyEnv },
      ...logs('kaggle-token-refresh'),
    },
    {
      name: 'knowledge-harvest',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/learning/knowledge-harvest.mjs',
      interpreter: 'none',
      cron_restart: '0 5 * * *',
      autorestart: false,
      env: { ...cleanProxyEnv },
      ...logs('knowledge-harvest'),
    },
    {
      name: 'prediction-calibration',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/prediction-calibration-loop.mjs',
      interpreter: 'none',
      cron_restart: '0 6 * * 0',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('prediction-calibration'),
    },
    {
      // Keep-alive datosuruguay.com (Heroku free duerme a los ~30min idle):
      // los oráculos uy_* y GET /api/v1/uy/indicators fetchean con timeout
      // 10s y pierden la carrera de wake-up → ping cada 20min.
      name: 'datosuruguay-warmer',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/ops/datosuruguay-warmer.mjs',
      interpreter: 'none',
      cron_restart: '*/20 * * * *',
      autorestart: false,
      env: { ...cleanProxyEnv },
      ...logs('datosuruguay-warmer'),
    },
    {
      name: 'capability-loop',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/strategy/capability-loop.mjs --top 10',
      interpreter: 'none',
      cron_restart: '0 3 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('capability-loop'),
    },
    {
      // Improvement Loop — Mission Control del swarm: rota frentes
      // monitor/simplify/e2e_gap/innovate ejecutando missions :8084.
      // Mutating items van a pending_human (nunca auto-escriben código).
      // Kill switch: .agents/data/improvement-loop/STOP o LOOP_STOP=1.
      // Estado: .agents/data/improvement-loop/{log-*,report.md}
      name: 'byebut-improvement-loop',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/improvement-loop/driver.mjs',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
        LOOP_TICK_MS: '120000',
        LOOP_ITEM_TIMEOUT_MS: '900000',
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...base,
      ...logs('improvement-loop'),
    },
    {
      name: 'canonical-sync',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/canonical-sync/pull.mjs',
      interpreter: 'none',
      cron_restart: '*/15 * * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ...(SIDECAR_API_KEY ? { SIDECAR_API_KEY } : {}),
      },
      ...logs('canonical-sync'),
    },
    {
      // Rotación de datasets canónicos append-only: archivos >64MB dejan
      // cola de ~32MB en canonical/ y archivan el head en
      // .agents/training/archive/<fecha>/ (frío, fuera del índice RAG).
      // Sin esto los jsonl de self_generated crecían a ~290MB y rompían
      // el delta pull de canonical-sync (timeout 30s). Cada miss de los
      // reportes battery re-escanea el corpus — diario mantiene los
      // scans baratos (2026-12-27: pasaron de ~290MB a ~35MB por corrida).
      name: 'canonical-rotate',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/canonical-sync/rotate-jsonl.mjs',
      interpreter: 'none',
      cron_restart: '0 5 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
        ROTATE_MAX_BYTES: '67108864',
      },
      ...logs('canonical-rotate'),
    },
    {
      // ETL swarm → Postgres local (schema analytics): carga incremental de
      // .agents/data/*.jsonl + .nervio/events.jsonl con offsets por archivo
      // y rollups diarios (grano America/Montevideo). Manual: npm run etl:swarm
      name: 'byebut-etl-swarm',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/etl/swarm-daily.mjs',
      interpreter: 'none',
      cron_restart: '45 6 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
      },
      ...logs('etl-swarm'),
    },
    {
      // Cron de señales externas (109 fuentes en .harness/external-sources.json)
      name: 'byebut-env-signals',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/research/run-env-signals.mjs',
      interpreter: 'none',
      cron_restart: '0 */6 * * *',
      autorestart: false,
      env: {
        ...cleanProxyEnv,
      },
      ...logs('env-signals'),
    },
    {
      // ByeBut Deploy — control plane del deploy self-hosted (:4041, loopback).
      // Orquesta git→build→health→rollback; poller de origin/main cada
      // BYEBUT_DEPLOY_POLL_SECS + webhook GitHub HMAC. Ver docs/BYEBUT_DEPLOY.md
      name: 'byebut-deploy',
      cwd: ROOT,
      script: 'C:\\Program Files\\nodejs\\node.exe',
      args: 'scripts/deploy/deploy-server.mjs',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
        BYEBUT_DEPLOY_PORT: envFromFile('BYEBUT_DEPLOY_PORT') || '4041',
        ...(envFromFile('BYEBUT_DEPLOY_TOKEN') ? { BYEBUT_DEPLOY_TOKEN: envFromFile('BYEBUT_DEPLOY_TOKEN') } : {}),
        ...(envFromFile('BYEBUT_DEPLOY_POLL_SECS') ? { BYEBUT_DEPLOY_POLL_SECS: envFromFile('BYEBUT_DEPLOY_POLL_SECS') } : {}),
        ...(envFromFile('BYEBUT_GITHUB_WEBHOOK_SECRET')
          ? { BYEBUT_GITHUB_WEBHOOK_SECRET: envFromFile('BYEBUT_GITHUB_WEBHOOK_SECRET') }
          : {}),
      },
      ...base,
      ...logs('deploy'),
    },
    {
      // Cloudflare Tunnel — api.byebut.com y ws.byebut.com → :4042 (edge
      // público de la Aduana) → Express :3102 (REST) / WS tunnel → :8085.
      // Requiere túnel nombrado 'byebut-prod' creado (cloudflared tunnel create).
      // Sin credenciales queda en restart-loop inofensivo hasta configurarlo.
      name: 'byebut-cloudflared',
      cwd: ROOT,
      script: 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
      args: 'tunnel run byebut-prod',
      interpreter: 'none',
      env: {
        ...cleanProxyEnv,
      },
      ...base,
      ...logs('cloudflared'),
    },
  ],
};
