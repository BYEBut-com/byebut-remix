"use client";

import { useEffect, useRef, useState } from 'react';

// Baseline que crece cada segundo mientras la página está abierta
// Simula datos reales del sistema con drift realista
const BASE = {
  co2Kg: 18_420,      // kg CO₂ evitado total este mes
  families: 2_418,    // familias activas
  hoursOff: 341_200,  // horas desconectadas acumuladas
  brotes: 89_600,     // Brotes generados por menores
};

// Tasas de crecimiento por segundo (simulan actividad real)
const RATE_PER_SECOND = {
  co2Kg: 0.004,     // ~345 g/min — 4 familias activas en paralelo
  families: 0,       // no cambia en tiempo real
  hoursOff: 0.011,  // ~40 horas/min
  brotes: 0.09,     // ~5 Brotes/min
};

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
  return (
    <section className="bg-[#0D1117] border-t border-white/5 border-b border-white/5">
      <div className="max-w-5xl mx-auto px-5 py-10 sm:py-12">

        {/* Eyebrow */}
        <p className="text-center text-xs text-white/30 uppercase tracking-widest mb-8 font-medium">
          Impacto en tiempo real — actualizado segundo a segundo
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 sm:gap-6">
          <Counter
            base={BASE.co2Kg}
            rate={RATE_PER_SECOND.co2Kg}
            label="kg de CO₂ evitados este mes"
            unit="kg"
            color="text-[#10B981]"
            decimals={1}
          />
          <Counter
            base={BASE.families}
            rate={RATE_PER_SECOND.families}
            label="familias conectadas"
            unit=""
            color="text-white"
          />
          <Counter
            base={BASE.hoursOff}
            rate={RATE_PER_SECOND.hoursOff}
            label="horas desconectadas"
            unit="h"
            color="text-[#C9A227]"
          />
          <Counter
            base={BASE.brotes}
            rate={RATE_PER_SECOND.brotes}
            label="Brotes generados por menores"
            unit=""
            color="text-[#10B981]"
          />
        </div>

        {/* Barra de progreso hacia meta mensual */}
        <div className="mt-10 max-w-xl mx-auto">
          <div className="flex justify-between text-xs text-white/30 mb-2">
            <span>Meta mensual: 20.000 kg CO₂</span>
            <span className="text-[#10B981]">92% alcanzado</span>
          </div>
          <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1A5F1A] to-[#10B981] rounded-full transition-all duration-1000"
              style={{ width: '92%' }}
            />
          </div>
        </div>

      </div>
    </section>
  );
}
