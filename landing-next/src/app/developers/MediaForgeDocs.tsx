import Link from 'next/link';
import {
  Image as ImageIcon,
  Video,
  Zap,
  FileJson,
  KeyRound,
  Gauge,
  AlertTriangle,
  ArrowRight,
  Coins,
  Boxes,
  Leaf,
} from 'lucide-react';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

// ============================================================
// MediaForge API — documentación pública B2B
// Base canónica: https://api.byebut.com/api/v1/mediaforge
// ============================================================
const API_BASE = 'https://api.byebut.com/api/v1/mediaforge';

const heroGradient = GRADIENTS['video-studio']?.hero ?? GRADIENTS.esg.hero;

const FEATURES = [
  {
    icon: ImageIcon,
    title: 'Imágenes por API, síncronas',
    text: 'POST /generate con type:"image" devuelve la imagen real en la misma respuesta (~7s típico). Motor BSRE (Sovereign Render) procedural — PNG/JPG bytes reales, no placeholders.',
  },
  {
    icon: Video,
    title: 'Video corto síncrono (≤15s)',
    text: 'type:"video" genera MP4 procedural en la misma llamada (duración 1-15s, clamp del engine). No hay jobs async ni webhooks: es request/response.',
  },
  {
    icon: KeyRound,
    title: 'Cuota de API y créditos internos',
    text: 'Cada request autenticado consume una unidad de cuota mensual de API; POST /generate consume además 1 crédito por imagen o 1 por segundo de video. Los créditos son una cuota interna, no saldo de proveedor. Son medidores separados: el request también puede contarse en el overage de una suscripción API activa. Al agotar los créditos, la API responde 402.',
  },
  {
    icon: Gauge,
    title: 'Rate limit doble',
    text: 'Límite por organización (1000 req/min) más un límite fino por API key en /generate (30 generaciones/min) porque cada render consume CPU real del motor de generación.',
  },
  {
    icon: Leaf,
    title: 'Huella de carbono declarada',
    text: 'Cada generación devuelve carbon_footprint_g y carbon_source. Ojo: es una ESTIMACIÓN por tiempo de CPU (65W × grid promedio), no una medición real de energía.',
  },
  {
    icon: Boxes,
    title: 'Catálogo /models honesto',
    text: 'GET /models lista providers, tamaños y resoluciones que el motor soporta hoy, derivado de su contrato real — sin endpoints ficticios.',
  },
];

const QUICKSTART_STEPS = [
  {
    icon: KeyRound,
    title: '1. Conseguí tu API key',
    text: 'Las claves bb_* se emiten por organización desde el dashboard o con POST /api/v1/carbon/org/:id/api-keys (owner/admin). Sirven tanto para la Carbon API como para MediaForge.',
  },
  {
    icon: FileJson,
    title: '2. Mirá el catálogo (sin auth)',
    text: 'GET /api/v1/mediaforge/ devuelve el catálogo JSON de endpoints, límites y restricciones — útil para verificar conectividad sin credenciales.',
  },
  {
    icon: Zap,
    title: '3. Generá tu primer asset',
    text: 'POST /generate con type:"image" o type:"video". La respuesta incluye media_data (data URI base64) lista para guardar o servir.',
  },
];

const CURL_IMAGE = `curl -X POST "${API_BASE}/generate" \\
  -H "X-API-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "image",
    "prompt": "packshot de auriculares sobre fondo minimalista",
    "size": "1024x1024",
    "style": "marketing"
  }'`;

const CURL_VIDEO = `curl -X POST "${API_BASE}/generate" \\
  -H "X-API-Key: bb_tu_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "video",
    "prompt": "atardecer sobre el mar, plano fijo",
    "duration_seconds": 5,
    "resolution": "720p"
  }'`;

const CURL_USAGE = `curl "${API_BASE}/usage" \\
  -H "X-API-Key: bb_tu_api_key"`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "generation": {
    "id": "9c1f4a2e-…",
    "type": "image",
    "status": "completed",
    "prompt": "packshot de auriculares sobre fondo minimalista",
    "created_at": "2026-11-30T18:52:11.204Z",
    "execution_time_ms": 7023,
    "media_data": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA…",
    "mime_type": "image/png",
    "media_format": "png",
    "storage": "inline_base64",
    "storage_url": null,
    "carbon_footprint_g": 0.049,
    "carbon_source": "cpu_time_estimate_65w_gridavg"
  },
  "usage": {
    "requests_this_month": 128,
    "monthly_request_limit": 10000,
    "usage_resets_at": "2026-12-01T00:00:00.000Z",
    "note": "1 request autenticado = 1 unidad de quota"
  }
}`;

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/',
    auth: 'Público',
    desc: 'Catálogo JSON de la API (sin credenciales): endpoints, límites y restricciones.',
  },
  {
    method: 'POST',
    path: '/generate',
    auth: 'API key',
    desc: 'Genera imagen o video. Body: type, prompt, size/style/provider (image) o duration_seconds/fps/resolution (video). 1 unidad de quota.',
  },
  {
    method: 'GET',
    path: '/usage',
    auth: 'API key',
    desc: 'Quota y uso mensual de la clave: requests_this_month, monthly_request_limit, resets_at. También consume 1 unidad.',
  },
  {
    method: 'GET',
    path: '/models',
    auth: 'API key',
    desc: 'Providers, tamaños y resoluciones soportados por el engine actual.',
  },
];

const ERRORS = [
  {
    status: '400',
    code: 'VALIDATION_ERROR',
    desc: 'Body inválido: type debe ser image|video, prompt requerido (1-2000 chars), duration_seconds 1-15.',
  },
  {
    status: '401',
    code: 'UNAUTHORIZED',
    desc: 'Falta la API key (header X-API-Key o Authorization: Bearer).',
  },
  {
    status: '401',
    code: 'INVALID_API_KEY',
    desc: 'La clave es inválida, expiró o fue revocada.',
  },
  {
    status: '429',
    code: 'QUOTA_EXCEEDED',
    desc: 'Cuota mensual de la API key agotada. Revisá usage_resets_at y Retry-After.',
  },
  {
    status: '429',
    code: 'TOO_MANY_REQUESTS',
    desc: 'Rate limit: 1000 req/min por organización o 30 generaciones/min por API key en /generate.',
  },
  {
    status: '502',
    code: 'MEDIA_GENERATION_EMPTY',
    desc: 'El motor de generación respondió sin media_data. Reintentá o ajustá el prompt.',
  },
  {
    status: '503',
    code: 'MEDIA_ENGINE_UNAVAILABLE',
    desc: 'El motor de generación no responde. Reintentá con backoff exponencial.',
  },
];

function MethodBadge({ method }: { method: string }) {
  const isGet = method === 'GET';
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
        isGet
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          : 'bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30'
      }`}
    >
      {method}
    </span>
  );
}

export default function MediaForgeDocs() {
  return (
    <>
      {/* ================= HERO MEDIAFORGE ================= */}
      <section className={`bg-zinc-900 ${heroGradient} ${SPACING.heroCompact}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <Badge className="mb-6 bg-white/10 text-white border-white/20 hover:bg-white/10">
            <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
            API pública B2B — MediaForge
          </Badge>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">
            MediaForge: imágenes y video <span className="text-fuchsia-300">por API</span>
          </h2>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            Generación de assets con el motor <strong>BSRE (Sovereign Render)</strong> de ByeBut,
            expuesta como API REST con la misma API key bb_* de la Carbon API. Respuesta síncrona
            con la media en base64 — sin SDK, sin mocks.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-white/70">
            <span className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-fuchsia-300" /> Misma API key que Carbon API
            </span>
            <span className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-fuchsia-300" /> JSON REST + media inline base64
            </span>
            <span className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-fuchsia-300" /> Quota mensual por clave
            </span>
          </div>
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-fuchsia-300 bg-fuchsia-500/10 border border-fuchsia-500/20 mb-4">
              Qué es MediaForge
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Assets generados donde viven tus datos
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              MediaForge es la capa de producto sobre el motor de generación de media de ByeBut.
              Pensada para backends que necesitan imágenes y clips cortos sin salir de su stack.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/25 flex items-center justify-center mb-2">
                    <f.icon className="w-6 h-6 text-fuchsia-300" />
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
      <section id="mediaforge-quickstart" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-fuchsia-300 bg-fuchsia-500/10 border border-fuchsia-500/20 mb-4">
              Quickstart
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Tu primera imagen en una llamada
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Base URL: <code className="text-fuchsia-300 font-mono text-base">{API_BASE}</code>.
              Auth: <code className="text-zinc-400 font-mono text-base">X-API-Key</code> (o{' '}
              <code className="text-zinc-400 font-mono text-base">Authorization: Bearer</code>).
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 mb-10">
            {QUICKSTART_STEPS.map((s) => (
              <Card key={s.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/25 flex items-center justify-center mb-2">
                    <s.icon className="w-6 h-6 text-fuchsia-300" />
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
                Imagen (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-fuchsia-200 overflow-x-auto">
                {CURL_IMAGE}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Video ≤15s (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-fuchsia-200 overflow-x-auto">
                {CURL_VIDEO}
              </pre>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Response (ejemplo — media_data truncada)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-cyan-200 overflow-x-auto max-h-[420px] overflow-y-auto">
                {RESPONSE_EXAMPLE}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Consultar tu quota (curl real)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-fuchsia-200 overflow-x-auto">
                {CURL_USAGE}
              </pre>
              <div className="mt-6 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <p className="text-sm text-amber-100/90 leading-relaxed">
                  <strong>Sin storage_url (por ahora):</strong> el motor devuelve los bytes inline
                  en <code className="font-mono">media_data</code> (data URI base64). No hay URL
                  persistente ni CDN: guardá el asset en tu storage.{' '}
                  <code className="font-mono">image_url</code>/
                  <code className="font-mono">video_url</code> llegan <code>null</code> — es el
                  contrato real, no un bug de la API.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= REFERENCIA ================= */}
      <section id="mediaforge-referencia" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-fuchsia-300 bg-fuchsia-500/10 border border-fuchsia-500/20 mb-4">
              Referencia de endpoints
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Superficie completa de MediaForge v1
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Paths relativos a <code className="font-mono text-fuchsia-300">{API_BASE}</code>. El
              catálogo en vivo está en <code className="font-mono text-fuchsia-300">GET /</code> sin
              autenticación.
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
                    <td className="px-4 py-3 font-mono text-fuchsia-200 whitespace-nowrap">
                      {e.path}
                    </td>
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
                  <Coins className="w-5 h-5 text-fuchsia-300" />
                  Plan y cuota
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  La cuota efectiva la define{' '}
                  <code className="font-mono text-cyan-300">monthly_request_limit</code> de cada API
                  key (la configura el admin de la organización al emitirla). Si la organización
                  tiene una suscripción API activa, cada request autenticado también se registra
                  para esa suscripción y puede computar al overage. El plan de referencia es{' '}
                  <strong className="text-white">apiAccess</strong>: USD 200/mes con 10.000 calls
                  incluidos y USD 0,01 por call de overage — precios reales del catálogo de ByeBut,
                  no estimaciones de esta página. Este medidor es distinto de los créditos internos
                  de generación. Consultá{' '}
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
                    Sin persistencia: la media viaja inline en base64. Sin URLs públicas ni storage
                    gestionado por ByeBut.
                  </li>
                  <li>Video síncrono de máx 15s — no hay generación async ni webhooks todavía.</li>
                  <li>
                    <code className="font-mono text-cyan-300">provider</code> se acepta pero el
                    engine actual no bifurca por provider: todo render pasa por BSRE.
                  </li>
                  <li>
                    <code className="font-mono text-cyan-300">carbon_footprint_g</code> es
                    estimación por CPU, no medición real de energía.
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
                  <th className="px-4 py-3 font-semibold text-zinc-300">Cuándo ocurre</th>
                </tr>
              </thead>
              <tbody>
                {ERRORS.map((e) => (
                  <tr
                    key={e.code + e.status}
                    className="border-t border-white/5 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3 font-mono text-amber-300 whitespace-nowrap">
                      {e.status}
                    </td>
                    <td className="px-4 py-3 font-mono text-cyan-300 whitespace-nowrap">
                      {e.code}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">{e.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className={`${SPACING.sectionCompact} bg-[#09090b]`}>
        <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            ¿Tu producto necesita generar media?
          </h2>
          <p className="mt-4 text-lg text-zinc-300 font-light max-w-2xl mx-auto">
            Emití una API key para tu organización y consumí MediaForge desde donde quieras. Para
            volúmenes, SLA o modelos dedicados, hablamos.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/signup">
              <Button size="lg" className="bg-fuchsia-500 hover:bg-fuchsia-600 text-white px-8">
                Crear cuenta gratis
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/enterprise">
              <Button
                size="lg"
                variant="outline"
                className="border-white/25 text-white hover:bg-white/10 px-8"
              >
                Contactar ventas
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
