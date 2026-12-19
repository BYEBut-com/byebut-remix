import Link from 'next/link';
import {
  Gauge,
  Timer,
  ListChecks,
  Globe,
  KeyRound,
  FileJson,
  Zap,
  ShieldCheck,
  BadgeCheck,
  Activity,
  ArrowRight,
  Server,
  Check,
} from 'lucide-react';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

// ============================================================
// ByeBut Bench API — documentación pública B2B
// Base canónica: https://api.byebut.com/api/v1/bench
// Contrato verificado contra server/routes/bench.ts +
// server/services/benchRunner.ts (2026-12-19).
// ============================================================
const API_BASE = 'https://api.byebut.com/api/v1/bench';
const ACCENT = 'text-violet-300';
const ACCENT_BADGE = 'text-violet-300 bg-violet-500/10 border-violet-500/20';

const heroGradient = GRADIENTS['tech-startups']?.hero ?? GRADIENTS.enterprise.hero;

const FEATURES = [
  {
    icon: Timer,
    title: 'Latencia y disponibilidad medidas, no declaradas',
    text: 'POST /run ejecuta una suite fija de prompts contra TU endpoint OpenAI-compatible y devuelve p50/p95 de latencia, success_rate y tokens/s — todo medido en vivo, nada auto-reportado.',
  },
  {
    icon: ListChecks,
    title: 'Calidad con ground-truth determinista',
    text: 'La suite "quality" (gt_v1/gt_v2) verifica respuestas con checks de código — exact match, JSON válido, regex, máx palabras. Sin LLM-as-judge: si el check falla, falló. gt_v2 es el corpus rotado anti-Goodhart (suite_version en el body). Metodología publicada en GET /suites.',
  },
  {
    icon: Globe,
    title: 'Probes HTTP para plataformas y procesos',
    text: 'La suite "probe" (http_probe_v1) hace 5 GETs secuenciales contra cualquier URL pública y mide disponibilidad real (status esperado), latencia p95 y estabilidad — el "uptime monitor" con score.',
  },
  {
    icon: Gauge,
    title: 'Score 0-100 con rubric publicado',
    text: 'Cada run devuelve score + score_breakdown con los pesos exactos de cada componente (availability/speed/tokens o availability/quality/speed según la suite). Comparables entre runs de la misma versión.',
  },
  {
    icon: BadgeCheck,
    title: 'Informe certificado verificable',
    text: 'POST /certified corre el mismo bench pero compromete los parámetros a un beacon de entropía público ANTES de ejecutar y publica un hash del reporte al terminar. POST /certified/:id/reveal lo verifica — prueba de que el resultado no se alteró después. Cualquiera puede comprobarlo en /bench/verify/RUN_ID (página pública, recomputa los hashes en el browser).',
  },
  {
    icon: Activity,
    title: 'Uptime programado de tus endpoints',
    text: 'POST /monitors registra un http_endpoint y lo re-probea cada 15 minutos o más. GET /monitors/:id/uptime devuelve success_rate, score mediano e historial — uptime monitoring con la misma API de benchmark.',
  },
  {
    icon: ShieldCheck,
    title: 'Guard anti-SSRF y honestidad',
    text: 'Los targets deben ser URLs públicas https — el runner resuelve DNS y rechaza IPs privadas. La api_key del target viaja solo en el request saliente: nunca se persiste ni se loguea.',
  },
  {
    icon: KeyRound,
    title: 'Misma API key bb_* de siempre',
    text: 'X-Bench-Key (también X-API-Key o Authorization: Bearer), quota mensual atómica por clave y rate limit de 6 runs/hora. La clave se emite self-serve desde /bench.',
  },
];

const QUICKSTART_STEPS = [
  {
    icon: KeyRound,
    title: '1. Conseguí tu API key',
    text: 'Emitila self-serve en /bench (o /tasacion — es la misma credencial bb_* de la organización). La clave cruda se muestra una sola vez.',
  },
  {
    icon: FileJson,
    title: '2. Mirá las suites publicadas',
    text: 'GET /api/v1/bench/suites devuelve los prompts y checks completos de cada versión — la metodología es transparente y reproducible.',
  },
  {
    icon: Zap,
    title: '3. Lanzá tu primer run',
    text: 'POST /run con tu endpoint OpenAI-compatible. Responde 202 + run_id; polleá GET /runs/:id hasta status "completed" y listo — tenés scorecard verificable.',
  },
];

const CURL_RUN = `curl -X POST "${API_BASE}/run" \\
  -H "X-Bench-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target": {
      "type": "openai_compatible",
      "base_url": "https://tu-endpoint.com/v1",
      "model": "tu-modelo",
      "api_key": "sk-..."
    },
    "suite": "standard"
  }'`;

const CURL_POLL = `curl "${API_BASE}/runs/RUN_ID" \\
  -H "X-Bench-Key: bb_tu_api_key"`;

const CURL_PROBE = `curl -X POST "${API_BASE}/run" \\
  -H "X-Bench-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target": {
      "type": "http_endpoint",
      "base_url": "https://tu-sitio.com",
      "path": "/health",
      "expected_status": 200
    },
    "suite": "probe"
  }'`;

const CURL_CERTIFIED = `curl -X POST "${API_BASE}/certified" \\
  -H "X-Bench-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target": {
      "type": "http_endpoint",
      "base_url": "https://tu-sitio.com",
      "expected_status": 200
    },
    "suite": "probe"
  }'
# → 202 + certificate{commitment_id, committed_at, reveal}
# Al completar: GET /runs/:id incluye certificate.report_hash
# Verificación: POST /certified/RUN_ID/reveal → verified: true`;

const CURL_MONITOR = `curl -X POST "${API_BASE}/monitors" \\
  -H "X-Bench-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target": { "type": "http_endpoint", "base_url": "https://tu-sitio.com" },
    "interval_minutes": 60
  }'
# → 201 + monitor{monitor_id, next_due_at, uptime}
# Historial: GET /monitors/MONITOR_ID/uptime → success_rate + checks`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "run": {
    "run_id": "6359b3ad-...",
    "status": "completed",
    "suite": "standard",
    "suite_version": "latency_v1",
    "score": 78,
    "score_breakdown": {
      "availability": { "weight": 30, "score": 30, "detail": "success_rate 100.0% (8/8)" },
      "speed": { "weight": 40, "score": 32, "detail": "p95 1200ms ≤ 1500ms" },
      "tokens_efficiency": { "weight": 30, "score": 16, "detail": "tokens/s mediana 22.0 ≥ 15" }
    },
    "aggregates": {
      "items_total": 8, "items_ok": 8, "success_rate": 1.0,
      "latency_ms": { "p50": 640, "p95": 1200, "max": 1310 }
    }
  }
}`;

const RUBRIC_TABLE = [
  {
    suite: 'smoke / standard',
    version: 'latency_v1',
    mide: 'Latencia, disponibilidad y throughput de endpoints IA',
    rubric: 'availability 30 + speed 40 + tokens_efficiency 30',
  },
  {
    suite: 'quality',
    version: 'gt_v1',
    mide: 'Instruction-following verificable (checks de código, no LLM-judge)',
    rubric: 'availability 20 + quality 60 + speed 20',
  },
  {
    suite: 'probe',
    version: 'http_probe_v1',
    mide: 'Disponibilidad y latencia HTTP de plataformas/procesos',
    rubric: 'availability 60 + speed 40',
  },
];

const ERRORS = [
  {
    code: '400 VALIDATION_ERROR',
    desc: 'Body inválido o target/suite incompatibles (probe requiere http_endpoint).',
  },
  {
    code: '400 invalid_target / ssrf_blocked',
    desc: 'URL no https, con credenciales, o que resuelve a IP privada/no pública.',
  },
  { code: '401 UNAUTHORIZED / INVALID_API_KEY', desc: 'Falta la API key o es inválida/expirada.' },
  {
    code: '429 QUOTA_EXCEEDED',
    desc: 'Quota mensual de la API key agotada — Retry-After indica cuándo se resetea.',
  },
  { code: '429 TOO_MANY_REQUESTS', desc: 'Más de 6 runs/hora con la misma API key.' },
  {
    code: '503 BEACON_UNAVAILABLE',
    desc: 'POST /certified: el beacon de entropía no respondió — no se emite run sin certificado. Reintentar en minutos.',
  },
  { code: '429 TOO_MANY_MONITORS', desc: 'Máximo 20 monitores de uptime por organización.' },
];

export default function BenchApiDocs() {
  return (
    <section
      className={`bg-gradient-to-b ${heroGradient} ${SPACING.section} border-t border-white/10`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Hero */}
        <div className="text-center mb-16">
          <Badge className={`${ACCENT_BADGE} mb-4 border text-xs`}>
            <Server className="w-3 h-3 mr-1" /> API pública · Benchmarking verificable
          </Badge>
          <h2 className="text-4xl md:text-5xl font-black text-white mb-4">
            ByeBut <span className={ACCENT}>Bench</span> API
          </h2>
          <p className="text-lg text-white/70 max-w-3xl mx-auto">
            La herramienta con la que medís <strong className="text-white">tu</strong> endpoint de
            IA, la calidad de sus respuestas o la disponibilidad de tu plataforma — contra una suite
            fija y versionada, con un score 0-100 y la metodología publicada. Como un benchmark de
            hardware, pero para sistemas de IA y procesos.
          </p>
          <div className="flex flex-wrap justify-center gap-3 mt-8">
            <Link href="/bench">
              <Button
                size="lg"
                className="bg-violet-500 hover:bg-violet-600 text-white font-bold px-8"
              >
                Probar Bench <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href={`${API_BASE}/`} target="_blank" rel="noopener noreferrer">
              <Button
                size="lg"
                variant="outline"
                className="border-white/25 text-white hover:bg-white/10 px-8"
              >
                Ver catálogo JSON
              </Button>
            </Link>
          </div>
        </div>

        {/* Features */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {FEATURES.map((f) => (
            <Card
              key={f.title}
              className="bg-white/5 border-white/10 hover:border-white/20 transition-colors"
            >
              <CardHeader>
                <f.icon className={`w-6 h-6 ${ACCENT} mb-2`} />
                <CardTitle className="text-white text-base">{f.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-white/60 text-sm leading-relaxed">
                  {f.text}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Quickstart */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mb-16">
          <div>
            <h3 className="text-2xl font-bold text-white mb-6">Quickstart</h3>
            <div className="space-y-5">
              {QUICKSTART_STEPS.map((s) => (
                <div key={s.title} className="flex gap-4">
                  <div className="w-10 h-10 rounded-lg bg-violet-500/15 border border-violet-500/25 flex items-center justify-center shrink-0">
                    <s.icon className={`w-5 h-5 ${ACCENT}`} />
                  </div>
                  <div>
                    <p className="text-white font-semibold text-sm">{s.title}</p>
                    <p className="text-white/60 text-sm mt-1">{s.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
                Lanzar un run (endpoint IA)
              </p>
              <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
                {CURL_RUN}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
                Pollear el resultado
              </p>
              <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
                {CURL_POLL}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
                Probe HTTP (plataforma/proceso)
              </p>
              <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
                {CURL_PROBE}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
                Run certificado (commit-reveal)
              </p>
              <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
                {CURL_CERTIFIED}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
                Monitor de uptime programado
              </p>
              <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
                {CURL_MONITOR}
              </pre>
            </div>
          </div>
        </div>

        {/* Rubric */}
        <div className="mb-16">
          <h3 className="text-2xl font-bold text-white mb-2">Suites y rubric publicado</h3>
          <p className="text-white/60 text-sm mb-6">
            Cada versión de suite es inmutable: un score solo es comparable contra runs de la misma
            versión. Los prompts y checks completos son públicos en{' '}
            <code className="text-violet-300">GET /api/v1/bench/suites</code>.
          </p>
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/5 text-left">
                  <th className="px-4 py-3 text-white/70 font-semibold">Suite</th>
                  <th className="px-4 py-3 text-white/70 font-semibold">Versión</th>
                  <th className="px-4 py-3 text-white/70 font-semibold">Qué mide</th>
                  <th className="px-4 py-3 text-white/70 font-semibold">Score (0-100)</th>
                </tr>
              </thead>
              <tbody>
                {RUBRIC_TABLE.map((r) => (
                  <tr key={r.version} className="border-t border-white/10">
                    <td className="px-4 py-3 text-white font-mono text-xs">{r.suite}</td>
                    <td className="px-4 py-3 text-violet-300 font-mono text-xs">{r.version}</td>
                    <td className="px-4 py-3 text-white/70">{r.mide}</td>
                    <td className="px-4 py-3 text-white/70 font-mono text-xs">{r.rubric}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Response example */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mb-16">
          <div>
            <h3 className="text-2xl font-bold text-white mb-4">Qué devuelve un run</h3>
            <ul className="space-y-3 text-white/70 text-sm">
              <li className="flex gap-2">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  <code className="text-white">score</code> +{' '}
                  <code className="text-white">score_breakdown</code> con pesos y detalle por
                  componente.
                </span>
              </li>
              <li className="flex gap-2">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  <code className="text-white">aggregates.latency_ms</code>: min, p50, p95, max,
                  mean por run.
                </span>
              </li>
              <li className="flex gap-2">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                <span>
                  <code className="text-white">items[]</code>: resultado por prompt/probe con
                  http_status, latencia y errores.
                </span>
              </li>
              <li className="flex gap-2">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                <span>Runs async: POST /run devuelve 202 + run_id; se pollea GET /runs/:id.</span>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-white/50 uppercase tracking-wide mb-2">
              Respuesta de GET /runs/:id (completed)
            </p>
            <pre className="rounded-lg bg-black/50 border border-white/10 p-4 text-xs text-emerald-300 overflow-x-auto">
              {RESPONSE_EXAMPLE}
            </pre>
          </div>
        </div>

        {/* Errores */}
        <div className="mb-8">
          <h3 className="text-2xl font-bold text-white mb-6">Errores</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ERRORS.map((e) => (
              <Card key={e.code} className="bg-white/5 border-white/10">
                <CardContent className="pt-5">
                  <p className="text-violet-300 font-mono text-xs font-semibold mb-1">{e.code}</p>
                  <p className="text-white/60 text-sm">{e.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Honestidad */}
        <Card className="bg-white/5 border-white/10 mb-8">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className={`w-6 h-6 ${ACCENT} shrink-0 mt-0.5`} />
              <div>
                <p className="text-white font-semibold mb-2">Lo que Bench no es (todavía)</p>
                <ul className="text-white/60 text-sm space-y-1 list-disc list-inside">
                  <li>
                    La suite "quality" mide checks deterministas de instrucción — no es un juez de
                    calidad abierta (eso requiere metodología anti-Goodhart, roadmap F5+).
                  </li>
                  <li>
                    El benchmark de código/repos (build, tests, typecheck en sandbox) está en
                    roadmap — requiere aislamiento real antes de exponerse.
                  </li>
                  <li>
                    Los scores son comparables dentro de la misma versión de suite — no entre
                    versiones.
                  </li>
                  <li>
                    El certificado (/certified) prueba que los parámetros estaban fijados antes del
                    run y que el reporte no se alteró — el documento PDF y la página pública de
                    verificación están en roadmap (F4+).
                  </li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* CTA final */}
        <div className="text-center">
          <Link href="/bench">
            <Button
              size="lg"
              className="bg-violet-500 hover:bg-violet-600 text-white font-bold px-10"
            >
              <Zap className="w-4 h-4 mr-2" /> Emití tu key y corré tu primer bench
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
