import Link from 'next/link';
import {
  Leaf,
  Zap,
  FileJson,
  KeyRound,
  Gauge,
  Building2,
  Landmark,
  Briefcase,
  Factory,
  ShieldCheck,
  ArrowRight,
  AlertTriangle,
  Globe2,
  Scale,
  Lock,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import MediaForgeDocs from './MediaForgeDocs';
import TasacionApiDocs from './TasacionApiDocs';
import BenchApiDocs from './BenchApiDocs';

// ============================================================
// Carbon API — documentación pública B2B
// Base canónica: https://api.byebut.com/api/v1/public/v1
// (alias legacy /api/public/v1 con headers de deprecación)
// ============================================================
const API_BASE = 'https://api.byebut.com/api/v1/public/v1';

const heroGradient = GRADIENTS.esg.hero;

const FEATURES = [
  {
    icon: Leaf,
    title: 'Scope 1/2/3 en una sola llamada',
    text: 'El reporte agrega las emisiones brutas de la organización por scope y por categoría, con cobertura explícita: si un scope no tiene datos declarados, la API lo dice en vez de inventar un número.',
  },
  {
    icon: Scale,
    title: 'Dual reporting Scope 2 (location vs market)',
    text: 'Dos metodologías del GHG Protocol, sin mezclar: location_based_tCO2e usa el factor de red regional vigente y market_based_tCO2e descuenta la cobertura de certificados EAC/REC. Cada respuesta declara su grid_region y grid_factor_source.',
  },
  {
    icon: Gauge,
    title: 'Bruto vs evitado, honesto',
    text: 'scopes_gross_tCO2e es el inventario declarado; scopes_avoided reporta la reducción medida por telemetría de dispositivos. Son cosas distintas y el JSON las separa para que tu compliance no confunda reducción con inventario.',
  },
  {
    icon: FileJson,
    title: 'Export ESRS E1 para CSRD',
    text: 'GET /api/v1/carbon/org/:id/esrs/e1 devuelve un payload estructurado bajo el framework ESRS E1 Climate Change (Delegated Regulation (EU) 2023/2772). Requiere JWT de usuario con acceso a la organización.',
  },
  {
    icon: Zap,
    title: 'Forecast estadístico declarado',
    text: 'GET /api/v1/carbon/org/:id/forecast proyecta la reducción mensual con regresión lineal OLS sobre tu serie real (method: ols_trend). La respuesta incluye su disclaimer: es proyección estadística, no predicción.',
  },
  {
    icon: Globe2,
    title: 'Factores regionales trazables',
    text: 'Los factores de red eléctrica vienen de fuentes públicas citadas (IEA, Ember) según la región del país de la organización: latam, europe, north_america o global.',
  },
];

const QUICKSTART_STEPS = [
  {
    icon: KeyRound,
    title: '1. Conseguí tu API key',
    text: 'En el dashboard de la organización: panel de emisiones → API keys. También podés emitir una clave read-only con POST /api/v1/carbon/org/:id/api-keys siendo owner o admin. La clave cruda (formato bb_*) se muestra una sola vez.',
  },
  {
    icon: FileJson,
    title: '2. Llamá al catálogo (sin auth)',
    text: 'GET /api/v1/public/v1/ devuelve el catálogo JSON de endpoints disponibles: sirve para verificar conectividad y descubrir la superficie sin credenciales.',
  },
  {
    icon: Zap,
    title: '3. Pedí el reporte de carbono',
    text: 'GET /api/v1/public/v1/carbon/report?period_start=...&period_end=... con header X-API-Key. Si omitís el período, devuelve los últimos 12 meses.',
  },
];

const CURL_EXAMPLE = `curl "${API_BASE}/carbon/report?period_start=2026-01-01&period_end=2026-12-31" \\
  -H "X-API-Key: bb_tu_api_key"`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "report": {
    "organization_id": "org_9f2c1a",
    "period": {
      "start": "2026-01-01T00:00:00.000Z",
      "end": "2026-12-31T23:59:59.999Z"
    },
    "members_instrumented": 42,
    "scopes_gross_tCO2e": {
      "scope_1": {
        "covered": true,
        "value": 128.4,
        "categories": { "fleet_diesel": 96.1, "natural_gas": 32.3 }
      },
      "scope_2": {
        "covered": true,
        "location_based_tCO2e": 342.7,
        "market_based_tCO2e": 210.5,
        "market_based_method": "eac_adjusted_location_factor",
        "grid_region": "latam",
        "grid_factor_source": "IEA_WORLTD_ENERGY_BALANCES_2024",
        "consumption_kwh": 720500,
        "eac_covered_kwh": 315000
      },
      "scope_3": {
        "covered": true,
        "value": 518.9,
        "categories": { "business_travel": 210.4, "purchased_goods": 308.5 }
      }
    },
    "scopes_avoided": {
      "scope_2_device_telemetry_tCO2e": 87.3,
      "note": "Reducción medida por telemetría de dispositivos (no es inventario gross)"
    },
    "mitigation": {
      "credits_retired_tCO2e": 150.0,
      "earned_credits_period": 12.6
    },
    "eacs": {
      "registered_mwh": 315.0,
      "applied_kwh": 315000
    },
    "generated_at": "2026-11-20T14:32:07.114Z"
  }
}`;

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/',
    auth: 'Público',
    desc: 'Catálogo JSON de la API (sin credenciales).',
  },
  {
    method: 'GET',
    path: '/carbon/report',
    auth: 'API key',
    desc: 'Reporte Scope 1/2/3 agregado de la org dueña de la key. Query: period_start, period_end (ISO 8601).',
  },
  {
    method: 'GET',
    path: '/metrics',
    auth: 'API key',
    desc: 'Métricas de la organización. Query: from, to.',
  },
  {
    method: 'GET',
    path: '/devices',
    auth: 'API key',
    desc: 'Lista los dispositivos de la organización.',
  },
  {
    method: 'POST',
    path: '/devices',
    auth: 'API key',
    desc: 'Crea un dispositivo. Body: name, platform, metadata.',
  },
  { method: 'GET', path: '/devices/:id', auth: 'API key', desc: 'Detalle de un dispositivo.' },
  { method: 'POST', path: '/devices/:id/pause', auth: 'API key', desc: 'Pausa un dispositivo.' },
  { method: 'POST', path: '/devices/:id/resume', auth: 'API key', desc: 'Reanuda un dispositivo.' },
  {
    method: 'GET',
    path: '/devices/:id/usage',
    auth: 'API key',
    desc: 'Uso del dispositivo. Query: date (YYYY-MM-DD).',
  },
  { method: 'GET', path: '/schedules', auth: 'API key', desc: 'Lista schedules. Query: deviceId.' },
  {
    method: 'POST',
    path: '/schedules',
    auth: 'API key',
    desc: 'Crea un schedule. Body: deviceId, name, type, startTime, endTime, days.',
  },
  {
    method: 'GET',
    path: '/branding',
    auth: 'API key',
    desc: 'Configuración de branding white-label de la organización.',
  },
  {
    method: 'POST',
    path: '/api-keys',
    auth: 'API key',
    desc: 'Emite una clave read-only para la misma organización.',
  },
  {
    method: 'POST',
    path: '/api-keys/rotate',
    auth: 'API key',
    desc: 'Rota una clave existente de la misma organización. Body: oldApiKey.',
  },
];

const ERRORS = [
  {
    status: '400',
    code: 'VALIDATION_ERROR',
    desc: 'Parámetros inválidos: period_start/period_end malformados o body incompleto.',
  },
  {
    status: '401',
    code: 'UNAUTHORIZED',
    desc: 'Falta la API key (header X-API-Key o Authorization: Bearer).',
  },
  { status: '401', code: 'INVALID_API_KEY', desc: 'La clave es inválida, expiró o fue revocada.' },
  {
    status: '403',
    code: 'FORBIDDEN',
    desc: 'La credencial no tiene permiso para la operación u organización.',
  },
  { status: '404', code: 'NOT_FOUND', desc: 'El recurso pedido no existe para esta organización.' },
  {
    status: '429',
    code: 'TOO_MANY_REQUESTS',
    desc: 'Rate limit por organización superado. Revisá Retry-After y los headers RateLimit-*.',
  },
  {
    status: '429',
    code: 'QUOTA_EXCEEDED',
    desc: 'Cuota mensual de la API key superada. El límite es configurable por plan/organización.',
  },
  {
    status: '500',
    code: 'INTERNAL_ERROR',
    desc: 'Error interno del servidor. Reintentá con backoff exponencial.',
  },
];

const USE_CASES = [
  {
    icon: Landmark,
    title: 'Compliance CSRD / ESRS',
    text: 'Alimentá tu reporte ESRS E1 con el inventario Scope 1/2/3 y el export dedicado /api/v1/carbon/org/:id/esrs/e1. Dual reporting location/market listo para auditoría.',
  },
  {
    icon: Building2,
    title: 'ERPs y sistemas internos',
    text: 'Tu ERP, data warehouse o BI puede consumir /carbon/report de forma programada y mantener el inventario de carbono sincronizado con la operación real.',
  },
  {
    icon: Briefcase,
    title: 'Consultoras y auditores',
    text: 'Emití una API key read-only para cada cliente auditado. La clave solo ve la organización que la emitió: aislamiento por diseño, sin acceso cruzado.',
  },
  {
    icon: Factory,
    title: 'Reguladores y reportes públicos',
    text: 'Endpoints de solo lectura con factores de emisión citados (IEA, Ember) y metodología declarada en cada respuesta: evidencia trazable para terceros.',
  },
];

function MethodBadge({ method }: { method: string }) {
  const isGet = method === 'GET';
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
        isGet
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          : 'bg-emerald-500/15 text-cyan-300 border border-emerald-500/30'
      }`}
    >
      {method}
    </span>
  );
}

export default function CarbonApiDocs() {
  return (
    <main className="public-page antialiased bg-[#09090b] min-h-screen text-white">
      <HeaderSegmentedTheme segment="esg" />

      {/* ================= HERO ================= */}
      <section className={`bg-zinc-900 ${heroGradient} ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <Badge className="mb-6 bg-white/10 text-white border-white/20 hover:bg-white/10">
            <Leaf className="w-3.5 h-3.5 mr-1.5" />
            API pública B2B — Carbon Accounting
          </Badge>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05]">
            Carbon API: emisiones <span className="text-emerald-300">Scope 1/2/3</span>, por API
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            Reporte de carbono agregado de tu organización con{' '}
            <strong>factores de emisión trazables</strong>,{' '}
            <strong>dual reporting location/market con RECs</strong> y export{' '}
            <strong>ESRS E1</strong> para CSRD. Una API key, un endpoint, JSON listo para tu ERP o
            consultora.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#quickstart"
              className="inline-flex items-center justify-center gap-2 bg-zinc-900 text-zinc-100 px-8 py-4 rounded-lg font-semibold hover:bg-zinc-900 transition-colors"
            >
              <Zap className="w-5 h-5" />
              Quickstart
            </a>
            <Link
              href="/enterprise"
              className="inline-flex items-center justify-center gap-2 bg-white/10 border border-white/25 text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/20 transition-colors"
            >
              Hablemos de Enterprise
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-white/70">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300" /> API key por organización
              (aislamiento total)
            </span>
            <span className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-emerald-300" /> JSON REST, sin SDK obligatorio
            </span>
            <span className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-emerald-300" /> Factores IEA / Ember por región
            </span>
          </div>
        </div>
      </section>

      {/* ================= QUÉ ES ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Qué es la Carbon API
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Inventario de carbono de tu organización, servido por HTTP
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              La API pública de ByeBut expone el mismo reporte agregado que usa el dashboard, scoped
              por la organización dueña de la credencial. Sin scraping, sin export manual, sin
              planillas.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mb-2">
                    <f.icon className="w-6 h-6 text-emerald-300" />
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
      <section id="quickstart" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Quickstart
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              De cero al primer reporte en 3 pasos
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Base URL canónica:{' '}
              <code className="text-emerald-300 font-mono text-base">{API_BASE}</code>. Existe un
              alias legacy en{' '}
              <code className="text-zinc-400 font-mono text-base">/api/public/v1</code> que emite
              headers de deprecación: usá siempre la ruta versionada.
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 mb-10">
            {QUICKSTART_STEPS.map((s) => (
              <Card key={s.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mb-2">
                    <s.icon className="w-6 h-6 text-emerald-300" />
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

          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Request
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-emerald-200 overflow-x-auto">
                {CURL_EXAMPLE}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mb-3">
                Response (ejemplo ilustrativo — los números no son datos reales)
              </h3>
              <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-cyan-200 overflow-x-auto max-h-[480px] overflow-y-auto">
                {RESPONSE_EXAMPLE}
              </pre>
            </div>
          </div>

          <div className="mt-8">
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 flex gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-100/90 leading-relaxed">
                <strong>Cómo leer la respuesta:</strong> los valores de ejemplo son ilustrativos. En
                producción, cada scope declara{' '}
                <code className="font-mono">covered: true/false</code> — si la organización no
                registró actividades de un scope, verás <code className="font-mono">value: 0</code>{' '}
                con <code className="font-mono">covered: false</code> en lugar de un número
                inventado.
                <code className="font-mono"> market_based_tCO2e</code> puede ser{' '}
                <code className="font-mono">null</code> cuando no hay consumo eléctrico declarado.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= REFERENCIA ================= */}
      <section id="referencia" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Referencia de endpoints
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Superficie completa de la Public API v1
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Todos los paths son relativos a{' '}
              <code className="font-mono text-emerald-300">{API_BASE}</code>. El catálogo en vivo
              siempre está disponible en <code className="font-mono text-emerald-300">GET /</code>{' '}
              sin autenticación.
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
                    <td className="px-4 py-3 font-mono text-emerald-200 whitespace-nowrap">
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
                  <FileJson className="w-5 h-5 text-emerald-300" />
                  Endpoints relacionados (auth de usuario)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3 text-sm text-zinc-400">
                  <li>
                    <code className="font-mono text-cyan-300">
                      GET /api/v1/carbon/org/:id/esrs/e1
                    </code>{' '}
                    — export ESRS E1 Climate Change (CSRD). JWT + acceso a la org.
                  </li>
                  <li>
                    <code className="font-mono text-cyan-300">
                      GET /api/v1/carbon/org/:id/forecast
                    </code>{' '}
                    — proyección OLS de reducción mensual (method: ols_trend, con disclaimer).
                  </li>
                  <li>
                    <code className="font-mono text-cyan-300">
                      GET /api/v1/carbon/org/:id/report
                    </code>{' '}
                    — mismo reporte agregado, autenticado por usuario en lugar de API key.
                  </li>
                </ul>
              </CardContent>
            </Card>
            <Card className="bg-white/5 border-white/10">
              <CardHeader>
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <Lock className="w-5 h-5 text-emerald-300" />
                  Aislamiento por organización
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  La API key define la organización: todos los endpoints devuelven únicamente datos
                  de la org dueña de la credencial. No hay parámetro de organización en el path — es
                  imposible leer datos ajenos con una key válida. Las keys emitidas vía{' '}
                  <code className="font-mono text-cyan-300">POST /api-keys</code> son read-only y
                  quedan atadas a la misma organización.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ================= AUTH + RATE LIMIT ================= */}
      <section id="autenticacion" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="grid lg:grid-cols-2 gap-10">
            <div>
              <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                Autenticación
              </span>
              <h2 className="text-3xl font-bold tracking-tight mb-6">
                API keys con scope de organización
              </h2>
              <div className="space-y-4 text-zinc-300 font-light leading-relaxed">
                <p>
                  Enviá la clave en el header{' '}
                  <code className="font-mono text-emerald-300">X-API-Key</code> (también se acepta{' '}
                  <code className="font-mono text-emerald-300">Authorization: Bearer</code>). Las
                  claves tienen formato <code className="font-mono text-emerald-300">bb_*</code> y
                  se generan con 32 bytes aleatorios.
                </p>
                <p>
                  <strong className="text-white">Emisión:</strong> desde el dashboard (panel de
                  emisiones → API keys) o con{' '}
                  <code className="font-mono text-emerald-300">
                    POST /api/v1/carbon/org/:id/api-keys
                  </code>{' '}
                  siendo owner o admin de la organización. La clave cruda se muestra una sola vez al
                  crearla.
                </p>
                <p>
                  <strong className="text-white">Permisos:</strong> las keys creadas vía la API
                  pública son <strong>read-only</strong> por diseño (anti-escalación). Permisos
                  superiores se gestionan desde el panel autenticado. Para rotar una clave usá{' '}
                  <code className="font-mono text-emerald-300">POST /api-keys/rotate</code>; para
                  revocarla, el dashboard.
                </p>
              </div>
            </div>

            <div>
              <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                Rate limiting y cuotas
              </span>
              <h2 className="text-3xl font-bold tracking-tight mb-6">
                Límites claros, errores explícitos
              </h2>
              <div className="space-y-4 text-zinc-300 font-light leading-relaxed">
                <p>
                  El rate limiting es <strong className="text-white">por organización</strong>, no
                  por IP: un ERP legítimo no compite con el tráfico de otros tenants. Las respuestas
                  incluyen headers estándar{' '}
                  <code className="font-mono text-emerald-300">RateLimit-*</code>.
                </p>
                <p>
                  Además de la ventana por minuto, cada API key puede tener una{' '}
                  <strong className="text-white">cuota mensual configurable</strong>. Al superarla,
                  la API responde{' '}
                  <code className="font-mono text-emerald-300">429 QUOTA_EXCEEDED</code> con{' '}
                  <code className="font-mono text-emerald-300">Retry-After</code>.
                </p>
                <p>
                  <strong className="text-white">Recomendación de integración:</strong> cacheá el
                  reporte por período (el servidor ya cachea internamente por TTL corto), reintentá
                  los 429 con backoff exponencial y nunca loguees la API key completa.
                </p>
              </div>
            </div>
          </div>

          {/* Errores */}
          <div className="mt-14">
            <h3 className="text-2xl font-bold mb-6">Tabla de errores</h3>
            <div className="overflow-x-auto rounded-xl border border-white/10">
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
        </div>
      </section>

      {/* ================= CASOS DE USO ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Casos de uso B2B
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Pensada para compliance, no para demos
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              La Carbon API existe para que el dato de carbono viva donde vive el resto de tus
              datos: en tus sistemas, no en un portal más.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {USE_CASES.map((u) => (
              <Card key={u.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mb-2">
                    <u.icon className="w-6 h-6 text-emerald-300" />
                  </div>
                  <CardTitle className="text-white text-lg">{u.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-zinc-400 text-sm leading-relaxed">
                    {u.text}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className={`${SPACING.sectionCompact} bg-[#09090b]`}>
        <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            ¿Tu stack necesita el inventario de carbono?
          </h2>
          <p className="mt-4 text-lg text-zinc-300 font-light max-w-2xl mx-auto">
            Creá tu organización, registrá tus actividades y EACs, y consumí el reporte desde donde
            quieras. Para volúmenes, SLA o despliegues soberanos, hablamos.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/signup">
              <Button size="lg" className="bg-emerald-500 hover:bg-emerald-600 text-white px-8">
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

      {/* MediaForge API — segunda superficie pública documentada en esta página
          (misma API key bb_*, cuota mensual por clave). Sección completa con su
          propio quickstart, referencia y tabla de errores. */}
      <MediaForgeDocs />

      {/* Motor de Tasación API — tercera superficie pública (misma API key
          bb_*, quota mensual). Evaluaciones de dominio con accuracy medido. */}
      <TasacionApiDocs />

      {/* ByeBut Bench API — cuarta superficie pública (misma API key bb_*).
          Benchmarking verificable de endpoints IA, calidad gt_v1 y probes HTTP. */}
      <BenchApiDocs />

      <TrustBuilders segment="esg" />
      <SocialProofReal segment="esg" />
      <FooterPremium segment="esg" />
    </main>
  );
}
