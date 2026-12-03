'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calculator,
  Target,
  Gauge,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  LineChart,
  ShieldCheck,
  Zap,
  Plus,
  Trash2,
  Copy,
  LogIn,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DATA_PRICING } from '@/lib/pricing';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.byebut.com';
const KEYS_URL = '/api/v1/tasacion-keys';

const FEATURES = [
  {
    icon: Gauge,
    title: 'Accuracy medido, no declarado',
    desc: 'GET /accuracy devuelve la precisión real del motor por dominio, calculada sobre predicciones ejecutadas vs resultados observados. Si un dominio no tiene datos, el número lo dice.',
  },
  {
    icon: LineChart,
    title: 'Evaluación por dominio',
    desc: 'POST /predict evalúa 79 dominios (finanzas, energía, salud, ESG, ingeniería…) con un ensemble multi-método que aprende pesos por dimensión: impacto, costo, tiempo y métricas propias del dominio.',
  },
  {
    icon: Calculator,
    title: 'Física real donde aplica',
    desc: 'En energía solar el motor calcula LCOE, capacity factor, payback y generación anual con parámetros de ingeniería — no promedios estadísticos disfrazados.',
  },
  {
    icon: Target,
    title: 'Contexto de negocio completo',
    desc: 'POST /forecast evalúa segmento, base de usuarios, revenue y regulación de tu negocio, y devuelve un lote de proyecciones de optimización priorizadas con confianza calibrada.',
  },
  {
    icon: ShieldCheck,
    title: 'Honestidad como contrato',
    desc: 'Si el motor está en cold start responde 503 engine_unavailable — nunca un mock silencioso. Si ningún método puede predecir un dominio, devuelve status:"no_backends".',
  },
  {
    icon: Database,
    title: 'Aprendizaje continuo',
    desc: 'Cada predicción ejecutada realimenta las métricas del dominio. El producto mejora con el uso y el accuracy publicado es el resultado de ese loop.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Creá tu cuenta y tu organización',
    desc: 'Registrate y asegurate de tener una organización donde seas owner o admin.',
  },
  {
    n: '2',
    title: 'Emití tu API key',
    desc: 'Desde esta misma página (o el panel) generás una clave bb_* con quota mensual. Se muestra una sola vez.',
  },
  {
    n: '3',
    title: 'Hacé tu primera tasación',
    desc: 'POST /api/v1/tasacion/predict con tu dominio y features. La respuesta trae la fusión del ensemble por dimensión.',
  },
];

const PREDICT_EXAMPLE = `curl -X POST \\
  -H "X-Tasacion-Key: bb_tu_clave" \\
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
  }' \\
  "${API_BASE}/api/v1/tasacion/predict"`;

const FAQS = [
  {
    q: '¿Esto es un servicio de predicción con IA?',
    a: 'Es un motor de proyección y evaluación de dominio con aprendizaje por dimensión. No es un chatbot ni una caja negra: cada respuesta expone los métodos que votaron, sus pesos aprendidos y la confianza calibrada.',
  },
  {
    q: '¿Cómo sé que las proyecciones son buenas?',
    a: 'Porque el accuracy se publica. GET /api/v1/tasacion/accuracy devuelve métricas medidas sobre resultados reales por dominio — podés verificar la calidad antes de integrar, no después.',
  },
  {
    q: '¿Hace forecast de series temporales?',
    a: 'No hoy. /forecast evalúa contexto de negocio (segmento, usuarios, revenue, regulación). /predict evalúa un dominio con features numéricas. La proyección de series es roadmap.',
  },
  {
    q: '¿Qué pasa si el motor está apagado?',
    a: 'La API responde 503 engine_unavailable de forma honesta y el motor despierta on-demand — la primera llamada tras reposo puede tardar más. Nunca devuelve datos inventados.',
  },
  {
    q: '¿Cómo se factura?',
    a: `Por API key con quota mensual. Cada key tiene monthly_request_limit configurable y el uso se mide en tiempo real (GET /usage). La suscripción de plataforma es USD ${DATA_PRICING.apiAccess.monthlyFeeUSD}/mes con ${(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls incluidas.`,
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

function TasacionKeysPanel() {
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
        body: JSON.stringify({ name: 'tasacion-web' }),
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
      <Card className="bg-white/5 border-white/10 backdrop-blur">
        <CardContent className="pt-6 text-center space-y-4">
          <LogIn className="w-8 h-8 text-indigo-400 mx-auto" />
          <p className="text-white/70 text-sm">
            Iniciá sesión para emitir y administrar tus API keys del Motor de Tasación.
          </p>
          <Link href="/signup">
            <Button className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold">
              Crear cuenta <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-white/5 border-white/10 backdrop-blur">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <KeyRound className="w-5 h-5 text-indigo-400" /> Tus API keys
        </CardTitle>
        <CardDescription className="text-white/60">
          Keys bb_* de tu organización — sirven para /tasacion y el resto de APIs públicas.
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
                      : 'text-amber-300 bg-amber-500/10 border-amber-500/30'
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
                className="border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/10"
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
          className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold"
        >
          <Plus className="w-4 h-4 mr-2" /> Emitir API key
        </Button>
      </CardContent>
    </Card>
  );
}

export default function TasacionLanding() {
  return (
    <div className="min-h-screen bg-[#050811] text-white">
      <HeaderSegmentedTheme />

      {/* Hero */}
      <section className={`relative overflow-hidden ${SPACING.section}`}>
        <div className={`absolute inset-0 opacity-30 bg-gradient-to-br ${GRADIENTS.esg.hero}`} />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <Badge className="mb-6 bg-indigo-500/10 text-indigo-300 border-indigo-500/30">
            Motor de Tasación · B2B
          </Badge>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">
            Proyecciones con
            <br />
            <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              accuracy medido y auditable
            </span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/75 max-w-3xl mx-auto font-light">
            Evaluación de dominio y contexto de negocio por API. Cada dominio expone su precisión
            real medida sobre resultados observados — no una confianza inventada.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href="/signup">
              <Button size="lg" className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold">
                <Zap className="w-5 h-5 mr-2" /> Conseguir API key
              </Button>
            </Link>
            <a href="#api">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10"
              >
                <Code2 className="w-5 h-5 mr-2" /> Ver la API
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className={`relative py-20 bg-[#0A0F1E] ${SPACING.section}`}>
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 mb-4">
              Qué se vende
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight uppercase leading-[1.1]">
              Tasá antes de decidir
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              No comprás un modelo: comprás proyecciones con evidencia. El accuracy de cada dominio
              está publicado y lo podés verificar antes de integrar.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10 backdrop-blur">
                <CardHeader>
                  <f.icon className="w-8 h-8 text-indigo-400 mb-3" />
                  <CardTitle className="text-lg">{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-white/65 text-sm leading-relaxed">
                    {f.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className={`py-20 ${SPACING.section}`}>
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-center mb-14">
            De la cuenta a la primera tasación en 3 pasos
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((s) => (
              <div key={s.n} className="text-center">
                <div className="w-14 h-14 rounded-full bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center mx-auto mb-5">
                  <span className="text-2xl font-black text-indigo-400">{s.n}</span>
                </div>
                <h3 className="text-xl font-bold mb-3">{s.title}</h3>
                <p className="text-white/65 font-light leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* API example */}
      <section id="api" className="py-20 bg-[#0A0F1E]">
        <div className="max-w-4xl mx-auto px-6">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Una llamada. Una tasación.
            </h2>
            <p className="mt-4 text-white/70 font-light">
              Dominio + features numéricas → votos del ensemble + fusión por dimensión + pesos
              aprendidos.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/60 p-6 overflow-x-auto">
            <pre className="text-sm text-indigo-300 font-mono whitespace-pre">{PREDICT_EXAMPLE}</pre>
          </div>
          <div className="mt-8 grid sm:grid-cols-3 gap-4 text-center">
            {[
              { icon: CheckCircle2, text: 'Votos de cada método del ensemble' },
              { icon: Gauge, text: 'Pesos Hedge aprendidos por dimensión' },
              { icon: Target, text: 'Predicción fusionada + confianza' },
            ].map((i) => (
              <div
                key={i.text}
                className="flex items-center justify-center gap-2 text-white/70 text-sm"
              >
                <i.icon className="w-4 h-4 text-indigo-400" /> {i.text}
              </div>
            ))}
          </div>
          <div className="mt-10">
            <TasacionKeysPanel />
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-6">
          <Card className="bg-gradient-to-br from-indigo-500/10 to-cyan-500/5 border-indigo-500/20">
            <CardHeader className="text-center">
              <Badge className="mx-auto mb-3 bg-indigo-500/10 text-indigo-300 border-indigo-500/30 w-fit">
                Motor de Tasación
              </Badge>
              <CardTitle className="text-3xl">
                USD {DATA_PRICING.apiAccess.monthlyFeeUSD}
                <span className="text-base font-normal text-white/60">/mes</span>
              </CardTitle>
              <CardDescription className="text-white/70">
                {(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls
                incluidas · USD {DATA_PRICING.apiAccess.overagePerCallUSD} por call extra
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center space-y-4">
              <ul className="text-sm text-white/70 space-y-2 text-left max-w-md mx-auto">
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" /> Predict por
                  dominio con ensemble multi-método
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" /> Forecast de
                  contexto de negocio
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" /> Accuracy
                  medido publicado por dominio
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" /> API keys con
                  quota mensual self-service
                </li>
              </ul>
              <Link href="/signup">
                <Button
                  size="lg"
                  className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold"
                >
                  Empezar <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-[#0A0F1E]">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-black tracking-tight text-center mb-12">
            Preguntas frecuentes
          </h2>
          <div className="space-y-6">
            {FAQS.map((f) => (
              <div key={f.q} className="border-b border-white/10 pb-6">
                <h3 className="text-lg font-bold mb-2">{f.q}</h3>
                <p className="text-white/65 font-light leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className={`py-20 text-center ${SPACING.section}`}>
        <div className="max-w-3xl mx-auto px-6">
          <Calculator className="w-12 h-12 text-indigo-400 mx-auto mb-6" />
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
            Tasá con evidencia, no con fe.
          </h2>
          <p className="mt-4 text-white/70 font-light">
            API key en minutos. Accuracy publicado antes de que integres.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/signup">
              <Button
                size="lg"
                className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold"
              >
                Crear cuenta <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
            <Link href="/pricing">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10"
              >
                Ver precios
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium />
    </div>
  );
}
