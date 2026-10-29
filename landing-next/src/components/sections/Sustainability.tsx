'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, Leaf, TrendingUp, Award } from 'lucide-react';
import {
  calculateCarbonFootprint,
  formatCO2,
  type CarbonFootprintResult,
} from '@/lib/carbonCalculator';

// Tipos de miner en lenguaje simple — sin jerga
const MINERS = [
  {
    id: 'basic' as const,
    name: 'Starter',
    price: '$15',
    yieldLabel: '~0.5 por día',
    currency: '$BYE',
    forWho: 'Plan Básico',
    highlight: false,
  },
  {
    id: 'premium' as const,
    name: 'Standard',
    price: '$60',
    yieldLabel: '~3 por día',
    currency: '$BYE',
    forWho: 'Plan Premium',
    highlight: true,
  },
  {
    id: 'enterprise' as const,
    name: 'Premium',
    price: '$200',
    yieldLabel: '~15 por día',
    currency: '$BYE',
    forWho: 'Plan Premium Plus',
    highlight: false,
  },
];

const SCREEN_LABELS: Record<string, string> = {
  '0': 'Impacto máximo',
  '4': 'Saludable',
  '8': 'Promedio global',
  '12': 'Alto',
  '16': 'Muy alto',
};

function getLabelForHours(h: number): string {
  if (h <= 1) return 'Impacto máximo';
  if (h <= 4) return 'Saludable';
  if (h <= 8) return 'Promedio global';
  if (h <= 12) return 'Alto';
  return 'Muy alto';
}

export function Sustainability() {
  const [hours, setHours] = useState(6);
  const [result, setResult] = useState<CarbonFootprintResult | null>(null);
  const [selectedMiner, setSelectedMiner] = useState<'basic' | 'premium' | 'enterprise'>('premium');
  const sectionRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setResult(
      calculateCarbonFootprint({
        screenTimeHours: hours,
        deviceType: 'smartphone',
        userCategory: 'adult',
      })
    );
  }, [hours]);

  const savedHours = Math.max(0, 8 - hours); // vs promedio global de 8h
  const byePerDay = selectedMiner === 'basic' ? 0.5 : selectedMiner === 'premium' ? 3 : 15;
  const brotePerDay = Math.round(savedHours * 8); // 8 Brotes por hora desconectada

  return (
    <section
      id="ecosistema"
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#0D1117] to-[#F7F8F7] py-14 sm:py-20"
    >
      {/* Glows */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-0 right-[10%] w-[500px] h-[500px] bg-[#10B981]/6 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 left-[5%] w-[350px] h-[350px] bg-[#C9A227]/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-6xl mx-auto px-5 sm:px-8">
        {/* Encabezado */}
        <div
          className={`mx-auto mb-9 max-w-2xl text-center transition-all duration-700 ${visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}
        >
          <span className="inline-flex items-center gap-2 bg-[#1A5F1A]/20 border border-[#238636]/30 rounded-full px-4 py-1.5 text-xs text-[#10B981] font-semibold mb-5">
            <Leaf className="w-3.5 h-3.5" />
            Calculá tu impacto
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4 leading-tight">
            Menos pantallas = más bienestar en tu día.
            <br />
            <span className="text-[#10B981]">Y menos CO₂ en el planeta.</span>
          </h2>
          <p className="text-white/50 text-base leading-relaxed">
            Mové el control para ver cómo cambia el impacto estimado de tu desconexión.
          </p>
        </div>

        {/* Calculadora interactiva */}
        <div
          className={`max-w-3xl mx-auto transition-all duration-700 delay-150 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}
        >
          <div className="mb-6 rounded-2xl border border-white/8 bg-[#161B22] p-5 sm:p-7">
            {/* Slider horas de pantalla */}
            <div className="mb-8">
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-semibold text-white/70">
                  Tiempo de pantalla diario en tu hogar
                </label>
                <div className="text-right">
                  <span className="text-2xl font-bold text-white">{hours}h</span>
                  <span className="ml-2 text-xs text-[#10B981] font-medium">
                    {getLabelForHours(hours)}
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={0.5}
                value={hours}
                onChange={(e) => setHours(parseFloat(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#10B981]"
                style={{
                  background: `linear-gradient(to right, #10B981 ${(hours / 16) * 100}%, rgba(255,255,255,0.1) ${(hours / 16) * 100}%)`,
                }}
                aria-label="Horas de pantalla diarias"
              />
              <div className="flex justify-between text-xs text-white/25 mt-2">
                <span>0h</span>
                <span>8h</span>
                <span>16h</span>
              </div>
            </div>

            {/* Resultados en tiempo real */}
            {result && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                {/* CO₂ evitado */}
                <div className="bg-[#0D1117] rounded-xl p-5 border border-white/5">
                  <div className="flex items-center gap-2 mb-2">
                    <Leaf className="w-4 h-4 text-[#10B981]" />
                    <span className="text-xs text-white/40 font-medium uppercase tracking-wide">
                      CO₂ evitado hoy
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-[#10B981]">
                    {formatCO2(result.co2SavedKg)}
                  </div>
                  <div className="text-xs text-white/30 mt-1">
                    {result.equivalentCarKm.toFixed(1)} km en auto equivalentes
                  </div>
                </div>

                {/* $BYE generados — solo adultos */}
                <div className="bg-[#0D1117] rounded-xl p-5 border border-[#C9A227]/20">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp className="w-4 h-4 text-[#C9A227]" />
                    <span className="text-xs text-white/40 font-medium uppercase tracking-wide">
                      $BYE generados
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-[#C9A227]">+{byePerDay.toFixed(1)}</div>
                  <div className="text-xs text-white/30 mt-1">
                    con tu miner activo · solo titulares adultos
                  </div>
                </div>

                {/* Brotes — menores */}
                <div className="bg-[#0D1117] rounded-xl p-5 border border-[#10B981]/20">
                  <div className="flex items-center gap-2 mb-2">
                    <Award className="w-4 h-4 text-[#10B981]" />
                    <span className="text-xs text-white/40 font-medium uppercase tracking-wide">
                      Brotes para los chicos
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-[#10B981]">+{brotePerDay}</div>
                  <div className="text-xs text-white/30 mt-1">
                    canjeable por deporte y actividades reales
                  </div>
                </div>
              </div>
            )}

            {/* Selector de miner */}
            <div>
              <p className="text-xs text-white/40 uppercase tracking-widest mb-3 font-medium">
                Elegí tu tipo de miner
              </p>
              <div className="grid grid-cols-3 gap-3">
                {MINERS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMiner(m.id)}
                    className={`
                      rounded-xl p-4 text-left transition-all duration-150 border
                      ${
                        selectedMiner === m.id
                          ? 'bg-[#1A5F1A]/20 border-[#238636]/60 '
                          : 'bg-[#0D1117] border-white/5 hover:border-white/15'
                      }
                    `}
                  >
                    <div className="text-sm font-bold text-white mb-0.5">{m.name}</div>
                    <div className="text-xs text-[#C9A227] font-semibold mb-1">{m.price}</div>
                    <div className="text-xs text-white/35">
                      {m.yieldLabel} {m.currency}
                    </div>
                    <div className="text-xs text-[#10B981]/70 mt-1">{m.forWho}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* CTA desde la calculadora */}
          <div className="text-center">
            <Link
              href="/signup?plan=trial-7"
              className="group inline-flex items-center gap-2 bg-[#1A5F1A] hover:bg-[#238636] text-white px-7 py-4 rounded-xl font-semibold text-sm transition-all duration-150 hover:-translate-y-0.5 shadow-lg shadow-[#1A5F1A]/20"
            >
              Empezar gratis y activar mi miner
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <p className="text-xs text-white/25 mt-3">
              Miner Starter incluido en todos los planes de pago · Sin compromisos
            </p>
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-3xl border-t border-white/10 pt-5 text-center text-xs leading-relaxed text-white/40">
          <span className="font-semibold text-[#C9A227]">$BYE</span> es el valor del ecosistema para
          titulares adultos; <span className="font-semibold text-[#10B981]">Brotes</span> son puntos
          no monetarios para menores, siempre con aprobación adulta.
        </div>
      </div>
    </section>
  );
}
