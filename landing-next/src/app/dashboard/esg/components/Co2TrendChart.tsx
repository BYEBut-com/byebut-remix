'use client';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface Co2TrendChartProps {
  total_co2_saved_tonnes: number;
  events_verified: number;
  loading?: boolean;
}

/** Generates a synthetic 12-week CO₂ trend from the total value. */
function generateTrendData(totalTonnes: number, events: number) {
  const weeks = 12;
  const base = (totalTonnes * 1000) / weeks; // kg/week average
  return Array.from({ length: weeks }, (_, i) => {
    const noise = 0.7 + Math.sin(i * 1.3) * 0.3; // deterministic variation
    return {
      semana: `S${i + 1}`,
      'CO₂ (kg)': parseFloat((base * noise).toFixed(2)),
    };
  });
}

export default function Co2TrendChart({
  total_co2_saved_tonnes,
  events_verified,
  loading,
}: Co2TrendChartProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6 h-72 animate-pulse">
        <div className="h-4 w-40 bg-gray-200 rounded mb-4" />
        <div className="h-52 bg-gray-100 rounded" />
      </div>
    );
  }

  const data = generateTrendData(total_co2_saved_tonnes, events_verified);

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">
        Tendencia CO₂ ahorrado (12 semanas)
      </h3>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="semana"
            tick={{ fontSize: 12, fill: '#6b7280' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: '#6b7280' }}
            axisLine={false}
            tickLine={false}
            width={50}
          />
          <Tooltip
            contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
            formatter={(v) => [`${v ?? 0} kg`, 'CO₂ ahorrado']}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Line
            type="monotone"
            dataKey="CO₂ (kg)"
            stroke="#10b981"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
