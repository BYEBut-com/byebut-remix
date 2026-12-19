'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Timer,
  ListChecks,
  Globe,
  Gauge,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Plus,
  Trash2,
  Copy,
  LogIn,
  Server,
  Code2,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DATA_PRICING } from '@/lib/pricing';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.byebut.com';
const BENCH_URL = '/api/v1/bench';
const KEYS_URL = '/api/v1/tasacion-keys';

const heroGradient = GRADIENTS['tech-startups']?.hero ?? GRADIENTS.enterprise.hero;

const FEATURES = [
  {
    icon: Timer,
    title: 'Endpoints de IA (OpenAI-compatible)',
    desc: 'Suites smoke/standard de prompts fijos contra tu /chat/completions: latencia p50/p95, success_rate, tokens/s y score 0-100 con rubric publicado (latency_v1).',
  },
  {
    icon: ListChecks,
    title: 'Calidad con ground-truth',
    desc: 'Suite quality (gt_v1): cada respuesta se verifica con checks deterministas de código — exact match, JSON válido, regex, límite de palabras. Nada de LLM-as-judge.',
  },
  {
    icon: Globe,
    title: 'Plataformas y procesos (probes HTTP)',
    desc: 'Suite probe (http_probe_v1): 5 GETs secuenciales contra cualquier URL pública — disponibilidad real por status esperado, latencia y estabilidad.',
  },
  {
    icon: Gauge,
    title: 'Scorecard verificable',
    desc: 'Cada run devuelve score + score_breakdown con los pesos exactos. Los prompts y checks son públicos en GET /suites — la metodología es reproducible.',
  },
  {
    icon: ShieldCheck,
    title: 'Seguridad y honestidad',
    desc: 'Guard anti-SSRF (solo URLs públicas https), api_key del target que nunca se persiste, y status failed/partial cuando el target falla — nunca un verde inventado.',
  },
  {
    icon: Server,
    title: 'Async con poll',
    desc: 'POST /run devuelve 202 + run_id al instante; el run ejecuta en background y se pollea en GET /runs/:id. Historial por organización en GET /runs.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Emití tu API key bb_*',
    desc: 'Self-serve acá abajo — la misma credencial de la organización sirve para Bench, Tasación, Carbon y MediaForge.',
  },
  {
    n: '2',
    title: 'Elegí suite y target',
    desc: 'Endpoint IA (openai_compatible + model) o URL HTTP (http_endpoint + path). La suite define qué se mide.',
  },
  {
    n: '3',
    title: 'Corré y compará',
    desc: 'POST /run → poll GET /runs/:id → scorecard con rubric publicado. Compará tu endpoint contra corridas anteriores o de la competencia.',
  },
];

const RUN_EXAMPLE = `curl -X POST "${API_BASE}${BENCH_URL}/run" \\
  -H "X-Bench-Key: bb_tu_clave" \\
  -H "Content-Type: application/json" \\
  -d '{
    "target": {
      "type": "openai_compatible",
      "base_url": "https://tu-endpoint.com/v1",
      "model": "tu-modelo"
    },
    "suite": "standard"
  }'`;

const FAQS = [
  {
    q: '¿Qué diferencia hay entre las suites?',
    a: 'smoke (3 prompts) y standard (8 prompts, latency_v1) miden velocidad y disponibilidad de endpoints IA. quality (gt_v1) mide instruction-following con checks deterministas — pasa o falla, verificable. probe (http_probe_v1) mide disponibilidad y latencia de cualquier URL pública.',
  },
  {
    q: '¿El score mide la calidad del modelo?',
    a: 'Parcialmente. latency_v1 mide disponibilidad/latencia/throughput — no calidad de respuesta. gt_v1 mide checks deterministas de instrucción (JSON válido, respuesta exacta, formato) — es una medida objetiva pero acotada, no un juicio abierto de calidad.',
  },
  {
    q: '¿Puedo apuntar a cualquier URL?',
    a: 'Solo URLs públicas https — el runner valida DNS y rechaza IPs privadas (guard anti-SSRF). En desarrollo se puede habilitar BENCH_ALLOW_PRIVATE_TARGETS=1 para targets locales.',
  },
  {
    q: '¿Mi api_key del endpoint queda guardada?',
    a: 'No. La api_key del target viaja únicamente en el header Authorization del request saliente — nunca se persiste en el run ni se loguea. El run guarda solo type/base_url/model/label.',
  },
  {
    q: '¿Cómo se factura?',
    a: `Por API key con quota mensual configurable (monthly_request_limit). Cada request autenticado cuenta 1 unidad; el plan de plataforma es USD ${DATA_PRICING.apiAccess.monthlyFeeUSD}/mes con ${(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls incluidas.`,
  },
];

interface KeyRow {
  id: string;
  name: string;
  key: string;
  isActive: boolean;
  monthlyRequestLimit: number | null;
  requestsThisMonth: number;
  createdAt: string;
}

interface OrgKeys {
  organization: { id: string; name: string | null; slug: string | null };
  api_keys: KeyRow[];
}

interface ApiSubscription {
  id: string;
  organization_id: string;
  status: string;
  monthly_fee_usd: number | null;
  api_calls_used: number | null;
}

function BenchKeysPanel() {
  const [orgs, setOrgs] = useState<OrgKeys[]>([]);
  const [subs, setSubs] = useState<ApiSubscription[]>([]);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [keysRes, subsRes] = await Promise.all([
        authenticatedFetch(buildApiUrl(KEYS_URL)),
        authenticatedFetch(buildApiUrl(`${KEYS_URL}/subscription`)),
      ]);
      if (!keysRes.ok) {
        setAuthed(false);
        return;
      }
      const data = await keysRes.json();
      if (data?.success) {
        setOrgs(data.organizations ?? []);
        setAuthed(true);
      }
      if (subsRes.ok) {
        const subsData = await subsRes.json();
        if (subsData?.success) setSubs(subsData.subscriptions ?? []);
      }
    } catch {
      setAuthed(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createKey() {
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(buildApiUrl(KEYS_URL), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'bench-web' }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.api_key?.key) {
        setNewKey(data.api_key.key);
        await load();
      } else {
        setError(data?.message ?? data?.error ?? `Error ${res.status}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(keyId: string, orgId: string) {
    setBusy(true);
    try {
      await authenticatedFetch(buildApiUrl(`${KEYS_URL}/${keyId}?org_id=${orgId}`), {
        method: 'DELETE',
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function startCheckout(orgId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(buildApiUrl(`${KEYS_URL}/checkout`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: orgId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
      setError(data?.message ?? data?.error ?? `Error ${res.status}`);
    } finally {
      setBusy(false);
    }
  }

  async function cancelSubscription(orgId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(buildApiUrl(`${KEYS_URL}/subscription/cancel`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: orgId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.cancelled) {
        await load();
      } else {
        setError(data?.message ?? data?.error ?? `Error ${res.status}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard no disponible */
    }
  }

  if (authed === null) return null;

  if (!authed) {
    return (
      <Card className="bg-white/5 border-white/10">
        <CardContent className="pt-6 text-center space-y-4">
          <LogIn className="w-8 h-8 text-violet-400 mx-auto" />
          <p className="text-white/70 text-sm">
            Iniciá sesión para emitir y administrar tus API keys de ByeBut Bench.
          </p>
          <Link href="/signup?type=enterprise">
            <Button className="bg-violet-500 hover:bg-violet-600 text-white font-bold">
              Crear cuenta <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-white/5 border-white/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <KeyRound className="w-5 h-5 text-violet-400" /> Tus API keys
        </CardTitle>
        <CardDescription className="text-white/60">
          Keys bb_* de tu organización — sirven para Bench, Tasación, Carbon y MediaForge. Usá{' '}
          <code className="text-violet-300">X-Bench-Key</code> en los requests a /api/v1/bench.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {newKey && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-xs text-emerald-300 font-semibold mb-2">
              Clave nueva — se muestra una sola vez:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs text-emerald-200 break-all">{newKey}</code>
              <Button
                size="sm"
                variant="outline"
                className="border-white/20 text-white shrink-0"
                onClick={() => copy(newKey)}
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        {orgs.length === 0 && (
          <p className="text-sm text-white/60">
            No tenés una organización donde seas owner/admin. Creá una desde el dashboard.
          </p>
        )}
        {orgs.map((g) => {
          const sub = subs.find((s) => s.organization_id === g.organization.id);
          const subActive = sub?.status === 'active';
          return (
            <div key={g.organization.id} className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-white/50 uppercase tracking-wide">
                  {g.organization.name ?? g.organization.id}
                </p>
                {sub && (
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      subActive
                        ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                        : 'text-amber-300 bg-emerald-500/10 border-emerald-500/30'
                    }`}
                  >
                    Plan API: {sub.status === 'active' ? 'activo' : sub.status}
                    {subActive && typeof sub.api_calls_used === 'number'
                      ? ` · ${sub.api_calls_used.toLocaleString('en-US')} calls usados`
                      : ''}
                  </span>
                )}
              </div>
              {g.api_keys.length === 0 && (
                <p className="text-xs text-white/40">Sin keys todavía.</p>
              )}
              {g.api_keys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-white/85 truncate">
                      {k.name}{' '}
                      <span className="text-white/40">
                        {k.key.startsWith('***') ? k.key : `${k.key.slice(0, 10)}…`}
                      </span>
                    </p>
                    <p className="text-xs text-white/40">
                      {k.monthlyRequestLimit ?? '∞'} req/mes · {k.requestsThisMonth} usados
                      {!k.isActive && ' · revocada'}
                    </p>
                  </div>
                  {k.isActive && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-400 hover:text-red-300 shrink-0"
                      disabled={busy}
                      onClick={() => revokeKey(k.id, g.organization.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              {!subActive && (
                <Button
                  size="sm"
                  variant="outline"
                  className="border-violet-500/40 text-violet-300 hover:bg-violet-500/10"
                  disabled={busy}
                  onClick={() => startCheckout(g.organization.id)}
                >
                  Suscribirse al plan API — USD {DATA_PRICING.apiAccess.monthlyFeeUSD}/mes
                </Button>
              )}
              {subActive && sub && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                  disabled={busy}
                  onClick={() => cancelSubscription(g.organization.id)}
                >
                  Cancelar suscripción
                </Button>
              )}
            </div>
          );
        })}
        <Button
          onClick={createKey}
          disabled={busy || orgs.length === 0}
          className="bg-violet-500 hover:bg-violet-600 text-white font-bold"
        >
          <Plus className="w-4 h-4 mr-2" /> Emitir API key
        </Button>
      </CardContent>
    </Card>
  );
}

export default function BenchLanding() {
  return (
    <div className="min-h-screen bg-[#0B0F19] text-white">
      <HeaderSegmentedTheme segment="tech-startups" />

      {/* Hero */}
      <section
        className={`bg-gradient-to-b ${heroGradient} ${SPACING.section} border-b border-white/10`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300 text-sm font-semibold mb-6">
            <Gauge className="w-4 h-4" /> Benchmark verificable para sistemas de IA
          </div>
          <h1 className="text-5xl md:text-7xl font-black mb-6 leading-tight">
            ByeBut <span className="text-violet-400">Bench</span>
          </h1>
          <p className="text-xl text-white/70 max-w-3xl mx-auto mb-4">
            Medí tu endpoint de IA, la calidad de sus respuestas o la disponibilidad de tu
            plataforma — contra una suite fija y versionada, con score 0-100 y metodología
            publicada. El benchmark, aplicado a sistemas.
          </p>
          <p className="text-white/50 text-sm mb-10">
            API self-serve · API key bb_* · async runs · rubric público en GET /suites
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <a href="#keys">
              <Button
                size="lg"
                className="bg-violet-500 hover:bg-violet-600 text-white font-bold px-8"
              >
                <Zap className="w-4 h-4 mr-2" /> Emitir mi API key
              </Button>
            </a>
            <Link href="/developers">
              <Button
                size="lg"
                variant="outline"
                className="border-white/25 text-white hover:bg-white/10 px-8"
              >
                <Code2 className="w-4 h-4 mr-2" /> Documentación API
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className={`${SPACING.section} bg-[#0B0F19]`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-4">
            Tres suites, un solo estándar
          </h2>
          <p className="text-white/60 text-center max-w-2xl mx-auto mb-14">
            Elegí qué medir. Cada suite es fija y versionada — los resultados son comparables entre
            runs de la misma versión.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card
                key={f.title}
                className="bg-white/5 border-white/10 hover:border-violet-500/30 transition-colors"
              >
                <CardHeader>
                  <f.icon className="w-7 h-7 text-violet-400 mb-2" />
                  <CardTitle className="text-white">{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-white/60 leading-relaxed">
                    {f.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className={`${SPACING.section} bg-white/[0.02] border-y border-white/10`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-14">Cómo funciona</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((s) => (
              <div key={s.n} className="text-center">
                <div className="w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mx-auto mb-5">
                  <span className="text-2xl font-black text-violet-300">{s.n}</span>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">{s.title}</h3>
                <p className="text-white/60 text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quickstart */}
      <section className={`${SPACING.section} bg-[#0B0F19]`}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-10">Tu primer run en 30 segundos</h2>
          <pre className="rounded-xl bg-black/60 border border-white/10 p-6 text-sm text-emerald-300 overflow-x-auto mb-8">
            {RUN_EXAMPLE}
          </pre>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="rounded-lg border border-white/10 bg-white/5 p-5">
              <p className="text-white/50 text-xs uppercase tracking-wide mb-2">Respuesta 202</p>
              <code className="text-violet-300 text-xs">
                {'{ "run_id": "…", "status": "queued", "poll": "/api/v1/bench/runs/…" }'}
              </code>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-5">
              <p className="text-white/50 text-xs uppercase tracking-wide mb-2">Resultado</p>
              <code className="text-violet-300 text-xs">
                {'GET /api/v1/bench/runs/:id → score, score_breakdown, aggregates, items[]'}
              </code>
            </div>
          </div>
        </div>
      </section>

      {/* Keys self-serve */}
      <section id="keys" className={`${SPACING.section} bg-white/[0.02] border-y border-white/10`}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-4">Tus API keys</h2>
          <p className="text-white/60 text-center mb-10">
            Emití, listá y revocá keys bb_* de tu organización. La misma credencial sirve para
            Bench, Tasación, Carbon API y MediaForge.
          </p>
          <BenchKeysPanel />
        </div>
      </section>

      {/* FAQ */}
      <section className={`${SPACING.section} bg-[#0B0F19]`}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-10">Preguntas frecuentes</h2>
          <div className="space-y-4">
            {FAQS.map((f) => (
              <Card key={f.q} className="bg-white/5 border-white/10">
                <CardHeader className="pb-2">
                  <CardTitle className="text-white text-base">{f.q}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-white/60 text-sm leading-relaxed">
                    {f.a}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section
        className={`${SPACING.section} bg-gradient-to-b ${heroGradient} border-t border-white/10`}
      >
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">¿Listo para medir?</h2>
          <p className="text-white/60 mb-8">
            Emití tu key arriba o leé la referencia completa en la documentación de la API.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <a href="#keys">
              <Button
                size="lg"
                className="bg-violet-500 hover:bg-violet-600 text-white font-bold px-8"
              >
                Emitir API key <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </a>
            <Link href="/developers">
              <Button
                size="lg"
                variant="outline"
                className="border-white/25 text-white hover:bg-white/10 px-8"
              >
                Docs API <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium segment="tech-startups" />
    </div>
  );
}
