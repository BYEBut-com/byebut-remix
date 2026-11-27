'use client';

import { useState, useEffect } from 'react';
import {
  Leaf,
  Award,
  Zap,
  Users,
  Calendar,
  Download,
  RefreshCw,
  TrendingUp,
  DollarSign,
  FileCheck2,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { authenticatedFetch } from '@/lib/api';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface CarbonMetrics {
  total_energy_saved_kwh: number;
  total_co2_saved_tonnes: number;
  total_credits_issued: number;
  active_credits: number;
  device_count: number;
  employee_count: number;
  monetary_value_usd: number;
  productivity_value_usd: number;
  total_value_usd: number;
  carbon_credit_market_value: number;
  carbon_intensity_avg: number;
  // El backend puede devolver null cuando no hay datos suficientes.
  energy_efficiency_score: number | null;
  wellness_score: number | null;
  esg_compliance: boolean;
  certification_level: string;
}

interface ESGScore {
  score: number;
  environmental: number;
  social: number;
  governance: number;
  certification_level: string;
  esg_compliance: boolean;
}

interface CarbonDashboardPayload {
  metrics?: CarbonMetrics;
  esgScore?: ESGScore;
}

export default function CarbonEnterpriseDashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState('month');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [orgResolved, setOrgResolved] = useState(false);

  // Resolver la organización real del usuario — '/organization/default'
  // siempre devolvía 403 y el dashboard caía en modo SIMULADO permanente.
  useEffect(() => {
    let cancelled = false;
    authenticatedFetch('/api/v1/organizations')
      .then(async (res) => {
        if (!res.ok) return null;
        const json = await res.json();
        const orgs = Array.isArray(json?.data) ? json.data : [];
        return orgs[0]?.id ?? null;
      })
      .then((id) => {
        if (cancelled) return;
        setOrgId(id);
        setOrgResolved(true);
      })
      .catch(() => {
        if (!cancelled) setOrgResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Consulta unificada con fallback resiliente Express -> Rust Sidecar
  const { data, loading, error, refetch, source } = useDashboardData<CarbonDashboardPayload | null>(
    {
      expressEndpoint: orgId
        ? `/api/v1/carbon/organization/${orgId}?period=${selectedPeriod}`
        : '/api/v1/carbon/organization/pending-resolution',
      // Sin fallback a /esg/demo: ese endpoint es demo y devolvía datos
      // inventados. Si Express falla, se muestra estado simulado honesto.
      revalidateIntervalMs: 60000,
    }
  );

  // El backend devuelve las métricas PLANAS (no {metrics, esgScore}).
  const payload = data as (CarbonDashboardPayload & Partial<CarbonMetrics>) | null;
  const serverMetrics: CarbonMetrics | null =
    payload?.metrics ??
    (payload && typeof payload.total_energy_saved_kwh === 'number'
      ? (payload as CarbonMetrics)
      : null);
  const serverEsgScore: ESGScore | null = payload?.esgScore ?? null;

  // Sin datos del backend: las métricas de abajo son fallback estático — mostrar como simulado
  const isSimulated = !serverMetrics;

  const FALLBACK_METRICS: CarbonMetrics = {
    total_energy_saved_kwh: 14820,
    total_co2_saved_tonnes: 32.4,
    total_credits_issued: 32,
    active_credits: 28,
    device_count: 142,
    employee_count: 85,
    monetary_value_usd: 3520,
    productivity_value_usd: 8400,
    total_value_usd: 11920,
    carbon_credit_market_value: 45.5,
    carbon_intensity_avg: 12.2,
    energy_efficiency_score: 88,
    wellness_score: 91,
    esg_compliance: true,
    certification_level: 'gold',
  };

  const FALLBACK_ESG: ESGScore = {
    score: 86.5,
    environmental: 89,
    social: 84,
    governance: 86,
    certification_level: 'gold',
    esg_compliance: true,
  };

  const metrics: CarbonMetrics = serverMetrics ?? FALLBACK_METRICS;
  // ESG score solo existe si el backend lo provee o estamos en modo simulado
  // (etiquetado). Con datos reales del backend y sin esgScore → null → "—".
  const esgScore: ESGScore | null = serverEsgScore ?? (isSimulated ? FALLBACK_ESG : null);

  const handleExportReport = () => {
    const rows: string[][] = [
      ['Reporte', 'Carbon Enterprise Dashboard'],
      ['Periodo', selectedPeriod],
      ['Generado', new Date().toISOString()],
      ['Modo datos', isSimulated ? 'simulado (fallback)' : 'backend'],
      [],
      ['Metrica', 'Valor'],
      ['Energia ahorrada (kWh)', String(metrics.total_energy_saved_kwh)],
      ['CO2 reducido (t)', metrics.total_co2_saved_tonnes.toFixed(2)],
      ['Creditos emitidos', String(metrics.total_credits_issued)],
      ['Creditos activos', String(metrics.active_credits)],
      ['Dispositivos', String(metrics.device_count)],
      ['Empleados', String(metrics.employee_count)],
      ['Valor total (USD)', String(metrics.total_value_usd)],
      ['Valor mercado creditos (USD)', String(metrics.carbon_credit_market_value)],
      ['Intensidad carbono (g/kWh)', String(metrics.carbon_intensity_avg)],
      ['Eficiencia energetica (%)', String(metrics.energy_efficiency_score)],
      ['Wellness score', String(metrics.wellness_score)],
      ['ESG score', esgScore ? esgScore.score.toFixed(1) : 'no disponible'],
      ['ESG ambiental', esgScore ? String(esgScore.environmental) : 'no disponible'],
      ['ESG social', esgScore ? String(esgScore.social) : 'no disponible'],
      ['ESG gobernanza', esgScore ? String(esgScore.governance) : 'no disponible'],
      ['Nivel certificacion', esgScore ? esgScore.certification_level : 'no disponible'],
    ];
    const csv = rows
      .map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(','))
      .join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carbon-report-${selectedPeriod}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if ((loading && !data) || !orgResolved) {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={true} />
      </div>
    );
  }

  // Usuario sin organización: estado honesto en vez de datos simulados.
  if (orgResolved && !orgId) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="p-6 rounded-2xl border border-slate-800 bg-slate-900/60 text-center">
          <Leaf className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-300 mb-1">Sin organización asociada</h2>
          <p className="text-sm text-slate-500">
            Este dashboard muestra las métricas de carbono de tu organización. Creá una desde el
            panel de administración para ver datos reales.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header Bar ────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl">
            <Leaf className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                Carbon Enterprise Dashboard
              </h1>
              {source && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase bg-slate-800 text-cyan-400 border border-cyan-800/40">
                  {source}
                </span>
              )}
              {isSimulated && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase bg-amber-500/15 text-amber-300 border border-amber-500/40">
                  SIMULADO
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400">
              Contabilidad de carbono, mitigación energética y certificados auditables
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            <option value="week">Última semana</option>
            <option value="month">Último mes</option>
            <option value="quarter">Último trimestre</option>
            <option value="year">Último año</option>
          </select>

          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar datos"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={handleExportReport}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Reporte
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs">
          Nota de conexión: {error} (mostrando estado recuperado en memoria).
        </div>
      )}

      {/* ── ESG Hero Card ─────────────────────────────────────── */}
      <div
        className="relative rounded-3xl p-6 md:p-8 overflow-hidden border border-emerald-500/30"
        style={{
          background: 'linear-gradient(135deg, #064e3b 0%, #065f46 40%, #0F172A 100%)',
        }}
      >
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="p-4 rounded-2xl bg-white/10 backdrop-blur border border-white/20 text-emerald-300">
              <Award className="w-10 h-10" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Calificación ESG
                </span>
                {esgScore && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-emerald-500/30 text-emerald-200 border border-emerald-400/40">
                    {esgScore.certification_level}
                  </span>
                )}
              </div>
              <div className="text-4xl md:text-5xl font-black text-white mt-1">
                {esgScore ? esgScore.score.toFixed(1) : '—'}
                <span className="text-lg font-medium text-emerald-200/60 ml-2">/ 100</span>
              </div>
              <p className="text-xs text-emerald-200/80 mt-1">
                {esgScore
                  ? 'Cumplimiento normativo activo bajo protocolo de mitigación climática'
                  : 'Score ESG no disponible — el backend no lo calcula todavía'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 md:gap-6 bg-black/20 p-4 rounded-2xl border border-white/10 backdrop-blur">
            <div className="text-center">
              <span className="text-2xl font-bold text-emerald-400 block">
                {esgScore ? esgScore.environmental.toFixed(0) : '—'}
              </span>
              <span className="text-[11px] text-slate-300">Ambiental</span>
            </div>
            <div className="text-center">
              <span className="text-2xl font-bold text-cyan-400 block">
                {esgScore ? esgScore.social.toFixed(0) : '—'}
              </span>
              <span className="text-[11px] text-slate-300">Social</span>
            </div>
            <div className="text-center">
              <span className="text-2xl font-bold text-violet-400 block">
                {esgScore ? esgScore.governance.toFixed(0) : '—'}
              </span>
              <span className="text-[11px] text-slate-300">Gobernanza</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Metrics Grid (Usando MetricCard Canónico) ────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Energía Ahorrada"
          value={metrics.total_energy_saved_kwh.toLocaleString()}
          unit="kWh"
          icon={Zap}
          status="healthy"
          // Sin serie histórica no hay delta real: no se muestra change.
        />

        <MetricCard
          title="CO₂ Reducido"
          value={metrics.total_co2_saved_tonnes.toFixed(2)}
          unit="t CO₂e"
          icon={Leaf}
          status="healthy"
        />

        <MetricCard
          title="Créditos Activos"
          value={metrics.active_credits}
          unit="créditos"
          icon={FileCheck2}
          status="healthy"
          subtitle={`${metrics.total_credits_issued} emitidos históricamente`}
        />

        <MetricCard
          title="Valor Financiero Generado"
          value={`$${metrics.total_value_usd.toLocaleString()}`}
          unit="USD"
          icon={DollarSign}
          status="healthy"
        />
      </div>

      {/* ── Secondary Metrics Grid ────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <MetricCard
          title="Dispositivos Monitoreados"
          value={metrics.device_count}
          unit="nodos"
          icon={Users}
          status="neutral"
          subtitle="Agentes ByeBut activos"
        />

        <MetricCard
          title="Intensidad de Carbono Media"
          value={metrics.carbon_intensity_avg}
          unit="g CO₂/kWh"
          icon={TrendingUp}
          status="healthy"
          subtitle="Optimización en red activa"
        />

        <MetricCard
          title="Eficiencia Energética"
          value={
            metrics.energy_efficiency_score === null ? '—' : `${metrics.energy_efficiency_score}%`
          }
          icon={Zap}
          status="neutral"
          subtitle="Puntaje de retención energética"
        />
      </div>
    </div>
  );
}
