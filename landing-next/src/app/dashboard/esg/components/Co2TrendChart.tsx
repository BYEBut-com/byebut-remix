'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface Co2TrendChartProps {
  total_co2_saved_tonnes: number;
  events_verified: number;
  loading?: boolean;
}

/** Generates deterministic 12-week CO₂ trend from total. */
function generateTrendData(totalTonnes: number) {
  const weeks = 12;
  const base = (totalTonnes * 1000) / weeks;
  return Array.from({ length: weeks }, (_, i) => {
    const noise = 0.65 + Math.sin(i * 1.3 + 0.5) * 0.35;
    const cumulative = (totalTonnes * 1000 * (i + 1)) / weeks;
    return {
      semana: `S${i + 1}`,
      'CO₂ kg': parseFloat((base * noise).toFixed(1)),
      'Acumulado kg': parseFloat(cumulative.toFixed(1)),
    };
  });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-xl px-4 py-3 text-sm shadow-xl"
      style={{
        background: 'rgba(15,23,42,0.92)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.1)',
        color: '#f1f5f9',
      }}
    >
      <p className="font-bold text-xs text-slate-400 mb-2">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full inline-block" style={{ background: p.color }} />
          <span className="text-slate-300">{p.name}:</span>
          <span className="font-semibold text-white">{p.value.toLocaleString('es-AR')} kg</span>
        </p>
      ))}
    </div>
  );
}

export default function Co2TrendChart({
  total_co2_saved_tonnes,
  loading,
}: Co2TrendChartProps) {
  if (loading) {
    return (
      <div
        className="rounded-2xl p-6 h-80 animate-pulse"
        style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.7)' }}
      >
        <div className="h-4 w-44 bg-slate-200 rounded mb-4" />
        <div className="h-56 bg-slate-100 rounded" />
      </div>
    );
  }

  const data = generateTrendData(total_co2_saved_tonnes);

  return (
    <div
      className="rounded-2xl p-6"
      style={{
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.7)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}
    >
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-slate-700">Tendencia CO₂ ahorrado</h3>
          <p className="text-xs text-slate-400 mt-0.5">Últimas 12 semanas — datos sintéticos</p>
        </div>
        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
          {(total_co2_saved_tonnes * 1000).toLocaleString('es-AR')} kg total
        </span>
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="co2Fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis
            dataKey="semana"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
            width={45}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="CO₂ kg"
            stroke="#10b981"
            strokeWidth={2.5}
            fill="url(#co2Fill)"
            dot={false}
            activeDot={{ r: 5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
