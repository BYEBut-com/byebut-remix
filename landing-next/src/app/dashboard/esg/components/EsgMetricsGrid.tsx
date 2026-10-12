'use client';

import { useEffect, useRef, useState } from 'react';
import { Leaf, Zap, Award, Trees } from 'lucide-react';

interface EsgMetricsGridProps {
  co2_saved_tonnes: number;
  total_kwh_avoided: number;
  esg_score: number;
  equivalent_trees: number;
  loading?: boolean;
}

/** Animated counter hook */
function useCountUp(target: number, duration = 1400, decimals = 2) {
  const [value, setValue] = useState(0);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    if (target === 0) return;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(parseFloat((eased * target).toFixed(decimals)));
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [target, duration, decimals]);

  return value;
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  animatedValue: number;
  decimals: number;
  unit: string;
  gradient: string;
  iconBg: string;
  glowColor: string;
}

function MetricCard({ icon, label, animatedValue, decimals, unit, gradient, iconBg, glowColor }: MetricCardProps) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-6 flex flex-col gap-3 transition-all duration-300 hover:-translate-y-1"
      style={{
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.7)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06), 0 0 0 1px rgba(255,255,255,0.5)',
      }}
    >
      <div
        className="absolute -top-8 -right-8 w-32 h-32 rounded-full opacity-20 blur-2xl"
        style={{ background: glowColor }}
      />
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${iconBg} shadow-sm`}>
        {icon}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-1">{label}</p>
        <p
          className="text-3xl font-black tracking-tight"
          style={{ background: gradient, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}
        >
          {decimals === 0
            ? Math.round(animatedValue).toLocaleString('es-AR')
            : animatedValue.toFixed(decimals)}
        </p>
        <p className="text-xs text-slate-400 mt-1 font-medium">{unit}</p>
      </div>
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
  const animCo2 = useCountUp(loading ? 0 : co2_saved_tonnes, 1600, 2);
  const animKwh = useCountUp(loading ? 0 : total_kwh_avoided, 1800, 0);
  const animScore = useCountUp(loading ? 0 : esg_score, 1200, 1);
  const animTrees = useCountUp(loading ? 0 : equivalent_trees, 2000, 0);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white/60 rounded-2xl border border-white/50 p-6 h-40" />
        ))}
      </div>
    );
  }

  const metrics: MetricCardProps[] = [
    {
      icon: <Leaf className="w-5 h-5 text-emerald-600" />,
      label: 'CO₂ Ahorrado',
      animatedValue: animCo2,
      decimals: 2,
      unit: 'toneladas métricas',
      gradient: 'linear-gradient(135deg, #059669, #10b981)',
      iconBg: 'bg-emerald-50',
      glowColor: '#10b981',
    },
    {
      icon: <Zap className="w-5 h-5 text-amber-500" />,
      label: 'kWh Evitados',
      animatedValue: animKwh,
      decimals: 0,
      unit: 'kilowatt-hora',
      gradient: 'linear-gradient(135deg, #d97706, #f59e0b)',
      iconBg: 'bg-amber-50',
      glowColor: '#f59e0b',
    },
    {
      icon: <Award className="w-5 h-5 text-violet-600" />,
      label: 'Score ESG',
      animatedValue: animScore,
      decimals: 1,
      unit: 'puntos sobre 100',
      gradient: 'linear-gradient(135deg, #7c3aed, #8b5cf6)',
      iconBg: 'bg-violet-50',
      glowColor: '#8b5cf6',
    },
    {
      icon: <Trees className="w-5 h-5 text-green-600" />,
      label: 'Árboles Equiv.',
      animatedValue: animTrees,
      decimals: 0,
      unit: 'árboles plantados',
      gradient: 'linear-gradient(135deg, #16a34a, #22c55e)',
      iconBg: 'bg-green-50',
      glowColor: '#22c55e',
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
