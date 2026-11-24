'use client';

import { useEffect, useState } from 'react';
import { MonitorSmartphone, Leaf, Clock, Users, TrendingUp, AlertTriangle } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface OfficeMetrics {
  available: boolean;
  reason?: string;
  members?: number;
  productivity?: { productivityScore?: number; trend?: string } | null;
  burnout?: { score?: number; riskLevel?: string } | null;
  metrics?: {
    screenTimeWeekMinutes: number;
    avgDailyScreenMinutes: number;
    co2AvoidedMonthKg: number;
    co2AvoidedWeekKg: number;
    devicesTotal: number;
    devicesOnline: number;
  };
}

function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function VerticalMetricsPanel({ endpoint, title, subtitle }: { endpoint: string; title: string; subtitle: string }) {
  const [data, setData] = useState<OfficeMetrics | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(endpoint);
        if (!res.ok) throw new Error('fetch failed');
        const json: OfficeMetrics = await res.json();
        if (cancelled) return;
        setData(json);
        setState(json.available ? 'ready' : 'empty');
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === 'loading') {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-white/[0.06] rounded w-1/3" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 bg-white/[0.04] rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (state === 'error' || state === 'empty' || !data?.metrics) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-6 text-center">
        <p className="text-sm text-slate-400">
          {data?.reason ?? 'Las métricas de oficina se habilitan con una organización configurada.'}
        </p>
      </div>
    );
  }

  const o = data.metrics;
  const cards = [
    {
      icon: Clock,
      label: 'Pantalla semanal',
      value: fmtMinutes(o.screenTimeWeekMinutes),
      sub: `${fmtMinutes(o.avgDailyScreenMinutes)}/día promedio`,
      accent: 'text-sky-400',
    },
    {
      icon: Leaf,
      label: 'CO₂ evitado (30d)',
      value: `${o.co2AvoidedMonthKg.toFixed(1)} kg`,
      sub: `${o.co2AvoidedWeekKg.toFixed(1)} kg esta semana`,
      accent: 'text-emerald-400',
    },
    {
      icon: MonitorSmartphone,
      label: 'Flota de dispositivos',
      value: `${o.devicesOnline}/${o.devicesTotal}`,
      sub: 'en línea ahora',
      accent: 'text-cyan-400',
    },
    {
      icon: Users,
      label: 'Miembros',
      value: String(data.members ?? 0),
      sub: 'en la organización',
      accent: 'text-violet-400',
    },
    {
      icon: TrendingUp,
      label: 'Productividad',
      value: data.productivity?.productivityScore != null ? `${Math.round(data.productivity.productivityScore)}` : '—',
      sub: data.productivity?.trend ?? 'sin datos',
      accent: 'text-lime-400',
    },
    {
      icon: AlertTriangle,
      label: 'Riesgo burnout',
      value: data.burnout?.score != null ? `${Math.round(data.burnout.score)}` : '—',
      sub: data.burnout?.riskLevel ?? 'sin datos',
      accent: 'text-amber-400',
    },
  ];

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-white/[0.06] bg-[#0F1422] p-3.5 hover:border-white/[0.12] transition-colors"
          >
            <c.icon className={`h-4 w-4 ${c.accent} mb-2`} />
            <p className="text-lg font-bold text-white leading-tight">{c.value}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{c.label}</p>
            <p className="text-[10px] text-slate-500 mt-1 truncate">{c.sub}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OfficeMetricsPanel() {
  return (
    <VerticalMetricsPanel
      endpoint="/api/v1/office/metrics"
      title="Métricas del espacio de trabajo"
      subtitle="Datos reales de tu organización — pantalla, carbono, flota"
    />
  );
}
