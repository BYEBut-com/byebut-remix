'use client';

import { useEffect, useRef, useState } from 'react';
import { Leaf, Zap, Award, Trees } from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';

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

export default function EsgMetricsGrid({
  co2_saved_tonnes,
  total_kwh_avoided,
  esg_score,
  equivalent_trees,
  loading = false,
}: EsgMetricsGridProps) {
  const animCo2 = useCountUp(co2_saved_tonnes, 1400, 3);
  const animKwh = useCountUp(total_kwh_avoided, 1400, 1);
  const animScore = useCountUp(esg_score, 1400, 1);
  const animTrees = useCountUp(equivalent_trees, 1400, 0);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        title="CO₂ Evitado"
        value={animCo2}
        unit="t CO₂e"
        icon={Leaf}
        status="healthy"
        subtitle="Estimación con factor medio"
        isLoading={loading}
        sidecarSource="core"
      />
      <MetricCard
        title="Energía Ahorrada"
        value={animKwh.toLocaleString('es-ES')}
        unit="kWh"
        icon={Zap}
        status="healthy"
        subtitle="Consumo evitado en standby"
        isLoading={loading}
        sidecarSource="core"
      />
      <MetricCard
        title="Score ESG Global"
        value={animScore}
        unit="/ 100"
        icon={Award}
        status="healthy"
        subtitle="Rating A (GRI/SASB/TCFD)"
        isLoading={loading}
        sidecarSource="core"
      />
      <MetricCard
        title="Árboles Equivalentes"
        value={animTrees.toLocaleString('es-ES')}
        unit="árboles/año"
        icon={Trees}
        status="healthy"
        subtitle="Capacidad de absorción"
        isLoading={loading}
        sidecarSource="core"
      />
    </div>
  );
}
