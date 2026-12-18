import Link from 'next/link';
import {
  Gauge,
  LineChart,
  KeyRound,
  FileJson,
  Zap,
  AlertTriangle,
  ArrowRight,
  Coins,
  ShieldCheck,
  Calculator,
} from 'lucide-react';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

// ============================================================
// Motor de Tasación API — documentación pública B2B
// Base canónica: https://api.byebut.com/api/v1/tasacion
// Contrato verificado contra server/routes/tasacion.ts (2026-12-18).
// ============================================================
const API_BASE = 'https://api.byebut.com/api/v1/tasacion';
const ACCENT = 'text-sky-300';
const ACCENT_BG = 'bg-sky-500/15 border-sky-500/25';
const ACCENT_BADGE = 'text-sky-300 bg-sky-500/10 border-sky-500/20';

const heroGradient = GRADIENTS['tech-startups']?.hero ?? GRADIENTS.enterprise.hero;

const FEATURES = [
  {
    icon: Gauge,
    title: 'Accuracy medido, no declarado',
    text: 'GET /accuracy devuelve la precisión real del motor por dominio, calculada sobre predicciones ejecutadas vs resultados observados. Si un dominio no tiene datos, el número lo dice — status:"no_data" es señal honesta, no error.',
  },
  {
    icon: LineChart,
    title: 'Evaluación por dominio',
    text: 'POST /predict evalúa decenas de dominios (finanzas, energía, salud, ESG, ingeniería…) con un ensemble multi-método que aprende pesos por dimensión: impacto, costo, tiempo y métricas propias del dominio.',
  },
  {
    icon: Calculator,
    title: 'Física real donde aplica',
    text: 'En energía solar el motor calcula LCOE, capacity factor, payback y generación anual con parámetros de ingeniería — no promedios estadísticos disfrazados.',
  },
  {
    icon: ShieldCheck,
    title: 'Honestidad como contrato',
    text: 'Si el motor está en cold start responde engine_unavailable — nunca un mock silencioso. Si ningún método puede predecir un dominio, devuelve status:"no_backends".',
  },
  {
    icon: KeyRound,
    title: 'API keys bb_* con quota mensual',
    text: 'Misma credencial que Carbon API y MediaForge: X-Tasacion-Key (también acepta X-API-Key o Authorization: Bearer), quota mensual atómica por clave y metering por request.',
  },
  {
    icon: Zap,
    title: 'Rate limit doble',
    text: 'Límite por organización más un límite fino de 60 req/min por API key en los endpoints de cómputo (/forecast y /predict), porque cada evaluación consume el motor real de predicción.',
  },
];

const QUICKSTART_STEPS = [
  {
    icon: KeyRound,
    title: '1. Conseguí tu API key',
    text: 'Las claves bb_* se emiten por organización desde el panel de /tasacion o con POST /api/v1/carbon/org/:id/api-keys (owner/admin). La clave cruda se muestra una sola vez.',
  },
  {
    icon: FileJson,
    title: '2. Mirá el catálogo (sin auth)',
    text: 'GET /api/v1/tasacion/ devuelve el catálogo JSON de endpoints, límites y restricciones de honestidad — útil para verificar conectividad sin credenciales.',
  },
  {
    icon: Zap,
    title: '3. Hacé tu primera evaluación',
    text: 'POST /predict con tu dominio y features numéricas. La respuesta trae la fusión del ensemble por dimensión con confianza calibrada y tu consumo de quota.',
  },
];

const CURL_PREDICT = `curl -X POST "${API_BASE}/predict" \\
  -H "X-Tasacion-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "domain": "EnergySystems",
    "features": {
      "capex_usd_per_kw": 1200,
      "capacity_factor": 0.25,
      "project_years": 25,
      "energy_price_usd_mwh": 80,
      "capacity_mw": 10
    }
  }'`;

const CURL_FORECAST = `curl -X POST "${API_BASE}/forecast" \\
  -H "X-Tasacion-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "context": {
      "segment": "saas_b2b",
      "total_users": 5000,
      "active_users_30d": 1200,
      "churn_rate_pct": 4.2,
      "ltv_usd": 2400,
      "cac_usd": 380,
      "current_mrr_usd": 42000,
      "growth_target_pct": 15
    }
  }'`;

const CURL_USAGE = `curl "${API_BASE}/usage" \\
  -H "X-Tasacion-Key: bb_tu_api_key"`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "prediction": {
    "domain": "EnergySystems",
    "status": "ok",
    "fused": {
      "impact": { "value": 0.78, "confidence": 0.81 },
      "cost": { "value": 0.62, "confidence": 0.74 },
      "time_hours": { "value": 0.55, "confidence": 0.7 },
      "lcoe_usd_mwh": { "value": 64.2, "confidence": 0.83 }
    },
    "member_votes": 6
  },
  "usage": {
    "requests_this_month": 128,
    "monthly_request_limit": 10000,
    "usage_resets_at": "2026-12-01T00:00:00.000Z"
  }
}`;

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/',
    auth: 'Público',
    desc: 'Catálogo JSON de la API (sin credenciales): endpoints, límites y restricciones de honestidad.',
  },
  {
    method: 'GET',
    path: '/demo/options',
    auth: 'Público',
    desc: 'Opciones disponibles para el demo público de evaluación de contexto de negocio.',
  },
  {
    method: 'POST',
    path: '/demo/forecast',
    auth: 'Público (15/h por IP)',
    desc: 'Demo de evaluación de contexto de negocio sin API key. Body acotado; rate limit por hora.',
  },
  {
    method: 'POST',
    path: '/forecast',
    auth: 'API key',
    desc: 'Evaluación de contexto de negocio. Body: {scope?, context?} con BusinessContext completo. Devuelve un lote de estimaciones con confianza calibrada.',
  },
  {
    method: 'GET',
    path: '/domains',
    auth: 'API key',
    desc: 'Métricas de cobertura del servicio por dominio.',
  },
  {
    method: 'POST',
    path: '/predict',
    auth: 'API key',
    desc: 'Evaluación one-shot por dominio. Body: {domain, features{}, timestamp?}. Devuelve {members, fused} con valores por dimensión y confianza.',
  },
  {
    method: 'GET',
    path: '/accuracy',
    auth: 'API key',
    desc: 'Accuracy medido por dominio del learning engine. Versión pública resumida en /accuracy (landing).',
  },
  {
    method: 'GET',
    path: '/usage',
    auth: 'API key',
    desc: 'Quota y uso mensual de la clave: requests_this_month, monthly_request_limit, resets_at.',
  },
];

const ERRORS = [
  {
    status: '400',
    code: 'VALIDATION_ERROR',
    desc: 'Body inválido: domain debe ser un DomainType válido, features debe ser un mapa de números, context requiere los campos del BusinessContext.',
  },
  {
    status: '401',
    code: 'UNAUTHORIZED',
    desc: 'Falta la API key (X-Tasacion-Key, X-API-Key o Authorization: Bearer).',
  },
  {
    status: '401',
    code: 'INVALID_API_KEY',
    desc: 'La clave es inválida, expiró o fue revocada.',
  },
  {
    status: '429',
    code: 'QUOTA_EXCEEDED',
    desc: 'Cuota mensual de la API key agotada. Revisá usage_resets_at y el header Retry-After.',
  },
  {
    status: '429',
    code: 'TOO_MANY_REQUESTS',
    desc: 'Rate limit: por organización o 60 req/min por API key en /forecast y /predict; 15/hora por IP en /demo/forecast.',
  },
  {
    status: '503',
    code: 'engine_unavailable',
    desc: 'El motor de evaluación no responde (cold start o caída). Reintentá con backoff — nunca devuelve un mock.',
  },
];

function MethodBadge({ method }: { method: string }) {
  const isGet = method === 'GET';
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
        isGet
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
      }`}
    >
      {method}
    </span>
  );
}

export default function TasacionApiDocs() {
  return (
    <>
      {/* ================= HERO TASACIÓN ================= */}
      <section className={`bg-zinc-900 ${heroGradient} ${SPACING.heroCompact}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <Badge className="mb-6 bg-white/10 text-white border-white/20 hover:bg-white/10">
            <Gauge className="w-3.5 h-3.5 mr-1.5" />
            API pública B2B — Motor de Tasación
          </Badge>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">
            Tasación: evaluaciones de dominio{' '}
            <span className="text-sky-300">con accuracy medido</span>
          </h2>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            Estimaciones one-shot y evaluación de contexto de negocio sobre un ensemble
            multi-método, expuestas como API REST con la misma API key bb_* de Carbon API y
            MediaForge. La precisión se publica —{' '}
            <Link href="/accuracy" className="text-sky-300 underline underline-offset-4">
              ver accuracy en vivo
            </Link>
            .
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-white/70">
            <span className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-300" /> Misma API key bb_* que el resto de APIs
            </span>
            <span className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-sky-300" /> JSON REST, sin SDK obligatorio
            </span>
            <span className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-sky-300" /> Quota mensual por clave
            </span>
          </div>
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span
              className={`inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest ${ACCENT_BADGE} mb-4`}
            >
              Qué es el Motor de Tasación
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Predicción verificable, no caja negra
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Cada respuesta expone los métodos que votaron, sus pesos aprendidos y la confianza
              calibrada. Si no hay datos suficientes, lo dice.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div
                    className={`w-12 h-12 rounded-lg ${ACCENT_BG} flex items-center justify-center mb-2`}
                  >
                    <f.icon className={`w-6 h-6 ${ACCENT}`} />
                  </div>
                  <CardTitle className="text-white text-lg">{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-zinc-400 text-sm leading-relaxed">
                    {f.text}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ================= QUICKSTART ================= */}
      <section id="tasacion-quickstart" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span
              className={`inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest ${ACCENT_BADGE} mb-4`}
            >
              Quickstart
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Tu primera evaluación en una llamada
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Base URL: <code className={`font-mono text-base ${ACCENT}`}>{API_BASE}</code>. Auth:{' '}
              <code className="text-zinc-400 font-mono text-base">X-Tasacion-Key</code> (también{' '}
              <code className="text-zinc-400 font-mono text-base">X-API-Key</code> o{' '}
              <code className="text-zinc-400 font-mono text-base">Authorization: Bearer</code>).
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 mb-10">
            {QUICKSTART_STEPS.map((s) => (
              <Card key={s.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div
                    className={`w-12 h-12 rounded-lg ${ACCENT_BG} flex items-center justify-center mb-2`}
                  >
                    <s.icon className={`w-6 h-6 ${ACCENT}`} />
                  </div>
                  <CardTitle className="text-white text-lg">{s.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-zinc-400 text-sm leading-relaxed">
                    {s.text}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6 mb-6">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Predict one-shot (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-sky-200 overflow-x-auto">
                {CURL_PREDICT}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Forecast de contexto de negocio (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-sky-200 overflow-x-auto">
                {CURL_FORECAST}
              </pre>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Response (ejemplo)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-cyan-200 overflow-x-auto max-h-[420px] overflow-y-auto">
                {RESPONSE_EXAMPLE}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Consultar tu quota (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-sky-200 overflow-x-auto">
                {CURL_USAGE}
              </pre>
              <div className="mt-6 rounded-lg border border-amber-500/25 bg-amber-500/10 p-4 flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <p className="text-sm text-amber-100/90 leading-relaxed">
                  <strong>/forecast no es forecast de series temporales:</strong> evalúa contexto de
                  negocio (BusinessContext completo) y devuelve un lote de estimaciones. El motor no
                  expone proyección de series hoy — si tu caso es series, es roadmap, no lo vendas
                  como existente.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= REFERENCIA ================= */}
      <section id="tasacion-referencia" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span
              className={`inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest ${ACCENT_BADGE} mb-4`}
            >
              Referencia de endpoints
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Superficie completa de Tasación v1
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Paths relativos a <code className="font-mono text-sky-300">{API_BASE}</code>. El
              catálogo en vivo está en <code className="font-mono text-sky-300">GET /</code> sin
              autenticación. Endpoints <code className="font-mono text-zinc-400">/session/*</code>{' '}
              existen para el dashboard con JWT de usuario — no son parte de la API key pública.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/5 text-left">
                  <th className="px-4 py-3 font-semibold text-zinc-300">Método</th>
                  <th className="px-4 py-3 font-semibold text-zinc-300">Path</th>
                  <th className="px-4 py-3 font-semibold text-zinc-300">Auth</th>
                  <th className="px-4 py-3 font-semibold text-zinc-300">Descripción</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map((e) => (
                  <tr
                    key={e.method + e.path}
                    className="border-t border-white/5 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <MethodBadge method={e.method} />
                    </td>
                    <td className="px-4 py-3 font-mono text-sky-200 whitespace-nowrap">{e.path}</td>
                    <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">{e.auth}</td>
                    <td className="px-4 py-3 text-zinc-300">{e.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 grid lg:grid-cols-2 gap-6">
            <Card className="bg-white/5 border-white/10">
              <CardHeader>
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <Coins className="w-5 h-5 text-sky-300" />
                  Plan y cuota
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  La cuota efectiva la define{' '}
                  <code className="font-mono text-cyan-300">monthly_request_limit</code> de cada API
                  key (la configura el admin de la organización al emitirla). El plan de referencia
                  de la plataforma es <strong className="text-white">apiAccess</strong>: USD 200/mes
                  con 10.000 calls incluidos y USD 0,01 por call de overage — precios reales del
                  catálogo de ByeBut. Consultá{' '}
                  <code className="font-mono text-cyan-300">GET /usage</code> para tu consumo real.
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white/5 border-white/10">
              <CardHeader>
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-300" />
                  Limitaciones honestas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-zinc-400 leading-relaxed list-disc pl-5">
                  <li>
                    Sin forecast de series temporales: <code className="font-mono">/forecast</code>{' '}
                    evalúa contexto de negocio, no proyecta series en el tiempo.
                  </li>
                  <li>
                    Cold start: la primera request tras un período de inactividad puede tardar
                    (wake-on-demand); las siguientes responden en ~0.3s en caliente.
                  </li>
                  <li>
                    <code className="font-mono text-cyan-300">status:"no_data"</code> significa que
                    el dominio aún no tiene outcomes suficientes — es calibración honesta, no un
                    error a reintentar.
                  </li>
                  <li>
                    Las estimaciones no constituyen asesoramiento financiero, legal, médico ni de
                    inversión — ver{' '}
                    <Link href="/legal/risk-disclosure" className="text-sky-300 hover:underline">
                      descargo de riesgos
                    </Link>
                    .
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ================= ERRORES ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">Tabla de errores</h2>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/10 max-w-5xl mx-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/5 text-left">
                  <th className="px-4 py-3 font-semibold text-zinc-300">Status</th>
                  <th className="px-4 py-3 font-semibold text-zinc-300">Código</th>
                  <th className="px-4 py-3 font-semibold text-zinc-300">Descripción</th>
                </tr>
              </thead>
              <tbody>
                {ERRORS.map((e) => (
                  <tr key={e.status + e.code} className="border-t border-white/5">
                    <td className="px-4 py-3 font-mono text-zinc-200">{e.status}</td>
                    <td className="px-4 py-3 font-mono text-sky-200">{e.code}</td>
                    <td className="px-4 py-3 text-zinc-400">{e.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-10 text-center">
            <Link href="/tasacion">
              <span className="inline-flex items-center gap-2 text-sky-300 hover:text-sky-200 font-medium">
                Más detalle del producto en /tasacion <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
