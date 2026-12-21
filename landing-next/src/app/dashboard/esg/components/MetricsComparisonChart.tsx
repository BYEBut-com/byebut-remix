'use client';

import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface MetricsComparisonChartProps {
  total_kwh_avoided: number;
  equivalent_trees: number;
  loading?: boolean;
}

export default function MetricsComparisonChart({
  total_kwh_avoided,
  equivalent_trees,
  loading,
}: MetricsComparisonChartProps) {
  if (loading) {
    return (
      <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6 h-72 animate-pulse">
        <div className="h-4 w-40 bg-white/[0.08] rounded mb-4" />
        <div className="h-52 bg-white/[0.05] rounded" />
      </div>
    );
  }

  // Normalize both to a comparable scale (percentage of max)
  const max = Math.max(total_kwh_avoided, equivalent_trees * 100);
  const data = [
    {
      métrica: 'kWh Evitados',
      valor: parseFloat(total_kwh_avoided.toFixed(1)),
      fill: '#3b82f6',
    },
    {
      métrica: 'Árboles equiv.',
      valor: parseFloat(equivalent_trees.toFixed(0)),
      fill: '#22c55e',
    },
  ];

  // Suppress unused var warning
  void max;

  return (
    <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
      <h3 className="text-sm font-semibold text-slate-300 mb-4">
        Comparativa de métricas ambientales
      </h3>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis
            dataKey="métrica"
            tick={{ fontSize: 12, fill: '#6b7280' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: '#6b7280' }}
            axisLine={false}
            tickLine={false}
            width={60}
          />
          <Tooltip
            contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
            formatter={(v, name) => [
              typeof v === 'number' ? v.toLocaleString('es-UY') : String(v ?? ''),
              String(name),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Bar dataKey="valor" name="Valor" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={index} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
