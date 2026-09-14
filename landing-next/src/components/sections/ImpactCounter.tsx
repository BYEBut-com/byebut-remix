"use client";

import { useEffect, useRef, useState } from 'react';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';

function useCounter(base: number, ratePerSecond: number, decimals = 0) {
  const [value, setValue] = useState(base);
  const startTime = useRef(Date.now());

  useEffect(() => {
    if (ratePerSecond === 0) return;
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime.current) / 1000;
      setValue(base + elapsed * ratePerSecond);
    }, 1000);
    return () => clearInterval(interval);
  }, [base, ratePerSecond]);

  return decimals > 0
    ? value.toFixed(decimals)
    : Math.floor(value).toLocaleString('es');
}

function Counter({
  base,
  rate,
  label,
  unit,
  color,
  decimals = 0,
}: {
  base: number;
  rate: number;
  label: string;
  unit: string;
  color: string;
  decimals?: number;
}) {
  const value = useCounter(base, rate, decimals);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true); },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`flex flex-col items-center transition-all duration-700 ease-out ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
    >
      <div className={`text-3xl sm:text-4xl font-bold tabular-nums ${color} mb-1`}>
        {value}
        <span className="text-lg ml-1 font-semibold opacity-70">{unit}</span>
      </div>
      <div className="text-sm text-[#6B7280] text-center leading-tight">{label}</div>
    </div>
  );
}

export function ImpactCounter() {
  const { metrics, isRealTime, connectionError } = useLandingMetrics();

  const hasMetrics = metrics !== null;

  // Calcular progreso hacia meta mensual (20.000 kg CO₂)
  const progressPercentage = hasMetrics ? Math.min((metrics.co2_kg / 20000) * 100, 100) : 0;

  return (
    <section id="impacto" className="bg-[#0D1117] border-t border-white/5 border-b border-white/5">
      <div className="max-w-5xl mx-auto px-5 py-10 sm:py-12">

        {/* Eyebrow con indicador de estado de datos */}
        <div className="flex flex-col items-center gap-2 mb-8">
          <p className="text-xs text-white/30 uppercase tracking-widest font-medium">
            {isRealTime ? 'Impacto en tiempo real' : 'Impacto conectado'}
          </p>
          {isRealTime && (
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full animate-pulse" />
              <span className="text-[10px] text-[#10B981] font-medium">
                Datos en vivo desde el servidor
              </span>
            </div>
          )}
          {!isRealTime && (
            <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-[#C9A227] rounded-full" />
              <span className="text-[10px] text-[#C9A227] font-medium">
                Datos no disponibles — servidor no conectado
              </span>
            </div>
          )}
          {connectionError && (
            <p className="text-[10px] text-orange-400/70">
              {connectionError}
            </p>
          )}
        </div>

        {hasMetrics ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 sm:gap-6">
            <Counter base={metrics.co2_kg} rate={0} label="kg de CO₂ evitados este mes" unit="kg" color="text-[#10B981]" decimals={1} />
            <Counter base={metrics.families} rate={0} label="familias conectadas" unit="" color="text-white" />
            <Counter base={metrics.hours_off} rate={0} label="horas desconectadas" unit="h" color="text-[#C9A227]" />
            <Counter base={metrics.brotes} rate={0} label="Brotes generados" unit="" color="text-[#10B981]" />
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-6 py-8 text-center text-sm text-white/60">
            Conecta el servidor de métricas para ver el impacto real de la comunidad.
          </div>
        )}

        {/* Barra de progreso hacia meta mensual */}
        <div className="mt-10 max-w-xl mx-auto">
          <div className="flex justify-between text-xs text-white/30 mb-2">
            <span>Meta mensual: 20.000 kg CO₂</span>
            <span className="text-[#10B981]">{progressPercentage.toFixed(0)}% alcanzado</span>
          </div>
          <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1A5F1A] to-[#10B981] rounded-full transition-all duration-1000"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

      </div>
    </section>
  );
}
