'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Tv,
  Laptop,
  Smartphone,
  Sparkles,
  Clock,
  Zap,
  Heart,
  Activity,
  ArrowRight,
  Lock,
} from 'lucide-react';
import Link from 'next/link';

export function FamilySchemeSection() {
  const [selectedNode, setSelectedNode] = useState<string>('hub');

  return (
    <section className="relative py-20 overflow-hidden bg-[#061814]">
      {/* Dynamic ambient radial feathering - NO SQUARE EDGES */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, rgba(16, 185, 129, 0.25) 0%, rgba(4, 47, 38, 0.1) 45%, rgba(6, 24, 20, 0) 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Topología del Hogar Conectado
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight">
            Esquema Familiar ByeBut
          </h2>
          <p className="mt-4 text-base sm:text-lg text-emerald-100/70 leading-relaxed">
            Una arquitectura armónica donde cada miembro y dispositivo conviven en equilibrio. Sin
            bloqueos hostiles, con acuerdos conscientes y ahorro energético verificable.
          </p>
        </div>

        {/* Feathered Card Container */}
        <div
          className="relative rounded-3xl p-6 sm:p-10 md:p-12 backdrop-blur-xl border border-emerald-500/20 shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
          style={{
            background:
              'linear-gradient(180deg, rgba(2, 38, 30, 0.7) 0%, rgba(4, 26, 21, 0.9) 100%)',
          }}
        >
          {/* Subtle inner radial glow mask to feather borders */}
          <div
            className="pointer-events-none absolute inset-0 rounded-3xl"
            style={{
              boxShadow: 'inset 0 0 80px rgba(6, 24, 20, 0.85)',
            }}
          />

          <div className="relative z-10 grid lg:grid-cols-[1.3fr_1fr] gap-10 items-center">
            {/* Visual Scheme Hub with Orbiting Devices */}
            <div className="relative min-h-[380px] sm:min-h-[440px] flex items-center justify-center">
              {/* Concentric ambient energy orbits */}
              <div className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full border border-emerald-500/15 pointer-events-none" />
              <div className="absolute w-[360px] h-[360px] sm:w-[420px] sm:h-[420px] rounded-full border border-emerald-500/10 pointer-events-none" />

              {/* Central Core: ByeBut Guardian (Hand + Atom Energy Logo Node) */}
              <button
                onClick={() => setSelectedNode('hub')}
                className={`relative z-20 flex flex-col items-center justify-center w-32 h-32 rounded-full transition-all duration-300 ${
                  selectedNode === 'hub'
                    ? 'bg-gradient-to-tr from-emerald-600 via-teal-500 to-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.5)] scale-105 ring-4 ring-emerald-300/50'
                    : 'bg-emerald-950/90 border-2 border-emerald-500/40 hover:border-emerald-400 hover:scale-102'
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-black/20 flex items-center justify-center mb-1">
                  <ShieldCheck className="w-7 h-7 text-white" />
                </div>
                <span className="text-xs font-bold text-white tracking-wide">Hub ByeBut</span>
                <span className="text-[10px] text-emerald-200">100% Local</span>
              </button>

              {/* Node 1: Parents (Top) */}
              <button
                onClick={() => setSelectedNode('parents')}
                className={`absolute top-0 sm:top-2 flex items-center gap-3 px-4 py-2.5 rounded-2xl transition-all duration-300 backdrop-blur-md ${
                  selectedNode === 'parents'
                    ? 'bg-emerald-500/25 border-2 border-emerald-300 shadow-[0_0_25px_rgba(16,185,129,0.3)] scale-105'
                    : 'bg-emerald-950/80 border border-emerald-700/40 hover:bg-emerald-900/60'
                }`}
              >
                <span className="text-2xl">👨‍👩‍👧</span>
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Padres / Guías</div>
                  <div className="text-[10px] text-emerald-400">Control de Acuerdos</div>
                </div>
              </button>

              {/* Node 2: Laptop Juan (Bottom Left) */}
              <button
                onClick={() => setSelectedNode('laptop')}
                className={`absolute bottom-2 left-2 sm:left-6 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl transition-all duration-300 backdrop-blur-md ${
                  selectedNode === 'laptop'
                    ? 'bg-blue-500/25 border-2 border-blue-400 shadow-[0_0_25px_rgba(59,130,246,0.3)] scale-105'
                    : 'bg-emerald-950/80 border border-emerald-700/40 hover:bg-emerald-900/60'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 flex items-center justify-center text-blue-300">
                  <Laptop className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Laptop Estudio</div>
                  <div className="text-[10px] text-blue-300">Modo Concentración</div>
                </div>
              </button>

              {/* Node 3: Phone Sofía (Bottom Right) */}
              <button
                onClick={() => setSelectedNode('phone')}
                className={`absolute bottom-2 right-2 sm:right-6 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl transition-all duration-300 backdrop-blur-md ${
                  selectedNode === 'phone'
                    ? 'bg-purple-500/25 border-2 border-purple-400 shadow-[0_0_25px_rgba(168,85,247,0.3)] scale-105'
                    : 'bg-emerald-950/80 border border-emerald-700/40 hover:bg-emerald-900/60'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-purple-500/20 flex items-center justify-center text-purple-300">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Teléfono Móvil</div>
                  <div className="text-[10px] text-purple-300">Curfew Nocturno</div>
                </div>
              </button>

              {/* Node 4: Smart TV Sala (Right Center) */}
              <button
                onClick={() => setSelectedNode('tv')}
                className={`absolute right-0 sm:right-4 top-1/3 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl transition-all duration-300 backdrop-blur-md ${
                  selectedNode === 'tv'
                    ? 'bg-amber-500/25 border-2 border-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.3)] scale-105'
                    : 'bg-emerald-950/80 border border-emerald-700/40 hover:bg-emerald-900/60'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-300">
                  <Tv className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-white">Smart TV Sala</div>
                  <div className="text-[10px] text-amber-300">Eco-Dimming -35%</div>
                </div>
              </button>
            </div>

            {/* Explanatory Node Inspector Panel */}
            <div className="bg-[#031c16]/90 border border-emerald-600/30 rounded-2xl p-6 sm:p-8 backdrop-blur-md">
              {selectedNode === 'hub' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-lg">Hub ByeBut del Hogar</h3>
                      <p className="text-xs text-emerald-300">Coordinación Silenciosa & Privada</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    A diferencia de apps invasivas, ByeBut opera directamente en tus dispositivos
                    con tecnología Local-First. Ninguna imagen, historial ni mensaje privado sale de
                    las cuatro paredes de tu casa.
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-emerald-800/40">
                    <div className="bg-black/30 rounded-xl p-3 border border-emerald-900/40">
                      <div className="text-xs text-emerald-400 font-medium">Privacidad Total</div>
                      <div className="text-base font-bold text-white mt-0.5">Zero Egress</div>
                    </div>
                    <div className="bg-black/30 rounded-xl p-3 border border-emerald-900/40">
                      <div className="text-xs text-emerald-400 font-medium">Ahorro Energía</div>
                      <div className="text-base font-bold text-emerald-300 mt-0.5">30% a 40%</div>
                    </div>
                  </div>
                </div>
              )}

              {selectedNode === 'parents' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">👨‍👩‍👧</span>
                    <div>
                      <h3 className="font-bold text-white text-lg">Panel de los Padres</h3>
                      <p className="text-xs text-emerald-300">Acuerdos sin Discusiones</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    Establece horarios familiares compartidos (como la hora de la cena sin pantallas
                    o el apagado automático para dormir). ByeBut asume la disciplina técnica para
                    que los padres no tengan que discutir.
                  </p>
                  <div className="p-3.5 bg-emerald-950/60 rounded-xl border border-emerald-800/40 text-xs text-emerald-200">
                    ✨ <strong className="text-white">Curfew automático:</strong> A las 21:30 hs las
                    pantallas se atenúan y recuerdan el momento de descansar.
                  </div>
                </div>
              )}

              {selectedNode === 'laptop' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center text-blue-400">
                      <Laptop className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-lg">Laptops & PCs de Estudio</h3>
                      <p className="text-xs text-blue-300">Modo Foco & Salud Postural</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    Detecta sesiones prolongadas de estudio, promueve pausas activas para descansar
                    la vista y apaga el equipo tras periodos de inactividad evitando el gasto
                    fantasma de electricidad.
                  </p>
                </div>
              )}

              {selectedNode === 'phone' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center text-purple-400">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-lg">Smartphones Infantiles</h3>
                      <p className="text-xs text-purple-300">Protección y Sueño Profundo</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    Elimina la tentación de pantallas bajo las sábanas. Al llegar la hora del sueño,
                    la pantalla se bloquea amablemente y pasa a modo descanso, protegiendo el ciclo
                    circadiano del menor.
                  </p>
                </div>
              )}

              {selectedNode === 'tv' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-400">
                      <Tv className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-lg">Smart TV del Living</h3>
                      <p className="text-xs text-amber-300">Eco-Dimming Inteligente</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    Las Smart TVs son uno de los mayores consumidores del hogar (80-150W/h). ByeBut
                    reduce el brillo y apaga la pantalla cuando la habitación queda vacía o tras el
                    final de una película.
                  </p>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-emerald-800/30 flex justify-between items-center">
                <span className="text-xs text-emerald-300/70">
                  Haz clic en cada nodo para explorar
                </span>
                <Link
                  href="/signup?plan=trial-7"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  Configurar mi hogar <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
