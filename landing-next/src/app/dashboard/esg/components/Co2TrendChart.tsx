'use client';

import { memo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  CHART_COLORS,
  CHART_GRADIENTS,
  AXIS_CONFIG,
  GRID_CONFIG,
  RESPONSIVE_CONTAINER_CONFIG,
  CustomTooltip,
  formatCo2Kg,
  formatNumber,
  generateChartAriaLabel,
} from '@/lib/chart-utils';

interface Co2TrendChartProps {
  total_co2_saved_tonnes: number;
  events_verified: number;
  loading?: boolean;
}

/**
 * Genera datos deterministas de tendencia CO₂ de 12 semanas
 * Utiliza ruido sinusoidal para simular variaciones realistas
 */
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

/**
 * Formateador de tooltip específico para CO₂
 */
function co2TooltipFormatter(value: number, name: string): [string, string] {
  return [formatCo2Kg(value), name];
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
