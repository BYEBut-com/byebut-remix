'use client';

import { useEffect, useRef, useState } from 'react';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';
import { useScrollEffect } from '@/hooks/useScrollEffect';
import { Leaf, Users, Clock, Zap } from 'lucide-react';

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

  return decimals > 0 ? value.toFixed(decimals) : Math.floor(value).toLocaleString('es');
}

function Counter({
  base,
  rate,
  label,
  unit,
  color,
  icon: Icon,
  decimals = 0,
}: {
  base: number;
  rate: number;
  label: string;
  unit: string;
  color: string;
  icon?: any;
  decimals?: number;
}) {
  const value = useCounter(base, rate, decimals);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`group relative flex flex-col items-center transition-all duration-700 ease-out ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ minHeight: '120px' }} // Espacio reservado para evitar CLS
    >
      {/* Glow effect on hover */}
      <div
        className={`absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 blur-xl ${color.replace('text-', 'bg-').replace('[#', '/').replace(']', '')}/20`}
      />

      {/* Icon */}
      {Icon && (
        <div
          className={`mb-3 transition-transform duration-300 ${isHovered ? 'scale-110 -translate-y-1' : ''}`}
        >
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      )}

      {/* Value */}
      <div
        className={`text-3xl sm:text-4xl font-bold tabular-nums ${color} mb-1 transition-all duration-300 ${isHovered ? 'scale-110' : ''}`}
      >
        {value}
        <span className="text-lg ml-1 font-semibold opacity-70">{unit}</span>
      </div>

      {/* Label */}
      <div className="text-sm text-[#6B7280] text-center leading-tight transition-colors duration-300 group-hover:text-white/70">
        {label}
      </div>
    </div>
  );
}

export function ImpactCounter() {
  const { metrics, isRealTime, connectionError } = useLandingMetrics();
  const { elementRef, isVisible } = useScrollEffect({ threshold: 0.2 });

  const hasMetrics = metrics !== null;

  // Calcular progreso hacia meta mensual (20.000 kg CO₂)
  const progressPercentage = hasMetrics ? Math.min((metrics.co2_kg / 20000) * 100, 100) : 0;

  return (
    <section
      id="impacto"
      ref={elementRef}
      className="relative bg-[#0D1117] border-t border-white/5 border-b border-white/5 overflow-hidden"
    >
      {/* Background effects with parallax */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#10B981]/5 rounded-full blur-[200px] transition-transform duration-1000"
          style={{ transform: isVisible ? 'scale(1)' : 'scale(0.8)' }}
        />
      </div>

      <div
        className={`relative max-w-5xl mx-auto px-5 py-16 sm:py-20 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        {/* Eyebrow con indicador de estado de datos */}
        <div className="flex flex-col items-center gap-3 mb-8">
          <p className="text-xs text-white/30 uppercase tracking-widest font-medium animate-fade-in">
            Impacto en tiempo real
          </p>
          {isRealTime && (
            <div
              className="flex items-center gap-2 bg-[#10B981]/10 border border-[#10B981]/20 px-4 py-2 rounded-full animate-fade-in"
              style={{ animationDelay: '0.2s' }}
            >
              <span className="w-2 h-2 bg-[#10B981] rounded-full animate-pulse" />
              <span className="text-xs text-[#10B981] font-medium">
                Datos en vivo desde Rust Sidecar
              </span>
            </div>
          )}
          {!isRealTime && (
            <div
              className="flex items-center gap-2 bg-[#C9A227]/10 border border-[#C9A227]/20 px-4 py-2 rounded-full animate-fade-in"
              style={{ animationDelay: '0.2s' }}
            >
              <span className="w-2 h-2 bg-[#C9A227] rounded-full" />
              <span className="text-xs text-[#C9A227] font-medium">
                Datos no disponibles — servidor no conectado
              </span>
            </div>
          )}
          {connectionError && (
            <p
              className="text-xs text-orange-400/70 animate-fade-in"
              style={{ animationDelay: '0.4s' }}
            >
              {connectionError}
            </p>
          )}
        </div>

        {/* Explicación visual de la métrica CO₂ - Storytelling progresivo */}
        <div className="mb-12 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 sm:p-8">
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="flex-shrink-0">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-[#10B981]/20 to-[#238636]/20 flex items-center justify-center">
                  <Leaf className="w-8 h-8 text-[#10B981]" />
                </div>
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="text-lg font-semibold text-white mb-2">
                  ¿Cómo calculamos el CO₂ evitado?
                </h3>
                <p className="text-white/60 text-sm leading-relaxed">
                  Cada hora de pantalla apagada ahorra aproximadamente{' '}
                  <span className="text-[#10B981] font-semibold">0.05 kg de CO₂</span>. Basado en el
                  consumo energético promedio de dispositivos modernos y la huella de carbono de la
                  red eléctrica.
                </p>
              </div>
              <div className="flex-shrink-0 text-center">
                <div className="text-3xl font-bold text-[#10B981]">1h</div>
                <div className="text-xs text-white/50">sin pantalla</div>
                <div className="text-xs text-white/40 mt-1">= 0.05 kg CO₂</div>
              </div>
            </div>
          </div>
        </div>

        {hasMetrics ? (
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8"
            role="list"
            aria-label="Métricas de impacto de la comunidad"
          >
            <Counter
              base={metrics.co2_kg}
              rate={0}
              label="kg de CO₂ evitados este mes"
              unit="kg"
              color="text-[#10B981]"
              icon={Leaf}
              decimals={1}
            />
            <Counter
              base={metrics.families}
              rate={0}
              label="familias conectadas"
              unit=""
              color="text-white"
              icon={Users}
            />
            <Counter
              base={metrics.hours_off}
              rate={0}
              label="horas desconectadas"
              unit="h"
              color="text-[#C9A227]"
              icon={Clock}
            />
            <Counter
              base={metrics.hours_off}
              rate={0}
              label="hábitos formados"
              unit=""
              color="text-[#10B981]"
              icon={Zap}
            />
          </div>
        ) : (
          <div
            className="rounded-2xl border border-white/10 bg-white/[0.03] px-8 py-12 text-center text-sm text-white/60 animate-fade-in"
            style={{ animationDelay: '0.3s' }}
          >
            <div className="flex flex-col items-center gap-4">
              <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                <Leaf className="w-6 h-6 text-white/40" />
              </div>
              <p className="text-white/50">
                Conecta el servidor de métricas para ver el impacto real de la comunidad.
              </p>
            </div>
          </div>
        )}

        {/* Barra de progreso hacia meta mensual */}
        {hasMetrics && (
          <div
            className="mt-16 max-w-xl mx-auto animate-fade-in"
            style={{ animationDelay: '0.6s' }}
          >
            <div className="flex justify-between text-xs text-white/30 mb-3">
              <span className="font-medium">Meta mensual: 20.000 kg CO₂</span>
              <span className="text-[#10B981] font-semibold">
                {progressPercentage.toFixed(0)}% alcanzado
              </span>
            </div>
            <div className="h-2 bg-white/8 rounded-full overflow-hidden hover:bg-white/10 transition-colors duration-300">
              <div
                className="h-full bg-gradient-to-r from-[#1A5F1A] via-[#10B981] to-[#238636] rounded-full transition-all duration-1000 ease-out relative overflow-hidden"
                style={{ width: `${progressPercentage}%` }}
              >
                {/* Animated shine effect */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shine" />
              </div>
            </div>
            <div className="mt-3 text-center text-xs text-white/40">
              <span className="text-[#10B981]">
                {((20000 * progressPercentage) / 100).toFixed(0)}
              </span>{' '}
              kg de {20000} kg objetivo
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
