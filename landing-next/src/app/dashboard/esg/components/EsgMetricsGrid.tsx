import { Leaf, Zap, Award, Trees } from 'lucide-react';

interface EsgMetricsGridProps {
  co2_saved_tonnes: number;
  total_kwh_avoided: number;
  esg_score: number;
  equivalent_trees: number;
  loading?: boolean;
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  colorClass: string;
}

function MetricCard({ icon, label, value, unit, colorClass }: MetricCardProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow">
      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${colorClass}`}>
        {icon}
      </div>
      <p className="text-sm text-gray-500 font-medium">{label}</p>
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-400">{unit}</p>
    </div>
  );
}

export default function EsgMetricsGrid({
  co2_saved_tonnes,
  total_kwh_avoided,
  esg_score,
  equivalent_trees,
  loading,
}: EsgMetricsGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-lg border border-gray-200 p-6 h-36" />
        ))}
      </div>
    );
  }

  const metrics: MetricCardProps[] = [
    {
      icon: <Leaf className="w-5 h-5 text-emerald-600" />,
      label: 'CO₂ Ahorrado',
      value: co2_saved_tonnes.toFixed(2),
      unit: 'toneladas métricas',
      colorClass: 'bg-emerald-50',
    },
    {
      icon: <Zap className="w-5 h-5 text-yellow-600" />,
      label: 'kWh Evitados',
      value: total_kwh_avoided.toLocaleString('es-AR', { maximumFractionDigits: 0 }),
      unit: 'kilowatt-hora',
      colorClass: 'bg-yellow-50',
    },
    {
      icon: <Award className="w-5 h-5 text-blue-600" />,
      label: 'Score ESG',
      value: esg_score.toFixed(1),
      unit: 'sobre 100',
      colorClass: 'bg-blue-50',
    },
    {
      icon: <Trees className="w-5 h-5 text-green-600" />,
      label: 'Árboles equivalentes',
      value: equivalent_trees.toLocaleString('es-AR'),
      unit: 'árboles plantados',
      colorClass: 'bg-green-50',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((m) => (
        <MetricCard key={m.label} {...m} />
      ))}
    </div>
  );
}
