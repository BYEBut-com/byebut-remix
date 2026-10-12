'use client';

import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface EsgRadarChartProps {
  esg_score: number;
  total_co2_saved_tonnes: number;
  total_kwh_avoided: number;
  equivalent_trees: number;
  events_verified: number;
  loading?: boolean;
}

export default function EsgRadarChart({
  esg_score,
  total_co2_saved_tonnes,
  total_kwh_avoided,
  equivalent_trees,
  events_verified,
  loading,
}: EsgRadarChartProps) {
  if (loading) {
    return (
      <div
        className="rounded-2xl p-6 h-80 animate-pulse"
        style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.7)' }}
      >
        <div className="h-4 w-44 bg-slate-200 rounded mb-4" />
        <div className="h-56 bg-slate-100 rounded-full mx-auto w-56" />
      </div>
    );
  }

  // Normalize to 0-100 scale for radar
  const data = [
    { metric: 'Score ESG', value: Math.min(esg_score, 100) },
    { metric: 'CO₂', value: Math.min((total_co2_saved_tonnes / 300) * 100, 100) },
    { metric: 'Energía', value: Math.min((total_kwh_avoided / 600000) * 100, 100) },
    { metric: 'Árboles', value: Math.min((equivalent_trees / 5000) * 100, 100) },
    { metric: 'Eventos', value: Math.min((events_verified / 50000) * 100, 100) },
    { metric: 'Auditoría', value: 72 }, // Representative audit score
  ];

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
          <h3 className="text-sm font-bold text-slate-700">Perfil ESG Multidimensional</h3>
          <p className="text-xs text-slate-400 mt-0.5">Comparativa de indicadores clave</p>
        </div>
        <span className="text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 px-2.5 py-1 rounded-full">
          GRI · SASB · TCFD
        </span>
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <RadarChart data={data} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748b', fontWeight: 500 }} />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickCount={4}
          />
          <Radar
            name="Score"
            dataKey="value"
            stroke="#8b5cf6"
            fill="#8b5cf6"
            fillOpacity={0.15}
            strokeWidth={2}
            dot={{ r: 4, fill: '#8b5cf6', stroke: '#fff', strokeWidth: 1.5 }}
          />
          <Tooltip
            formatter={(v: unknown) => [`${typeof v === 'number' ? v.toFixed(1) : v}`, 'Puntuación']}
            contentStyle={{
              background: 'rgba(15,23,42,0.92)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
              color: '#f1f5f9',
              fontSize: '12px',
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
