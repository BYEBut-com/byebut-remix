'use client';

/**
 * EsgCalculatorSection — Calculadora de Impacto ESG Interactiva
 *
 * Conectada al Rust Sidecar: POST /api/landing/esg-calculator
 * Cálculo en tiempo real: CO₂ evitado + ahorro USD + árboles + score ESG
 * Segmentos: enterprise | education | families
 * Regiones: latam | eu | na
 *
 * Propósito: Convertir leads B2B en la landing mostrando su impacto potencial inmediato.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Leaf,
  TrendingUp,
  DollarSign,
  TreePine,
  Zap,
  ChevronRight,
  BarChart3,
  Building2,
  GraduationCap,
  Home,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface EsgCalculatorResult {
  co2_kg_per_month: number;
  co2_tonnes_per_year: number;
  kwh_saved_per_month: number;
  equivalent_trees: number;
  equivalent_homes_hours: number;
  productivity_savings_usd_per_month: number;
  annual_roi_usd: number;
  esg_score_estimate: number;
  methodology: string;
  calculated_at: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:3002' : undefined)
)?.replace(/\/$/, '');

const SEGMENTS = [
  { id: 'enterprise', label: 'Empresa / Startup', icon: Building2 },
  { id: 'education', label: 'Colegio / Universidad', icon: GraduationCap },
  { id: 'families', label: 'Familias / Hogares', icon: Home },
] as const;

const REGIONS = [
  { id: 'latam', label: 'LATAM' },
  { id: 'eu', label: 'Europa' },
  { id: 'na', label: 'Norteamérica' },
] as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatNum(n: number, decimals = 0) {
  return n.toLocaleString('es-AR', { maximumFractionDigits: decimals });
}

function formatUSD(n: number) {
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

// ─── Animated number ─────────────────────────────────────────────────────────

function AnimatedValue({
  value,
  suffix = '',
  decimals = 0,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
}) {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);

  useEffect(() => {
    const start = prev.current;
    const end = value;
    const duration = 600;
    const startTime = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + (end - start) * eased);
      if (progress < 1) requestAnimationFrame(tick);
      else prev.current = end;
    };
    requestAnimationFrame(tick);
  }, [value]);

  return (
    <span className="tabular-nums">
      {formatNum(display, decimals)}
      {suffix}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function EsgCalculatorSection() {
  const [employees, setEmployees] = useState(100);
  const [segment, setSegment] = useState<string>('enterprise');
  const [region, setRegion] = useState<string>('latam');
  const [result, setResult] = useState<EsgCalculatorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [calculationError, setCalculationError] = useState(false);
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const calculate = useCallback(
    async (requestId: number) => {
      setLoading(true);
      setCalculationError(false);
      try {
        if (!API_URL) throw new Error('Backend URL is not configured');
        const res = await fetch(`${API_URL}/api/v1/landing/esg-calculator`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employees,
            segment,
            region,
            hours_per_day: 1.5,
            laptop_fraction: 0.6,
          }),
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const nextResult = (await res.json()) as EsgCalculatorResult;
        if (requestId === requestIdRef.current) setResult(nextResult);
      } catch {
        if (requestId === requestIdRef.current) {
          setResult(null);
          setCalculationError(true);
        }
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [employees, segment, region]
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setCalculationError(false);
    setResult(null);
    debounceRef.current = setTimeout(() => calculate(requestId), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (requestIdRef.current === requestId) requestIdRef.current++;
    };
  }, [calculate]);

  const scoreColor = !result
    ? '#10B981'
    : result.esg_score_estimate >= 80
      ? '#10B981'
      : result.esg_score_estimate >= 60
        ? '#C9A227'
        : '#f59e0b';

  return (
    <section
      ref={sectionRef}
      id="calculadora-esg"
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] to-[#111820] py-20 sm:py-24"
    >
      {/* Background glows */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-[5%] top-1/4 h-[400px] w-[400px] rounded-full bg-[#10B981]/6 blur-[150px]" />
        <div className="absolute right-[5%] bottom-1/4 h-[350px] w-[350px] rounded-full bg-[#C9A227]/5 blur-[120px]" />
      </div>

      <div
        className={`relative mx-auto max-w-5xl px-4 sm:px-6 transition-all duration-700 ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'
        }`}
      >
        {/* Header */}
        <div className="mb-12 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-5 py-2">
            <BarChart3 className="h-4 w-4 text-[#10B981]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#10B981]">
              Calculadora de Impacto ESG
            </span>
          </div>
          <h2
            className="mb-4 text-3xl font-bold text-white sm:text-4xl md:text-5xl"
            style={{ letterSpacing: '-0.02em' }}
          >
            ¿Cuánto impacto puede tener <span className="text-[#10B981]">tu organización?</span>
          </h2>
          <p className="mx-auto max-w-2xl text-base text-white/60 sm:text-lg">
            Estimamos energía, CO₂ y productividad a partir de los parámetros seleccionados. No son
            una medición auditada ni una garantía de ahorro.
          </p>
        </div>

        {/* Calculator card */}
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-10 backdrop-blur-xl">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
            {/* LEFT: Controls */}
            <div className="flex flex-col gap-6">
              {/* Segment */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/50">
                  Tu segmento
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {SEGMENTS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSegment(s.id)}
                      className={`rounded-xl border px-3 py-3 text-center text-xs font-medium transition-all duration-200 ${
                        segment === s.id
                          ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
                          : 'border-white/10 bg-white/5 text-white/60 hover:border-white/20 hover:text-white/80'
                      }`}
                    >
                      <div className="mb-1 flex justify-center">
                        <s.icon className="h-5 w-5" />
                      </div>
                      <span className="leading-tight">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Region */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/50">
                  Región
                </p>
                <div className="flex gap-2">
                  {REGIONS.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setRegion(r.id)}
                      className={`flex-1 rounded-lg border py-2 text-xs font-semibold transition-all duration-200 ${
                        region === r.id
                          ? 'border-[#C9A227]/50 bg-[#C9A227]/10 text-[#C9A227]'
                          : 'border-white/10 bg-white/5 text-white/50 hover:border-white/20 hover:text-white/70'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Slider */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/50">
                    {segment === 'families' ? 'Hogares' : 'Empleados / Alumnos'}
                  </p>
                  <span
                    className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-1 text-lg font-bold tabular-nums text-[#10B981]"
                    aria-live="polite"
                  >
                    {formatNum(employees)}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={5000}
                  step={10}
                  value={employees}
                  onChange={(e) => setEmployees(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#10B981]"
                  aria-label="Número de empleados o usuarios"
                />
                <div className="mt-1.5 flex justify-between text-[10px] text-white/30">
                  <span>10</span>
                  <span>500</span>
                  <span>1,000</span>
                  <span>5,000</span>
                </div>
              </div>

              {loading && (
                <div className="flex items-center gap-2 text-xs text-white/40">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#10B981]" />
                  Calculando impacto…
                </div>
              )}
            </div>

            {/* RIGHT: Results */}
            <div className="flex flex-col gap-4">
              {result ? (
                <>
                  {/* ESG Score ring */}
                  <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <div className="relative flex h-20 w-20 flex-shrink-0 items-center justify-center">
                      <svg className="absolute inset-0" viewBox="0 0 80 80" aria-hidden="true">
                        <circle
                          cx="40"
                          cy="40"
                          r="35"
                          fill="none"
                          stroke="white"
                          strokeOpacity="0.08"
                          strokeWidth="8"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="35"
                          fill="none"
                          stroke={scoreColor}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 35}`}
                          strokeDashoffset={`${2 * Math.PI * 35 * (1 - result.esg_score_estimate / 100)}`}
                          transform="rotate(-90 40 40)"
                          style={{ transition: 'stroke-dashoffset 0.6s ease-out' }}
                        />
                      </svg>
                      <span className="text-xl font-bold text-white">
                        <AnimatedValue value={result.esg_score_estimate} />
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-white/40">
                        Puntuación ESG Estimada
                      </p>
                      <p className="text-2xl font-bold" style={{ color: scoreColor }}>
                        {result.esg_score_estimate >= 80
                          ? 'Excelente'
                          : result.esg_score_estimate >= 60
                            ? 'Bueno'
                            : 'En progreso'}
                      </p>
                      <p className="mt-0.5 text-xs text-white/40">
                        CO₂ + productividad + gobernanza
                      </p>
                    </div>
                  </div>

                  {/* Metrics grid */}
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      {
                        Icon: Leaf,
                        label: 'CO₂ estimado/mes',
                        value: (
                          <AnimatedValue
                            value={result.co2_kg_per_month}
                            suffix=" kg"
                            decimals={0}
                          />
                        ),
                        sub: `${result.co2_tonnes_per_year} t/año`,
                        color: '#10B981',
                      },
                      {
                        Icon: TreePine,
                        label: 'Árboles equivalentes/año',
                        value: <AnimatedValue value={result.equivalent_trees} />,
                        sub: 'equivalencia estimada',
                        color: '#22c55e',
                      },
                      {
                        Icon: DollarSign,
                        label: 'Productividad estimada',
                        value: formatUSD(result.productivity_savings_usd_per_month),
                        sub: 'por mes',
                        color: '#C9A227',
                      },
                      {
                        Icon: TrendingUp,
                        label: 'ROI anual estimado',
                        value: formatUSD(result.annual_roi_usd),
                        sub: 'total',
                        color: '#f59e0b',
                      },
                    ].map((m, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-white/8 bg-white/[0.03] p-4 transition-all duration-200 hover:border-white/15 hover:bg-white/[0.05]"
                      >
                        <div
                          className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg"
                          style={{ backgroundColor: `${m.color}1a` }}
                        >
                          <m.Icon className="h-4 w-4" style={{ color: m.color }} />
                        </div>
                        <p className="text-xs text-white/40">{m.label}</p>
                        <p className="mt-1 text-xl font-bold text-white">{m.value}</p>
                        <p className="text-[10px] text-white/30">{m.sub}</p>
                      </div>
                    ))}
                  </div>

                  {/* kWh */}
                  <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <Zap className="h-4 w-4 flex-shrink-0 text-[#C9A227]" />
                    <div className="flex flex-1 justify-between text-xs">
                      <span className="text-white/50">kWh ahorrados/mes</span>
                      <span className="font-semibold text-white">
                        <AnimatedValue
                          value={result.kwh_saved_per_month}
                          suffix=" kWh"
                          decimals={0}
                        />
                      </span>
                    </div>
                  </div>

                  {/* CTA */}
                  <a
                    href="/contact?type=enterprise&from=esg-calculator"
                    className="group flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-4 text-base font-semibold text-white transition-all duration-300 hover:bg-[#059669] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#10B981]/25"
                  >
                    Obtener mi reporte ESG completo
                    <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                  </a>

                  <p className="text-center text-[10px] text-white/35">
                    Estimación orientativa según región, mezcla de dispositivos y supuestos del
                    segmento.
                  </p>
                </>
              ) : (
                <div className="flex h-full min-h-[300px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/40">
                  {calculationError
                    ? 'La calculadora Rust no está disponible ahora. Inténtalo de nuevo en unos minutos.'
                    : 'Ajusta el número de empleados para calcular el impacto con Rust Sidecar.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
