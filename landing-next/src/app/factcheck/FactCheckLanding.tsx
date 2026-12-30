'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Globe2,
  Zap,
  Newspaper,
  Scale,
  Landmark,
  Briefcase,
  CheckCircle2,
  XCircle,
  HelpCircle,
  MinusCircle,
  ArrowRight,
  Code2,
  Database,
  Send,
  Loader2,
  AlertTriangle,
  Search,
  FileSearch,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import { Coins } from 'lucide-react';

// ============================================================
// Config de la API FACtCHEC — configurable por env
// NEXT_PUBLIC_FACTCHECK_URL (default '' = same-origin vía proxy Express /api/v1/factcheck → :8087)
// NEXT_PUBLIC_FACTCHECK_API_KEY (opcional, se envía como x-api-key)
// ============================================================
const FACTCHECK_BASE_URL = (process.env.NEXT_PUBLIC_FACTCHECK_URL ?? '').replace(/\/+$/, '');
const FACTCHECK_API_KEY = process.env.NEXT_PUBLIC_FACTCHECK_API_KEY ?? '';
// Checkout de suscripción (Express → preapproval MP).
const CHECKOUT_URL = '/api/v1/factcheck/billing/checkout';
// Checkout de créditos pay-per-use + wallet del usuario.
const CREDITS_CHECKOUT_URL = '/api/v1/factcheck/billing/credits/checkout';
const CREDITS_PACKS_URL = '/api/v1/factcheck/billing/credits/packs';
const CREDITS_WALLET_URL = '/api/v1/factcheck-keys/credits/wallet';
const MY_KEYS_URL = '/api/v1/factcheck-keys';
const MY_KEYS_REVEAL_URL = '/api/v1/factcheck-keys/reveal';

// Fallback si el catálogo no responde (el server-side es la fuente de verdad).
const FALLBACK_CREDIT_PACKS = [
  { id: 'starter', credits: 500, price_usd: 10, title: '500 créditos' },
  { id: 'growth', credits: 2500, price_usd: 40, title: '2.500 créditos' },
  { id: 'scale', credits: 10000, price_usd: 120, title: '10.000 créditos' },
];

interface CreditPack {
  id: string;
  credits: number;
  price_usd?: number;
  priceUsd?: number;
  title?: string;
}

interface CreditWallet {
  has_key: boolean;
  credits_balance: number;
  low_balance?: boolean;
  negative_balance?: boolean;
}

// ============================================================
// Tipos de la respuesta de la API (docs/FACTCHECK_API.md)
// ============================================================
type Verdict = 'supported' | 'partially_supported' | 'contradicted' | 'insufficient_evidence';

interface FactCheckEvidence {
  source: string;
  url?: string;
  snippet?: string;
}

interface FactCheckClaim {
  claim: string;
  verdict: Verdict;
  confidence?: number;
  evidence?: FactCheckEvidence[];
  notes?: string[];
}

interface FactCheckResponse {
  status: string;
  claims_found?: number;
  claims_checked?: number;
  country?: string;
  mode?: string;
  sources_retrieved?: number;
  claims?: FactCheckClaim[];
  claim_review?: unknown[];
  checked_at?: string;
  error?: string;
}

const VERDICT_META: Record<
  Verdict,
  { label: string; className: string; Icon: typeof CheckCircle2 }
> = {
  supported: {
    label: 'Verdadero',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Icon: CheckCircle2,
  },
  partially_supported: {
    label: 'Parcialmente verdadero',
    className: 'bg-emerald-500/15 text-amber-300 border-emerald-500/30',
    Icon: MinusCircle,
  },
  contradicted: {
    label: 'Falso / Contradicho',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    Icon: XCircle,
  },
  insufficient_evidence: {
    label: 'Sin evidencia suficiente',
    className: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
    Icon: HelpCircle,
  },
};

/**
 * Semáforo de credibilidad: % de afirmaciones verificadas como verdaderas
 * (supported=1, partially_supported=0.5, contradicted=0).
 * Los claims sin evidencia suficiente no puntúan ni penalizan.
 */
function credibilityOf(claims: FactCheckClaim[]): {
  pct: number;
  label: string;
  tone: 'good' | 'warn' | 'bad';
  checked: number;
} {
  const checked = claims.filter((c) => c.verdict !== 'insufficient_evidence');
  if (checked.length === 0) {
    return { pct: 0, label: 'Sin evidencia suficiente', tone: 'warn', checked: 0 };
  }
  const score = checked.reduce(
    (acc, c) =>
      acc + (c.verdict === 'supported' ? 1 : c.verdict === 'partially_supported' ? 0.5 : 0),
    0
  );
  const pct = Math.round((score / checked.length) * 100);
  if (pct >= 70) return { pct, label: 'Alta credibilidad', tone: 'good', checked: checked.length };
  if (pct >= 40) return { pct, label: 'Credibilidad mixta', tone: 'warn', checked: checked.length };
  return { pct, label: 'Baja credibilidad', tone: 'bad', checked: checked.length };
}

const COUNTRIES = [
  { code: 'auto', label: 'Fuentes disponibles' },
  { code: 'uy', label: 'Uruguay (INE vía datosUruguay)' },
  { code: 'ar', label: 'Argentina (BCRA)' },
  { code: 'br', label: 'Brasil (BCB)' },
  { code: 'us', label: 'EE.UU. (FRED/BLS)' },
  { code: 'eu', label: 'Unión Europea (Eurostat)' },
];

const STEPS = [
  {
    icon: FileSearch,
    title: '1. Extracción de claims',
    text: 'Pegás un texto o un listado de afirmaciones. La API detecta cada claim verificable (números, fechas, estadísticas) automáticamente.',
  },
  {
    icon: Database,
    title: '2. Fuentes oficiales frescas',
    text: 'Cada claim se cruza contra estadísticas oficiales nacionales del país detectado: INE Uruguay, BCRA Argentina, BCB Brasil, FRED EE.UU., Eurostat UE, World Bank global. Sin Google.',
  },
  {
    icon: Search,
    title: '3. Evidencia trazable',
    text: 'Cada veredicto viene con la fuente, la URL y el fragmento exacto del dato oficial que lo respalda (o lo contradice).',
  },
  {
    icon: ShieldCheck,
    title: '4. Veredicto + ClaimReview',
    text: 'Recibís supported, partially_supported, contradicted o insufficient_evidence, más un bloque JSON-LD schema.org listo para embeber en tu sitio.',
  },
];

const SEGMENTS = [
  {
    icon: Newspaper,
    title: 'Medios y agencias',
    text: 'Gate pre-publicación: ningún dato numérico sale a la calle sin verificación. Protege la credibilidad del medio y evita rectificaciones costosas.',
    pain: 'Un dato errado publicado puede costar una demanda y la confianza de la audiencia.',
  },
  {
    icon: Scale,
    title: 'Legaltech y compliance',
    text: 'Verificación de afirmaciones en documentos, demandas y comunicaciones reguladas. Evidencia con fuente oficial citable ante terceros.',
    pain: 'Presentar datos sin respaldo oficial expone a la organización en auditorías y litigios.',
  },
  {
    icon: Briefcase,
    title: 'Fintech, pharma y consultoras',
    text: 'Informes, whitepapers y contenido de marketing con cifras verificadas contra bancos centrales y organismos estadísticos.',
    pain: 'Publicar proyecciones o estadísticas erradas genera riesgo regulatorio y reputacional directo.',
  },
  {
    icon: Landmark,
    title: 'GovTech y sector público',
    text: 'Comunicaciones gubernamentales y datos abiertos verificados contra las propias fuentes oficiales nacionales.',
    pain: 'La información pública errada erosiona la confianza ciudadana y la legitimidad institucional.',
  },
];

const PLANS = [
  {
    name: 'Free',
    price: 'USD 0',
    period: 'para siempre',
    description: 'Para probar la API y verificar uso ocasional.',
    requests: '10 verificaciones / día',
    features: [
      'Veredictos supported / contradicted / insufficient_evidence',
      'World Bank y fuentes oficiales nacionales disponibles',
      'Salida ClaimReview schema.org',
      'Detección automática de país por claim',
      'Docs JSON en GET /api/v1/factcheck',
    ],
    cta: 'Empezar gratis',
    planId: 'free' as const,
    highlight: false,
  },
  {
    name: 'Pro',
    price: 'USD 49',
    period: 'por mes',
    description: 'Para equipos de contenido y agencias que publican a diario.',
    requests: '1.000 verificaciones / día',
    features: [
      'Todo lo del plan Free',
      'Modo llm para veredicto semántico',
      'webhook_url: reporte completo por POST al finalizar',
      'country y mode explícitos por request',
      'Soporte por email',
    ],
    cta: 'Suscribirme a Pro',
    planId: 'pro' as const,
    highlight: true,
  },
  {
    name: 'Business',
    price: 'USD 299',
    period: 'por mes',
    description: 'Para operaciones de verificación a escala.',
    requests: '10.000 verificaciones / día',
    features: [
      'Todo lo del plan Pro',
      '10× el volumen diario del plan Pro',
      'Onboarding asistido',
      'Facturación por Mercado Pago',
      'Soporte prioritario',
    ],
    cta: 'Suscribirme a Business',
    planId: 'business' as const,
    highlight: false,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: 'a medida',
    description: 'Para integraciones soberanas y volúmenes ilimitados.',
    requests: 'Volumen ilimitado',
    features: [
      'Todo lo del plan Business',
      'Despliegue soberano: Ollama local, sin dependencia de Google',
      'Integración a medida y acompañamiento técnico',
    ],
    cta: 'Hablemos',
    planId: 'enterprise' as const,
    highlight: false,
  },
];

const CURL_EXAMPLE = `curl -X POST ${FACTCHECK_BASE_URL}/api/v1/factcheck \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: TU_API_KEY" \\
  -d '{
    "claims": ["La inflacion de Uruguay fue 4.9% en 2026"],
    "country": "uy",
    "mode": "fast"
  }'`;

const DEMO_EXAMPLE =
  'La inflación de Uruguay fue 4.9% en 2026 y el desempleo bajó a 5%. Argentina tuvo una inflación de 33% anual.';

function formatVerdictLabel(verdict: string): string {
  return VERDICT_META[verdict as Verdict]?.label ?? verdict;
}

export default function FactCheckLanding() {
  // ---- Demo state ----
  const [demoText, setDemoText] = useState(DEMO_EXAMPLE);
  const [demoCountry, setDemoCountry] = useState('auto');
  const [demoMode, setDemoMode] = useState<'fast' | 'llm'>('fast');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoResult, setDemoResult] = useState<FactCheckResponse | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  // ---- Checkout state ----
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // ---- Credits (pay-per-use) state ----
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>(FALLBACK_CREDIT_PACKS);
  const [creditWallet, setCreditWallet] = useState<CreditWallet | null>(null);
  const [creditsLoading, setCreditsLoading] = useState<string | null>(null);
  // Retorno de Mercado Pago (?payment_status=success|failure|pending).
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);

  // ---- API keys del usuario ----
  interface ApiKeyRow {
    id: string;
    api_key: string;
    plan: string;
    status: string;
    created_at: string;
  }
  const [apiKeys, setApiKeys] = useState<ApiKeyRow[]>([]);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});
  const [keysBusy, setKeysBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment_status');
    if (status) setPaymentStatus(status);
  }, []);

  // Tras un pago exitoso, el webhook de MP puede tardar unos segundos en
  // acreditar el wallet — reintentamos el fetch del saldo.
  useEffect(() => {
    if (paymentStatus !== 'success') return;
    const t = setTimeout(() => {
      authenticatedFetch(buildApiUrl(CREDITS_WALLET_URL))
        .then(async (res) => {
          if (!res.ok) return;
          const data = await res.json();
          if (data?.success) {
            setCreditWallet({
              has_key: Boolean(data.has_key),
              credits_balance: Number(data.credits_balance ?? 0),
              low_balance: Boolean(data.low_balance),
              negative_balance: Boolean(data.negative_balance),
            });
          }
        })
        .catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [paymentStatus]);

  useEffect(() => {
    let cancelled = false;
    // Catálogo de packs (requiere sesión; si no hay, usamos fallback).
    authenticatedFetch(buildApiUrl(CREDITS_PACKS_URL))
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const packs = (data?.packs ?? []) as Array<Record<string, unknown>>;
        if (!cancelled && packs.length > 0) {
          setCreditPacks(
            packs.map((p) => ({
              id: String(p.id ?? ''),
              credits: Number(p.credits ?? 0),
              price_usd: Number(p.priceUsd ?? p.price_usd ?? 0),
              title: typeof p.title === 'string' ? p.title : undefined,
            }))
          );
        }
      })
      .catch(() => {});
    // Wallet del usuario (silencioso si no está logueado).
    authenticatedFetch(buildApiUrl(CREDITS_WALLET_URL))
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.success) {
          setCreditWallet({
            has_key: Boolean(data.has_key),
            credits_balance: Number(data.credits_balance ?? 0),
            low_balance: Boolean(data.low_balance),
            negative_balance: Boolean(data.negative_balance),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Lista de API keys del usuario (enmascaradas — el raw se pide con reveal).
  useEffect(() => {
    let cancelled = false;
    authenticatedFetch(buildApiUrl(MY_KEYS_URL))
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.success && Array.isArray(data.keys)) {
          setApiKeys(data.keys as ApiKeyRow[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function revealKeys() {
    setKeysBusy(true);
    try {
      const res = await authenticatedFetch(buildApiUrl(MY_KEYS_REVEAL_URL));
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && Array.isArray(data.keys)) {
        const map: Record<string, string> = {};
        for (const k of data.keys as ApiKeyRow[]) map[k.id] = k.api_key;
        setRevealedKeys(map);
      }
    } finally {
      setKeysBusy(false);
    }
  }

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      /* clipboard no disponible */
    }
  }

  async function runDemo() {
    if (!demoText.trim()) return;
    setDemoLoading(true);
    setDemoError(null);
    setDemoResult(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (FACTCHECK_API_KEY) headers['x-api-key'] = FACTCHECK_API_KEY;
      const body =
        demoText.includes('\n') || demoText.split('\n').length > 3
          ? {
              claims: demoText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
              country: demoCountry,
              mode: demoMode,
            }
          : { text: demoText, country: demoCountry, mode: demoMode };

      const res = await fetch(`${FACTCHECK_BASE_URL}/api/v1/factcheck`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as FactCheckResponse;
      if (!res.ok) {
        setDemoError(data.error ?? `Error ${res.status} al consultar la API`);
      } else {
        setDemoResult(data);
      }
    } catch {
      setDemoError(
        `No se pudo conectar con ${FACTCHECK_BASE_URL}. Configurá NEXT_PUBLIC_FACTCHECK_URL o probá el endpoint con curl.`
      );
    } finally {
      setDemoLoading(false);
    }
  }

  async function startCheckout(plan: 'pro' | 'business') {
    setCheckoutLoading(plan);
    setCheckoutError(null);
    try {
      const res = await fetch(CHECKOUT_URL, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
      setCheckoutError(
        'El servidor no pudo iniciar el checkout. Intentá nuevamente o contactá a soporte.'
      );
    } catch {
      setCheckoutError('No se pudo iniciar el checkout. Escribinos a support@byebut.com.');
    } finally {
      setCheckoutLoading(null);
    }
  }

  async function startCreditsCheckout(packId: string) {
    setCreditsLoading(packId);
    setCheckoutError(null);
    try {
      const res = await authenticatedFetch(buildApiUrl(CREDITS_CHECKOUT_URL), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack: packId }),
      });
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/auth?mode=login&next=%2Ffactcheck';
        return;
      }
      const data = await res.json();
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
      setCheckoutError(
        data?.message ?? 'No se pudo iniciar la compra de créditos. Intentá nuevamente.'
      );
    } catch {
      setCheckoutError(
        'No se pudo iniciar la compra de créditos. Escribinos a support@byebut.com.'
      );
    } finally {
      setCreditsLoading(null);
    }
  }

  function handlePlanCta(planId: string) {
    if (planId === 'pro' || planId === 'business') {
      void startCheckout(planId);
    } else if (planId === 'free') {
      window.location.href = '/signup?type=enterprise';
    } else {
      window.location.href = 'mailto:enterprise@byebut.com?subject=FACtCHEC%20Enterprise';
    }
  }

  const heroGradient = GRADIENTS.enterprise?.hero ?? 'from-blue-900 via-zinc-900 to-gray-900';

  return (
    <main className="public-page antialiased bg-[#09090b] min-h-screen text-white">
      <HeaderSegmentedTheme segment="enterprise" />

      {/* Retorno de Mercado Pago (checkout de créditos o suscripción) */}
      {paymentStatus === 'success' && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/30">
          <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 py-4">
            <Alert className="bg-emerald-500/10 border-emerald-500/30 text-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <AlertTitle>Pago recibido</AlertTitle>
              <AlertDescription>
                Mercado Pago confirmó tu pago. Los créditos se acreditan en tu wallet en unos
                segundos — si compraste un pack, tu saldo ya debería verse abajo en Precios.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      )}
      {paymentStatus === 'failure' && (
        <div className="bg-rose-500/10 border-b border-rose-500/30">
          <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 py-4">
            <Alert variant="destructive" className="bg-rose-500/10 border-rose-500/30">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Pago no completado</AlertTitle>
              <AlertDescription>
                El pago no se concretó. Podés reintentar desde la sección de Precios — no se cobró
                nada.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      )}
      {paymentStatus === 'pending' && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/30">
          <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 py-4">
            <Alert className="bg-emerald-500/10 border-emerald-500/30 text-amber-100">
              <AlertTriangle className="h-4 w-4 text-emerald-400" />
              <AlertTitle>Pago pendiente</AlertTitle>
              <AlertDescription>
                Tu pago quedó pendiente de confirmación por Mercado Pago. Los créditos se acreditan
                automáticamente cuando se apruebe.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      )}

      {/* ================= HERO ================= */}
      <section className={`bg-zinc-900 ${heroGradient} ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <Badge className="mb-6 bg-white/10 text-white border-white/20 hover:bg-white/10">
            <Globe2 className="w-3.5 h-3.5 mr-1.5" />
            API soberana de verificación factual
          </Badge>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05]">
            Verificá cualquier dato <span className="text-cyan-300">en 3 segundos</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            FACtCHEC cruza cada afirmación contra <strong>World Bank y fuentes nacionales</strong> y{' '}
            <strong>fuentes oficiales nacionales frescas</strong> donde existen — INE Uruguay, BCRA
            Argentina, BCB Brasil, FRED EE.UU., Eurostat UE. Sin Google. Con evidencia trazable y{' '}
            <strong>ClaimReview schema.org</strong> listo para SEO.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#demo"
              className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 transition-colors"
            >
              <Zap className="w-5 h-5" />
              Probar la demo
            </a>
            <a
              href="#precios"
              className="inline-flex items-center justify-center gap-2 bg-white/10 border border-white/25 text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/20 transition-colors"
            >
              Ver planes y precios
              <ArrowRight className="w-5 h-5" />
            </a>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-white/70">
            <span className="flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-300" /> Fuentes según el tema y el país
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-300" /> Política conservadora: sin
              evidencia, se abstiene
            </span>
          </div>
        </div>
      </section>

      {/* ================= CÓMO FUNCIONA ================= */}
      <section id="como-funciona" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Cómo funciona
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              De texto crudo a veredicto con evidencia
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Un pipeline determinista de 4 pasos. Cada veredicto queda respaldado por la fuente
              oficial exacta que lo sostiene.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((step) => (
              <Card key={step.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mb-2">
                    <step.icon className="w-6 h-6 text-cyan-300" />
                  </div>
                  <CardTitle className="text-white text-lg">{step.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-zinc-300 text-sm leading-relaxed">{step.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ================= PARA QUIÉN ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Para quién
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              El contenido generado por IA publica datos sin verificar
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Ese es el riesgo: un número inventado o desactualizado publicado bajo tu marca es
              riesgo legal y reputacional. FACtCHEC es el gate antes de publicar.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {SEGMENTS.map((seg) => (
              <Card key={seg.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                      <seg.icon className="w-5 h-5 text-blue-300" />
                    </div>
                    <CardTitle className="text-white text-xl">{seg.title}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-zinc-200 text-sm leading-relaxed">{seg.text}</p>
                  <p className="text-zinc-400 text-xs leading-relaxed border-l-2 border-rose-500/40 pl-3">
                    {seg.pain}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ================= PRECIOS ================= */}
      <section id="precios" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Precios
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Planes claros, por volumen
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Pagás por verificaciones por día. Free para probar, Pro para equipos de contenido,
              Business para escala y Enterprise para soberanía total.
            </p>
          </div>

          {checkoutError && (
            <Alert variant="destructive" className="max-w-3xl mx-auto mb-8">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Checkout no disponible</AlertTitle>
              <AlertDescription>
                {checkoutError}{' '}
                <a href="mailto:support@byebut.com" className="underline">
                  Escribinos a support@byebut.com
                </a>{' '}
                y activamos tu plan manualmente.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
            {PLANS.map((plan) => (
              <Card
                key={plan.name}
                className={`flex flex-col bg-white/5 ${
                  plan.highlight
                    ? 'border-emerald-500/60 shadow-[0_0_40px_-10px_rgba(34,211,238,0.35)]'
                    : 'border-white/10'
                }`}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-white text-xl">{plan.name}</CardTitle>
                    {plan.highlight && (
                      <Badge className="bg-emerald-500/20 text-cyan-200 border-emerald-500/40">
                        Popular
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="text-zinc-400">{plan.description}</CardDescription>
                  <div className="pt-2">
                    <span className="text-3xl font-bold text-white">{plan.price}</span>
                    <span className="text-zinc-400 text-sm"> / {plan.period}</span>
                  </div>
                  <p className="text-cyan-300 text-sm font-medium">{plan.requests}</p>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  <ul className="space-y-2.5 mb-6 flex-1">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-zinc-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Button
                    onClick={() => handlePlanCta(plan.planId)}
                    disabled={checkoutLoading !== null}
                    className={
                      plan.highlight
                        ? 'bg-emerald-500 hover:bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                    }
                  >
                    {checkoutLoading === plan.planId ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Redirigiendo…
                      </>
                    ) : (
                      plan.cta
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="text-center text-zinc-400 text-sm mt-8">
            Pro y Business se contratan vía Mercado Pago. Enterprise se cotiza a medida —{' '}
            <a href="mailto:enterprise@byebut.com" className="text-cyan-300 hover:underline">
              escribinos
            </a>
            .
          </p>

          {/* ---- Créditos pay-per-use ---- */}
          <div className="mt-14 max-w-5xl mx-auto">
            <div className="text-center mb-8">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-amber-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                <Coins className="w-3.5 h-3.5" />O pagá por uso, sin suscripción
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">Packs de créditos</h3>
              <p className="mt-3 text-zinc-300 font-light">
                Cada claim verificado consume créditos de tu wallet — sin techo diario, sin
                renovación. Los créditos no vencen.
              </p>
              {creditWallet?.has_key && (
                <p className="mt-3 text-sm">
                  <span
                    className={
                      creditWallet.negative_balance
                        ? 'text-rose-300 font-semibold'
                        : creditWallet.low_balance
                          ? 'text-amber-300 font-semibold'
                          : 'text-emerald-300 font-semibold'
                    }
                  >
                    Tu saldo: {creditWallet.credits_balance.toLocaleString('es-UY')} créditos
                  </span>
                  {creditWallet.negative_balance && (
                    <span className="text-rose-300/80">
                      {' '}
                      — saldo negativo, regularizá para seguir verificando
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="grid sm:grid-cols-3 gap-6">
              {creditPacks.map((pack) => {
                const price = pack.price_usd ?? pack.priceUsd ?? 0;
                const perClaim = price / Math.max(pack.credits, 1);
                return (
                  <Card key={pack.id} className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-white text-lg">
                        {pack.title ?? `${pack.credits.toLocaleString('es-UY')} créditos`}
                      </CardTitle>
                      <CardDescription className="text-zinc-400">
                        Pago único · no vence
                      </CardDescription>
                      <div className="pt-2">
                        <span className="text-3xl font-bold text-white">USD {price}</span>
                      </div>
                      <p className="text-zinc-400 text-xs">
                        ~USD {perClaim.toFixed(4)} por claim verificado
                      </p>
                    </CardHeader>
                    <CardContent>
                      <Button
                        onClick={() => void startCreditsCheckout(pack.id)}
                        disabled={creditsLoading !== null}
                        variant="outline"
                        className="w-full border-emerald-500/40 text-amber-200 hover:bg-emerald-500/10"
                      >
                        {creditsLoading === pack.id ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Redirigiendo…
                          </>
                        ) : (
                          'Comprar créditos'
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            <p className="text-center text-zinc-500 text-xs mt-6">
              Los créditos se acreditan automáticamente cuando Mercado Pago confirma el pago. Pago
              único vía Mercado Pago — no es suscripción.
            </p>
          </div>

          {/* ---- Mis API keys ---- */}
          <div className="mt-14 max-w-3xl mx-auto">
            <div className="text-center mb-6">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                <KeyRound className="w-3.5 h-3.5" />
                Tus API keys
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">Acceso a la API</h3>
              <p className="mt-3 text-zinc-300 font-light">
                Tu suscripción y créditos se activan solos cuando Mercado Pago confirma el pago. Acá
                ves tus keys — la clave completa se muestra solo cuando la revelás.
              </p>
            </div>
            {apiKeys.length === 0 ? (
              <Card className="bg-white/5 border-white/10">
                <CardContent className="py-8 text-center text-zinc-400 text-sm">
                  No tenés API keys todavía. Elegí un plan arriba o el plan free desde tu cuenta.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {apiKeys.map((k) => {
                  const raw = revealedKeys[k.id];
                  const shown = raw ?? k.api_key;
                  return (
                    <Card key={k.id} className="bg-white/5 border-white/10">
                      <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-emerald-500/10 text-cyan-300 border-emerald-500/30 uppercase text-xs">
                              {k.plan}
                            </Badge>
                            <span className="text-xs text-zinc-500">
                              {new Date(k.created_at).toLocaleDateString('es-UY')}
                            </span>
                          </div>
                          <code className="block mt-2 text-sm text-zinc-200 break-all font-mono">
                            {shown}
                          </code>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-white/15 text-zinc-200 hover:bg-white/10 shrink-0"
                          onClick={() => void copyKey(shown)}
                          disabled={!raw}
                          title={raw ? 'Copiar key' : 'Revelá la key primero'}
                        >
                          {copiedKey === shown ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span className="ml-2">{copiedKey === shown ? 'Copiado' : 'Copiar'}</span>
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
                {Object.keys(revealedKeys).length === 0 && (
                  <Button
                    onClick={() => void revealKeys()}
                    disabled={keysBusy}
                    variant="outline"
                    className="w-full border-emerald-500/40 text-cyan-200 hover:bg-emerald-500/10"
                  >
                    {keysBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Revelando…
                      </>
                    ) : (
                      'Revelar mis API keys'
                    )}
                  </Button>
                )}
                {Object.keys(revealedKeys).length > 0 && (
                  <p className="text-center text-amber-300/80 text-xs">
                    Estas son tus credenciales reales — guardalas en un lugar seguro.
                  </p>
                )}
              </div>
            )}
            {paymentStatus === 'success' && apiKeys.length === 0 && (
              <p className="mt-4 text-center text-emerald-300 text-sm">
                Pago confirmado — tu key se está provisionando. Recargá en unos segundos si no
                aparece.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ================= DEMO ================= */}
      <section id="demo" className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Demo en vivo
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Probá la API ahora mismo
            </h2>
            <p className="mt-4 text-lg text-zinc-300 font-light max-w-3xl mx-auto">
              Pegá un texto con datos y mirá los veredictos con su evidencia. La demo llama al
              endpoint real <code className="text-cyan-300">POST /api/v1/factcheck</code>.
            </p>
          </div>

          <div className="mb-8 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-xs sm:text-sm text-zinc-200">
                <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-200 font-semibold">
                  Onboarding 1→2→3
                </span>
                <span>1. Elegí un caso de prueba · 2. Ajustá país/modo · 3. Auditá fuentes</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: 'Macro UY',
                    country: 'UY',
                    text: 'La inflación interanual de Uruguay en 2025 cerró por debajo del 6% dentro del rango meta del BCU.',
                  },
                  {
                    label: 'Finanzas',
                    country: 'auto',
                    text: 'El S&P 500 tuvo un rendimiento anual superior al 20% en 2024.',
                  },
                  {
                    label: 'Energía',
                    country: 'UY',
                    text: 'Más del 90% de la generación eléctrica de Uruguay proviene de fuentes renovables.',
                  },
                  {
                    label: 'Salud',
                    country: 'auto',
                    text: 'La OMS recomienda un máximo de 2 gramos de sodio por día para adultos.',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDemoText(preset.text);
                      setDemoCountry(preset.country);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/40 text-zinc-200 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-5 gap-8 items-start">
            {/* Formulario */}
            <Card className="lg:col-span-2 bg-white/5 border-white/10">
              <CardHeader>
                <CardTitle className="text-white">Tu texto o claims</CardTitle>
                <CardDescription className="text-zinc-400">
                  Pegá un párrafo con datos, o un claim por línea para verificar varios.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="demo-text" className="text-zinc-300">
                    Texto a verificar
                  </Label>
                  <Textarea
                    id="demo-text"
                    value={demoText}
                    onChange={(e) => setDemoText(e.target.value)}
                    rows={6}
                    placeholder="Ej: La inflación de Uruguay fue 4.9% en 2026…"
                    className="bg-zinc-900/60 border-white/15 text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="demo-country" className="text-zinc-300">
                      País
                    </Label>
                    <select
                      id="demo-country"
                      value={demoCountry}
                      onChange={(e) => setDemoCountry(e.target.value)}
                      className="w-full h-10 rounded-md bg-zinc-900/60 border border-white/15 text-white px-3 text-sm"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-zinc-900">
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="demo-mode" className="text-zinc-300">
                      Modo
                    </Label>
                    <select
                      id="demo-mode"
                      value={demoMode}
                      onChange={(e) => setDemoMode(e.target.value as 'fast' | 'llm')}
                      className="w-full h-10 rounded-md bg-zinc-900/60 border border-white/15 text-white px-3 text-sm"
                    >
                      <option value="fast" className="bg-zinc-900">
                        fast (determinista)
                      </option>
                      <option value="llm" className="bg-zinc-900">
                        llm (semántico, más lento)
                      </option>
                    </select>
                  </div>
                </div>
                <Button
                  onClick={runDemo}
                  disabled={demoLoading || !demoText.trim()}
                  className="w-full bg-emerald-500 hover:bg-emerald-500 text-zinc-950 font-semibold"
                >
                  {demoLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Verificando…
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Verificar claims
                    </>
                  )}
                </Button>
                {demoError && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>No se pudo verificar</AlertTitle>
                    <AlertDescription>{demoError}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Resultados */}
            <Card className="lg:col-span-3 bg-white/5 border-white/10 min-h-[420px]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-white">Veredictos</CardTitle>
                    <CardDescription className="text-zinc-400">
                      {demoResult
                        ? `${demoResult.claims_checked ?? 0}/${demoResult.claims_found ?? 0} claims verificados · ${demoResult.sources_retrieved ?? 0} fuentes · modo ${demoResult.mode ?? demoMode}`
                        : 'Los resultados aparecen acá después de verificar.'}
                    </CardDescription>
                  </div>
                  {demoResult?.claim_review && demoResult.claim_review.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowRawJson((v) => !v)}
                      className="border-white/20 text-zinc-200 hover:bg-white/10"
                    >
                      <Code2 className="w-4 h-4 mr-1.5" />
                      {showRawJson ? 'Ver resumen' : 'Ver ClaimReview JSON'}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {showRawJson && demoResult?.claim_review ? (
                  <pre className="bg-zinc-950 border border-white/10 rounded-lg p-4 text-xs text-cyan-200 overflow-x-auto max-h-[480px] overflow-y-auto">
                    {JSON.stringify(demoResult.claim_review, null, 2)}
                  </pre>
                ) : demoResult?.claims && demoResult.claims.length > 0 ? (
                  <div className="space-y-4">
                    {/* Semáforo de credibilidad — el número que se muestra primero */}
                    {(() => {
                      const cred = credibilityOf(demoResult.claims ?? []);
                      const tone =
                        cred.tone === 'good'
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : cred.tone === 'warn'
                            ? 'border-amber-500/40 bg-amber-500/10'
                            : 'border-rose-500/40 bg-rose-500/10';
                      const bar =
                        cred.tone === 'good'
                          ? 'bg-emerald-400'
                          : cred.tone === 'warn'
                            ? 'bg-amber-400'
                            : 'bg-rose-400';
                      const text =
                        cred.tone === 'good'
                          ? 'text-emerald-300'
                          : cred.tone === 'warn'
                            ? 'text-amber-300'
                            : 'text-rose-300';
                      return (
                        <div className={`rounded-xl border p-5 ${tone}`}>
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                                Semáforo de credibilidad
                              </p>
                              <p className={`text-3xl font-bold ${text}`}>{cred.pct}%</p>
                              <p className="text-sm text-zinc-300">{cred.label}</p>
                            </div>
                            <div className="text-right text-xs text-zinc-400 space-y-1">
                              <p>
                                {cred.checked} afirmación{cred.checked === 1 ? '' : 'es'} verificada
                                {cred.checked === 1 ? '' : 's'}
                              </p>
                              <p>Verdadero = 1 · Parcial = 0.5 · Falso = 0</p>
                            </div>
                          </div>
                          <div className="mt-4 h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${bar}`}
                              style={{ width: `${Math.max(cred.pct, 2)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}
                    {demoResult.claims.map((c, i) => {
                      const meta = VERDICT_META[c.verdict] ?? VERDICT_META.insufficient_evidence;
                      return (
                        <div
                          key={i}
                          className="bg-zinc-900/60 border border-white/10 rounded-lg p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-white text-sm font-medium leading-snug">{c.claim}</p>
                            <Badge
                              variant="outline"
                              className={`${meta.className} shrink-0 flex items-center gap-1.5`}
                            >
                              <meta.Icon className="w-3.5 h-3.5" />
                              {meta.label}
                            </Badge>
                          </div>
                          {typeof c.confidence === 'number' && (
                            <p className="text-zinc-400 text-xs">
                              Confianza: {(c.confidence * 100).toFixed(0)}%
                            </p>
                          )}
                          {c.evidence && c.evidence.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-zinc-400 text-xs font-semibold uppercase tracking-wide">
                                Evidencia
                              </p>
                              {c.evidence.map((ev, j) => (
                                <div
                                  key={j}
                                  className="bg-zinc-950/70 border border-white/5 rounded p-3 text-xs"
                                >
                                  <p className="text-cyan-300 font-medium">{ev.source}</p>
                                  {ev.snippet && <p className="text-zinc-300 mt-1">{ev.snippet}</p>}
                                  {ev.url && (
                                    <a
                                      href={ev.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-zinc-500 hover:text-cyan-300 break-all"
                                    >
                                      {ev.url}
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          {c.notes && c.notes.length > 0 && (
                            <ul className="text-zinc-400 text-xs space-y-1">
                              {c.notes.map((n, j) => (
                                <li key={j}>• {n}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="h-[380px] flex flex-col items-center justify-center text-center text-zinc-500 gap-3">
                    <ShieldCheck className="w-10 h-10 text-zinc-600" />
                    <p className="text-sm max-w-sm">
                      Sin resultados todavía. Escribí un dato verificable (una estadística, una
                      fecha, una cifra) y tocá &quot;Verificar claims&quot;.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* curl */}
          <Card className="mt-8 bg-zinc-950 border-white/10">
            <CardHeader>
              <CardTitle className="text-white text-lg flex items-center gap-2">
                <Code2 className="w-5 h-5 text-cyan-300" />
                Integración por curl
              </CardTitle>
              <CardDescription className="text-zinc-400">
                Endpoint:{' '}
                <code className="text-cyan-300">POST {FACTCHECK_BASE_URL}/api/v1/factcheck</code> ·
                Auth: <code className="text-cyan-300">x-api-key</code> o{' '}
                <code className="text-cyan-300">Authorization: Bearer</code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="bg-black/60 border border-white/10 rounded-lg p-4 text-xs text-zinc-200 overflow-x-auto">
                {CURL_EXAMPLE}
              </pre>
              <p className="text-zinc-500 text-xs mt-3">
                Body alternativo:{' '}
                <code className="text-zinc-300">
                  {'{"claims":["..."],"country":"uy","mode":"fast"}'}
                </code>{' '}
                para saltear la extracción. Billing:{' '}
                <code className="text-zinc-300">
                  POST /api/v1/factcheck/billing/checkout {'{'}"plan":"pro"{'}'}
                </code>{' '}
                → <code className="text-zinc-300">checkout_url</code> de Mercado Pago.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ================= CLAIMREVIEW + BENCHMARK ================= */}
      <section className={`${SPACING.section} bg-[#09090b]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="grid lg:grid-cols-2 gap-10 items-start">
            <div>
              <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                ClaimReview / SEO
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                Tus verificaciones, visibles en Google
              </h2>
              <p className="mt-4 text-zinc-300 font-light leading-relaxed">
                Cada respuesta incluye un bloque{' '}
                <code className="text-cyan-300">claim_review[]</code> con JSON-LD{' '}
                <strong>schema.org ClaimReview</strong>. Lo embevés directo en el{' '}
                <code className="text-cyan-300">&lt;head&gt;</code> de tu artículo y los motores de
                búsqueda pueden mostrar tu veredicto como fact check en los resultados.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  'Esquema estándar: mismo formato que usan los fact checkers grandes',
                  'ratingValue 1-4 mapeado desde el veredicto de la API',
                  'author y datePublished automáticos para cada revisión',
                  'Ideal para portales de noticias, blogs y reportes verificados',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-zinc-200 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
                Alcance y límites
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                Cada verificación depende de la evidencia disponible
              </h2>
              <p className="mt-4 text-zinc-300 font-light leading-relaxed">
                Las fuentes y la cobertura varían según el tema y el país. El sistema puede
                abstenerse cuando no encuentra evidencia suficiente. No publicamos un porcentaje
                universal de precisión ni presentamos una muestra interna como garantía de
                resultados.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust + Social proof (convención de landings verticales) */}
      <TrustBuilders segment="enterprise" />
      <SocialProofReal segment="enterprise" />

      {/* ================= CTA FINAL ================= */}
      <section className={`bg-zinc-900 ${heroGradient} text-white ${SPACING.sectionCompact}`}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">Dejá de publicar datos sin verificar</h2>
          <p className="text-xl text-white/85 mb-8 font-light">
            Probá la demo gratis, integrá la API en minutos y sumá ClaimReview a tu SEO.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#demo"
              className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 transition-colors"
            >
              Probar gratis
            </a>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center gap-2 bg-transparent border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 transition-colors"
            >
              Hablar con el equipo
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-800/60 bg-zinc-950/60 px-6 py-10">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="text-lg font-semibold text-zinc-200">Descargo de responsabilidad</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-500">
            El fact-checking asistido por IA es una herramienta de apoyo: puede equivocarse, omitir
            contexto o quedar desactualizado. No reemplaza verificación humana, criterio editorial
            ni asesoramiento profesional (legal, médico, financiero). Toda afirmación marcada como
            verificada incluye fuentes y fecha de verificación para que puedas auditarla. Al usar el
            servicio aceptás los{' '}
            <Link href="/legal/terms-of-service" className="text-emerald-400 hover:underline">
              términos de servicio
            </Link>{' '}
            y el{' '}
            <Link href="/legal/risk-disclosure" className="text-emerald-400 hover:underline">
              descargo de riesgos
            </Link>
            .
          </p>
        </div>
      </section>

      <FooterPremium segment="enterprise" />
    </main>
  );
}
