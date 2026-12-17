'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  MonitorSmartphone,
  Zap,
  DollarSign,
  Leaf,
  TrendingUp,
  Clock,
  Check,
  Link2,
  ArrowRight,
  Building2,
  AlertTriangle,
} from 'lucide-react';

type Industry = 'casino' | 'hotel' | 'dooh' | 'corporate' | 'school';

const INDUSTRIES: { value: Industry; label: string; defaultIdleHours: number }[] = [
  { value: 'casino', label: 'Salas de entretenimiento', defaultIdleHours: 6 },
  { value: 'hotel', label: 'Hotel', defaultIdleHours: 4 },
  { value: 'dooh', label: 'DOOH / Cartelería digital', defaultIdleHours: 8 },
  { value: 'corporate', label: 'Corporativo', defaultIdleHours: 3 },
  { value: 'school', label: 'Escuela', defaultIdleHours: 2 },
];

interface RoiResult {
  totalScreens: number;
  industry: string;
  annualEnergySavedKWh: number;
  annualCustomerElectricitySavingsUSD: number;
  annualHardwareLifespanSavingsUSD: number;
  totalCustomerAnnualBenefitUSD: number;
  annualCO2AvoidedTons: number;
  equivalentTreesPlanted: number;
  byebutAnnualRevenueUSD: number;
  customerNetAnnualProfitUSD: number;
  customerROI: number;
}

const fmtUSD = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' }).format(n);
const fmtNum = (n: number) => new Intl.NumberFormat('es-AR').format(Math.round(n));

export function RoiSimulator() {
  const searchParams = useSearchParams();

  const nombre = searchParams.get('nombre') || '';
  const [screens, setScreens] = useState<number>(Number(searchParams.get('screens')) || 100);
  const [industry, setIndustry] = useState<Industry>(() => {
    const v = searchParams.get('industry') as Industry | null;
    return v && INDUSTRIES.some((i) => i.value === v) ? v : 'casino';
  });
  const [tarifa, setTarifa] = useState<number>(Number(searchParams.get('tarifa')) || 0.18);
  const [horas, setHoras] = useState<number>(() => {
    const v = Number(searchParams.get('horas'));
    if (v > 0) return v;
    const ind = searchParams.get('industry') as Industry | null;
    return INDUSTRIES.find((i) => i.value === ind)?.defaultIdleHours ?? 6;
  });
  const [precio, setPrecio] = useState<string>(searchParams.get('precio') || '');
  const [result, setResult] = useState<RoiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const calculate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const precioNum = precio.trim() === '' ? undefined : Number(precio);
      const billingModel = precioNum
        ? 'saas_per_screen'
        : industry === 'casino'
          ? 'gain_share_50_percent'
          : 'saas_per_screen';
      const res = await fetch('/api/v1/smart-tv/commercial-roi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenCount: Math.max(1, Math.round(screens)),
          idleHoursPerDay: Math.min(Math.max(horas, 1), 24),
          electricityTariffKWhUSD: tarifa,
          industry,
          billingModel,
          pricePerScreenMonthlyUSD: precioNum,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'No se pudo calcular el ROI');
      }
      setResult(data.data as RoiResult);
    } catch (e: any) {
      setError(e?.message || 'Error calculando. Probá de nuevo.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [screens, industry, tarifa, horas, precio]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void calculate();
    }, 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [calculate]);

  const handleIndustryChange = (value: Industry) => {
    setIndustry(value);
    setHoras(INDUSTRIES.find((i) => i.value === value)?.defaultIdleHours ?? 4);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard no disponible (permisos/contexto) — fallback honesto
      setCopied(false);
    }
  };

  const paybackMonths = (() => {
    if (!result) return null;
    const monthlyNet = result.customerNetAnnualProfitUSD / 12;
    if (monthlyNet <= 0) return null;
    const months = result.byebutAnnualRevenueUSD / monthlyNet;
    return Number.isFinite(months) && months > 0 ? Math.max(1, Math.round(months)) : null;
  })();

  const inputCls =
    'w-full bg-[#151B2B] border border-zinc-700/60 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500/60 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';
  const labelCls = 'block text-xs font-medium text-zinc-400 mb-1.5 uppercase tracking-wide';

  return (
    <section className="max-w-6xl mx-auto px-5 py-12 md:py-20">
      {/* Titular personalizado para outbound */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold px-3 py-1.5 rounded-full mb-5">
          <MonitorSmartphone className="w-3.5 h-3.5" />
          Simulador de ahorro energético — Pantallas comerciales
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white mb-4">
          {nombre
            ? `${nombre}: esto es lo que ${fmtNum(screens)} pantallas le ahorrarían`
            : `Esto es lo que ${fmtNum(screens)} pantallas le ahorrarían a tu operación`}
        </h1>
        <p className="text-zinc-400 max-w-2xl mx-auto text-sm md:text-base">
          Calculadora de ROI (retorno de inversión) para flotas de pantallas en idle. Los números se
          recalculan solos cuando tocás el formulario — y podés copiar este link para mandárselo a
          tu prospecto con sus números ya cargados.
        </p>
      </div>

      <div className="grid lg:grid-cols-5 gap-6 items-start">
        {/* Formulario */}
        <div className="lg:col-span-2 bg-[#111827] border border-zinc-800 rounded-2xl p-6">
          <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-400" />
            Tus números
          </h2>

          <div className="mb-5">
            <p className="text-xs text-zinc-400 mb-2">Escenarios rápidos de onboarding:</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: 'Sala (150)',
                  screens: 150,
                  industry: 'casino' as Industry,
                  tarifa: 0.18,
                  horas: 6,
                },
                {
                  label: 'Hotel (80)',
                  screens: 80,
                  industry: 'hotel' as Industry,
                  tarifa: 0.21,
                  horas: 4,
                },
                {
                  label: 'DOOH (300)',
                  screens: 300,
                  industry: 'dooh' as Industry,
                  tarifa: 0.16,
                  horas: 8,
                },
                {
                  label: 'Corp (200)',
                  screens: 200,
                  industry: 'corporate' as Industry,
                  tarifa: 0.15,
                  horas: 3,
                },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setScreens(p.screens);
                    setIndustry(p.industry);
                    setTarifa(p.tarifa);
                    setHoras(p.horas);
                  }}
                  className="px-2.5 py-1 rounded-md text-xs bg-white/5 hover:bg-emerald-500/20 border border-zinc-700 hover:border-emerald-500/40 text-zinc-200 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelCls} htmlFor="roi-screens">
                Pantallas
              </label>
              <input
                id="roi-screens"
                type="number"
                min={1}
                className={inputCls}
                value={screens}
                onChange={(e) => setScreens(Number(e.target.value) || 1)}
              />
            </div>

            <div>
              <label className={labelCls} htmlFor="roi-industry">
                Industria
              </label>
              <select
                id="roi-industry"
                className={inputCls}
                value={industry}
                onChange={(e) => handleIndustryChange(e.target.value as Industry)}
              >
                {INDUSTRIES.map((i) => (
                  <option key={i.value} value={i.value} className="bg-[#151B2B]">
                    {i.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="roi-tarifa">
                  Tarifa (USD/kWh)
                </label>
                <input
                  id="roi-tarifa"
                  type="number"
                  step="0.01"
                  min={0}
                  className={inputCls}
                  value={tarifa}
                  onChange={(e) => setTarifa(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="roi-horas">
                  Horas idle/día
                </label>
                <input
                  id="roi-horas"
                  type="number"
                  step="0.5"
                  min={1}
                  max={24}
                  className={inputCls}
                  value={horas}
                  onChange={(e) => setHoras(Number(e.target.value) || 1)}
                />
              </div>
            </div>

            <div>
              <label className={labelCls} htmlFor="roi-precio">
                Precio por pantalla/mes (opcional)
              </label>
              <input
                id="roi-precio"
                type="number"
                step="0.5"
                min={0}
                placeholder="Automático según industria"
                className={inputCls}
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
              />
              <p className="text-[11px] text-zinc-500 mt-1.5">
                Si lo dejás vacío se usa el modelo default de la industria (SaaS por pantalla o
                gain-share según corresponda).
              </p>
            </div>

            <button
              onClick={copyLink}
              className="w-full flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
              {copied ? '¡Link copiado!' : 'Copiar link personalizado'}
            </button>
            <p className="text-[11px] text-zinc-500 text-center">
              Copia la URL actual con tus parámetros — ideal para mandar por mail o WhatsApp.
            </p>
          </div>
        </div>

        {/* Resultados */}
        <div className="lg:col-span-3 space-y-4">
          {loading && !result && (
            <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-10 text-center text-zinc-400 text-sm">
              Calculando…
            </div>
          )}
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-red-300 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {result && (
            <>
              {/* Cards grandes */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <Zap className="w-4 h-4 text-emerald-400" /> kWh ahorrados/año
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-white">
                    {fmtNum(result.annualEnergySavedKWh)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">energía no consumida en idle</div>
                </div>

                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <DollarSign className="w-4 h-4 text-emerald-400" /> Ahorro total/año
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-emerald-400">
                    {fmtUSD(result.totalCustomerAnnualBenefitUSD)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    {fmtUSD(result.annualCustomerElectricitySavingsUSD)} luz +{' '}
                    {fmtUSD(result.annualHardwareLifespanSavingsUSD)} vida útil
                  </div>
                </div>

                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <Leaf className="w-4 h-4 text-green-400" /> CO₂ evitado/año
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-white">
                    {result.annualCO2AvoidedTons.toFixed(1)} t
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    ≈ {fmtNum(result.equivalentTreesPlanted)} árboles plantados
                  </div>
                </div>

                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <TrendingUp className="w-4 h-4 text-sky-400" /> ROI estimado
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-white">
                    {result.customerROI > 0 ? `${result.customerROI}%` : '—'}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    neto anual sobre costo ByeBut
                  </div>
                </div>

                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <Clock className="w-4 h-4 text-emerald-400" /> Payback estimado
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-white">
                    {paybackMonths ? `~${paybackMonths} meses` : '—'}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    recupero del costo del servicio
                  </div>
                </div>

                <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-5">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
                    <DollarSign className="w-4 h-4 text-zinc-400" /> Costo ByeBut/año
                  </div>
                  <div className="text-2xl md:text-3xl font-bold text-white">
                    {fmtUSD(result.byebutAnnualRevenueUSD)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    {result.customerNetAnnualProfitUSD >= 0
                      ? 'neto positivo para el cliente'
                      : 'revisar pricing'}
                  </div>
                </div>
              </div>

              {/* Comparativa honesta */}
              <div className="bg-zinc-900 from-emerald-500/10 to-sky-500/10 border border-emerald-500/25 rounded-2xl p-6">
                <h3 className="text-white font-semibold mb-2">La diferencia con el resto</h3>
                <p className="text-zinc-300 text-sm leading-relaxed">
                  Samsung AI Energy Mode, Yodeck y otros players te venden{' '}
                  <span className="text-zinc-100 font-medium">el dimming</span>. Nosotros te
                  vendemos{' '}
                  <span className="text-emerald-300 font-medium">
                    la evidencia verificable + el ahorro medido
                  </span>{' '}
                  — cada kWh y cada gramo de CO₂ queda registrado con provenance, no es una promesa
                  de marketing.
                </p>
              </div>

              {/* CTA */}
              <div className="bg-[#111827] border border-zinc-800 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-white font-semibold">¿Lo querés medir de verdad?</h3>
                  <p className="text-zinc-400 text-sm mt-1">
                    Vinculá tus pantallas con el agente PWA y obtené telemetría real de idle, watts
                    y CO₂ — no estimaciones.
                  </p>
                </div>
                <div className="flex gap-3 shrink-0">
                  <Link
                    href="/tv"
                    className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-sm px-5 py-3 rounded-lg transition-colors"
                  >
                    Vincular tus pantallas <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/tv"
                    className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-medium text-sm px-5 py-3 rounded-lg transition-colors"
                  >
                    Ver demo en vivo
                  </Link>
                </div>
              </div>

              {/* Disclaimer honesto */}
              <p className="text-[11px] text-zinc-500 leading-relaxed flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  <strong className="text-zinc-400">Estimación</strong> basada en el spec del
                  protocolo (105W → 55W en idle). La medición real requiere el agente/nativo
                  instalado en cada pantalla — estos números son <em>estimated</em>, no una
                  medición.
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
