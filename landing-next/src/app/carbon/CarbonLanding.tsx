'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Leaf,
  FileBarChart2,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  Globe2,
  Lock,
  RefreshCw,
  TrendingDown,
  Building2,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DATA_PRICING } from '@/lib/pricing';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://api.byebut.com';

const FEATURES = [
  {
    icon: FileBarChart2,
    title: 'Reporte Scope 1/2/3 por organización',
    desc: 'Inventario de emisiones agregado por organización con factores de emisión trazables (fuente y metodología por fila). Dual reporting Scope 2: location-based vs market-based con RECs/GO.',
  },
  {
    icon: ShieldCheck,
    title: 'ESRS E1 / CSRD-ready',
    desc: 'Export estilo ESRS E1 Climate Change con coverage honesto y data_quality explícito. Pensado para reportes de sostenibilidad obligatorios en la UE.',
  },
  {
    icon: KeyRound,
    title: 'API keys por organización',
    desc: 'Claves bb_* con scope a tu org, quota mensual configurable y contadores de uso. La clave cruda se muestra una sola vez.',
  },
  {
    icon: Lock,
    title: 'Atestación criptográfica',
    desc: 'Snapshot del inventario → SHA-256 → anclaje en blockchain. Trazabilidad verificable de qué se reportó y cuándo.',
  },
  {
    icon: Database,
    desc: 'Importación CSV de actividades con errores por línea, catálogo público de factores de emisión y forecast honesto sobre tu serie real.',
    title: 'Actividades e inventario real',
  },
  {
    icon: Globe2,
    title: 'Para ERP, consultoras y reguladores',
    desc: 'Un endpoint REST con X-API-Key devuelve el reporte agregado de tu organización. Integración en minutos, sin dashboards.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Creá tu organización',
    desc: 'Desde el dashboard, registrá tu org y cargá actividades (diésel, electricidad, vuelos, compras) o importá CSV.',
  },
  {
    n: '2',
    title: 'Emití tu API key',
    desc: 'Generá una clave bb_* con quota mensual desde la configuración de tu organización. Se muestra una sola vez.',
  },
  {
    n: '3',
    title: 'Consultá el reporte',
    desc: 'GET /api/public/v1/carbon/report con header X-API-Key. Recibí scopes, intensidad y provenance en JSON.',
  },
];

const CURL_EXAMPLE = `curl -H "X-API-Key: bb_tu_clave" \\
  "${API_BASE}/api/public/v1/carbon/report?period_start=2026-01-01&period_end=2026-12-31"`;

const FAQS = [
  {
    q: '¿Esto reemplaza una verificación ISO 14064?',
    a: 'No. La atestación es self-attestation criptográfica (accredited:false). Es la base de MRV propio; la verificación por tercero ISO 14065 es el siguiente paso del roadmap.',
  },
  {
    q: '¿Qué scopes cubre?',
    a: 'Scope 1 (combustibles propios), Scope 2 (energía comprada, con dual reporting location/market vía RECs) y Scope 3 (vuelos, commuting, compras, nube, residuos) vía actividades manuales/CSV.',
  },
  {
    q: '¿Cómo se factura?',
    a: `Suscripción mensual de Carbon API: USD ${DATA_PRICING.apiAccess.monthlyFeeUSD}/mes con ${(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls incluidas y USD ${DATA_PRICING.apiAccess.overagePerCallUSD} por call extra. El uso se mide por API key en tiempo real.`,
  },
];

interface CbamSector {
  id: string;
  label: string;
  unit: 't' | 'mwh';
  unit_label: string;
  min_qty: number;
  max_qty: number;
  step_qty: number;
  default_qty: number;
}

interface CbamResult {
  sector_label: string;
  quantity: number;
  quantity_unit: string;
  clean_energy_pct: number;
  intensity_tco2e_per_unit: number;
  gross_tco2e: number;
  net_tco2e: number;
  cbam_cost_eur: number;
  cbam_cost_usd: number;
  cbam_cost_usd_per_unit: number;
}

const DEMO_API = `${API_BASE}/api/v1/carbon/demo`;

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString('es-UY', { maximumFractionDigits: 1 })}M`;
  if (Math.abs(n) >= 10_000)
    return `${(n / 1_000).toLocaleString('es-UY', { maximumFractionDigits: 0 })}k`;
  return n.toLocaleString('es-UY', { maximumFractionDigits: 0 });
}

function CbamDemo() {
  const [sectors, setSectors] = useState<CbamSector[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sectorId, setSectorId] = useState('steel');
  const [quantity, setQuantity] = useState(30000);
  const [cleanPct, setCleanPct] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CbamResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${DEMO_API}/options`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.sectors)) {
          setSectors(d.sectors);
          const steel = d.sectors.find((s: CbamSector) => s.id === 'steel') ?? d.sectors[0];
          if (steel) {
            setSectorId(steel.id);
            setQuantity(steel.default_qty);
          }
        } else {
          setLoadError('No se pudo cargar la calculadora.');
        }
      })
      .catch(() => setLoadError('No se pudo cargar la calculadora.'));
  }, []);

  const sector = sectors?.find((s) => s.id === sectorId) ?? sectors?.[0];

  const runCalc = useCallback(async () => {
    if (!sector) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${DEMO_API}/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sector: sector.id, quantity, clean_energy_pct: cleanPct }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setResult(data as CbamResult);
      } else {
        setError(data?.message ?? `Error ${res.status}`);
      }
    } catch {
      setError('No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, [sector, quantity, cleanPct]);

  if (!sectors) {
    return (
      <Card className="bg-white/5 border-white/10">
        <CardContent className="pt-6 text-center text-white/50 text-sm">
          {loadError ?? 'Cargando calculadora…'}
        </CardContent>
      </Card>
    );
  }

  const selectCls =
    'w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none';

  return (
    <Card className="bg-white/5 border-white/10 overflow-hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Leaf className="w-5 h-5 text-emerald-400" /> Calculadora CBAM — ¿cuánto te cuesta el
          carbono?
        </CardTitle>
        <CardDescription className="text-white/60">
          La UE cobra aranceles de carbono a las importaciones. Poné tu producción y mirá la
          proyección — con energía limpia el número baja.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-white/50 block mb-1">Sector CBAM</label>
            <select
              className={selectCls}
              value={sectorId}
              onChange={(e) => {
                const s = sectors.find((x) => x.id === e.target.value);
                setSectorId(e.target.value);
                if (s) setQuantity(s.default_qty);
                setResult(null);
              }}
            >
              {sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-white/50 block mb-1">
              Producción anual ({sector?.unit_label ?? 't'})
            </label>
            <input
              type="number"
              min={sector?.min_qty}
              max={sector?.max_qty}
              step={sector?.step_qty}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className={selectCls}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-white/60">Energía limpia en tu proceso (%)</span>
            <span className="text-emerald-300 font-mono font-semibold">{cleanPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={cleanPct}
            onChange={(e) => setCleanPct(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
          <p className="text-[11px] text-white/40 mt-1">
            Cada punto de energía limpia reduce las emisiones embebidas — y el arancel que pagás.
          </p>
        </div>

        <Button
          onClick={runCalc}
          disabled={loading || !sector}
          className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold"
        >
          {loading ? 'Calculando…' : 'Calcular costo de carbono'}
        </Button>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {result && (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-4">
            <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wide">
              {result.sector_label} — {fmtNum(result.quantity)} {result.quantity_unit}/año
              exportados a la UE
            </p>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-black/30 border border-white/10 p-3">
                <p className="text-xs text-white/50">Emisiones embebidas</p>
                <p className="text-2xl font-bold text-white">{fmtNum(result.net_tco2e)} tCO₂e</p>
                <p className="text-[11px] text-white/40">
                  bruto {fmtNum(result.gross_tco2e)} · intensidad {result.intensity_tco2e_per_unit}{' '}
                  tCO₂e/{result.quantity_unit === 'MWh' ? 'MWh' : 't'}
                </p>
              </div>
              <div className="rounded-lg bg-black/30 border border-white/10 p-3">
                <p className="text-xs text-white/50">Costo CBAM estimado</p>
                <p className="text-2xl font-bold text-amber-300">
                  USD {fmtNum(result.cbam_cost_usd)}
                </p>
                <p className="text-[11px] text-white/40">
                  al año · EUR {fmtNum(result.cbam_cost_eur)}
                </p>
              </div>
              <div className="rounded-lg bg-black/30 border border-white/10 p-3">
                <p className="text-xs text-white/50">Por unidad exportada</p>
                <p className="text-2xl font-bold text-white">
                  USD{' '}
                  {result.cbam_cost_usd_per_unit.toLocaleString('es-UY', {
                    maximumFractionDigits: 2,
                  })}
                </p>
                <p className="text-[11px] text-white/40">por {result.quantity_unit}</p>
              </div>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Estimación referencial con factores públicos de intensidad y precio EU ETS de
              referencia (EUR 85/tCO₂e). No es declaración CBAM ni verificación — para datos
              auditables por producto existe el inventario Scope 1/2/3 con atestación.
            </p>
          </div>
        )}

        <p className="text-xs text-white/40">
          Calculadora limitada a 30 consultas por hora. El producto completo mide tu huella real con
          factores trazables —{' '}
          <Link href="/signup?type=enterprise" className="text-emerald-400 hover:underline">
            creá tu cuenta
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
}

export default function CarbonLanding() {
  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      <HeaderSegmentedTheme />

      {/* Hero */}
      <section className={`relative overflow-hidden ${SPACING.section}`}>
        <div className={`absolute inset-0 opacity-30 bg-zinc-900 ${GRADIENTS.esg.hero}`} />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <Badge className="mb-6 bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
            Carbon API · B2B
          </Badge>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
            Tu huella de carbono,
            <br />
            <span className="text-emerald-400">por API y con evidencia</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/75 max-w-3xl mx-auto font-light">
            Inventario Scope 1/2/3 por organización, reportes ESRS E1 listos para CSRD y
            atestaciones criptográficas con anclaje blockchain. Una API key y un GET.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <a href="#cbam-demo">
              <Button
                size="lg"
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
              >
                <Leaf className="w-5 h-5 mr-2" /> Simular huella / CBAM
              </Button>
            </a>
            <Link href="/developers">
              <Button
                size="lg"
                variant="outline"
                className="border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/10"
              >
                <Code2 className="w-5 h-5 mr-2" /> Ver documentación API
              </Button>
            </Link>
            <Link href="/signup?type=enterprise">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10"
              >
                Crear cuenta <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Funciones */}
      <section className={`relative py-20 bg-[#09090b] ${SPACING.section}`}>
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Plataforma de medición
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight uppercase leading-[1.1]">
              MRV real, no offsets de mentira
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              Measurement-Reporting-Verification: cada kilo de CO₂e tiene su factor de emisión, su
              fuente y su fecha. Nada se estima sin declarar.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <f.icon className="w-8 h-8 text-emerald-400 mb-3" />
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

      {/* Calculadora CBAM */}
      <section id="cbam-demo" className={`py-20 ${SPACING.section}`}>
        <div className="max-w-4xl mx-auto px-6">
          <div className="text-center mb-10">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              El costo de exportar a Europa
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              CBAM ya está acá. Calculá tu exposición.
            </h2>
            <p className="mt-4 text-white/70 font-light">
              Cemento, acero, aluminio, fertilizantes, hidrógeno y electricidad exportados a la UE
              pagan arancel de carbono. Mirá el número antes de que te lo cobren.
            </p>
          </div>
          <div className="mb-6 grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-white/80">
              <span className="text-emerald-400 font-semibold">1. Elegí sector y origen:</span>{' '}
              definí el tipo de actividad o importación.
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-white/80">
              <span className="text-emerald-400 font-semibold">2. Cargá volumen:</span> toneladas o
              consumo para aplicar factores trazables.
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-white/80">
              <span className="text-emerald-400 font-semibold">3. Auditá el cálculo:</span>{' '}
              intensidad, exposición CBAM y metodología.
            </div>
          </div>
          <CbamDemo />
        </div>
      </section>

      {/* How it works */}
      <section className={`py-20 ${SPACING.section}`}>
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-center mb-14">
            De la actividad al reporte en 3 pasos
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((s) => (
              <div key={s.n} className="text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5">
                  <span className="text-2xl font-bold text-emerald-400">{s.n}</span>
                </div>
                <h3 className="text-xl font-bold mb-3">{s.title}</h3>
                <p className="text-white/65 font-light leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* API example */}
      <section className="py-20 bg-[#09090b]">
        <div className="max-w-4xl mx-auto px-6">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Una llamada. Todo el reporte.
            </h2>
            <p className="mt-4 text-white/70 font-light">
              Scope 1/2/3 agregado, intensidad, provenance de factores y período — en JSON.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/60 p-6 overflow-x-auto">
            <pre className="text-sm text-emerald-300 font-mono whitespace-pre">{CURL_EXAMPLE}</pre>
          </div>
          <div className="mt-8 grid sm:grid-cols-3 gap-4 text-center">
            {[
              { icon: CheckCircle2, text: 'Scopes gross por categoría' },
              { icon: TrendingDown, text: 'Intensity y avoided separados' },
              { icon: RefreshCw, text: 'Forecast sobre serie real' },
            ].map((i) => (
              <div
                key={i.text}
                className="flex items-center justify-center gap-2 text-white/70 text-sm"
              >
                <i.icon className="w-4 h-4 text-emerald-400" /> {i.text}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Planes */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-6">
          <Card className="bg-zinc-900 from-emerald-500/10 to-emerald-500/5 border-emerald-500/20">
            <CardHeader className="text-center">
              <Badge className="mx-auto mb-3 bg-emerald-500/10 text-emerald-300 border-emerald-500/30 w-fit">
                Carbon API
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
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> Reporte
                  Scope 1/2/3 con provenance
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> ESRS E1 /
                  CSRD-ready
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> API keys con
                  quota y contadores
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> Atestación
                  con anclaje blockchain
                </li>
              </ul>
              <Link href="/developers">
                <Button
                  size="lg"
                  className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
                >
                  <Building2 className="w-5 h-5 mr-2" /> Empezar con la API
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-[#09090b]">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-bold tracking-tight text-center mb-12">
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
          <Leaf className="w-12 h-12 text-emerald-400 mx-auto mb-6" />
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Reportá tu huella con evidencia.
          </h2>
          <p className="mt-4 text-white/70 font-light">
            CSRD llega para las empresas europeas. Llegá con datos trazables.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/developers">
              <Button
                size="lg"
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
              >
                Documentación API <ArrowRight className="w-5 h-5 ml-2" />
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
