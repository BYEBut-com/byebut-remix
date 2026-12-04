'use client';

import React, { useState } from 'react';
import { ShieldCheck, Tv, Laptop, Smartphone, Sparkles, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export function FamilySchemeSection() {
  const [selectedNode, setSelectedNode] = useState<string>('hub');

  return (
    <section className="relative py-20 sm:py-24 overflow-hidden bg-transparent text-zinc-100 border-t border-zinc-800/60">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold tracking-wide mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            [DEMO] Esquema conceptual
          </div>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-zinc-50 tracking-tight">
            Esquema familiar ByeBut
          </h2>
          <p className="mt-4 text-base sm:text-lg text-zinc-400 leading-relaxed">
            Diagrama ilustrativo de una propuesta para el hogar. No representa dispositivos
            conectados, controles activos ni ahorro energético medido.
          </p>
        </div>

        {/* Card Container */}
        <div className="relative rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 sm:p-10 md:p-12">
          <div className="relative z-10 grid lg:grid-cols-[1.3fr_1fr] gap-10 items-center">
            {/* Visual Scheme Hub with Orbiting Devices */}
            <div className="relative min-h-[380px] sm:min-h-[440px] flex items-center justify-center">
              {/* Concentric ambient orbits */}
              <div className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full border border-zinc-800 pointer-events-none" />
              <div className="absolute w-[360px] h-[360px] sm:w-[420px] sm:h-[420px] rounded-full border border-zinc-800/60 pointer-events-none" />

              {/* Central node for the illustrative family diagram */}
              <button
                onClick={() => setSelectedNode('hub')}
                className={`relative z-20 flex flex-col items-center justify-center w-32 h-32 rounded-full transition-colors duration-300 ${
                  selectedNode === 'hub'
                    ? 'bg-emerald-500 text-zinc-950 ring-4 ring-emerald-500/30'
                    : 'bg-zinc-900 border-2 border-zinc-700 hover:border-zinc-500'
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-black/20 flex items-center justify-center mb-1">
                  <ShieldCheck className="w-7 h-7 text-white" />
                </div>
                <span className="text-xs font-bold text-white tracking-wide">Propuesta ByeBut</span>
                <span className="text-[10px] text-emerald-200/80">[DEMO] Sin control activo</span>
              </button>

              {/* Node 1: Parents (Top) */}
              <button
                onClick={() => setSelectedNode('parents')}
                className={`absolute top-0 sm:top-2 flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors duration-300 ${
                  selectedNode === 'parents'
                    ? 'bg-emerald-500/15 border border-emerald-500/50'
                    : 'bg-zinc-900 border border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <span className="text-2xl">👨‍👩‍👧</span>
                <div className="text-left">
                  <div className="text-xs font-bold text-zinc-100">Padres / Guías</div>
                  <div className="text-[10px] text-emerald-400">Acuerdos propuestos</div>
                </div>
              </button>

              {/* Node 2: Laptop Juan (Bottom Left) */}
              <button
                onClick={() => setSelectedNode('laptop')}
                className={`absolute bottom-2 left-2 sm:left-6 flex items-center gap-2.5 px-4 py-2.5 rounded-lg transition-colors duration-300 ${
                  selectedNode === 'laptop'
                    ? 'bg-emerald-500/15 border border-emerald-500/50'
                    : 'bg-zinc-900 border border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Laptop className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-zinc-100">Laptop Estudio</div>
                  <div className="text-[10px] text-emerald-400">Escenario de estudio</div>
                </div>
              </button>

              {/* Node 3: Phone Sofía (Bottom Right) */}
              <button
                onClick={() => setSelectedNode('phone')}
                className={`absolute bottom-2 right-2 sm:right-6 flex items-center gap-2.5 px-4 py-2.5 rounded-lg transition-colors duration-300 ${
                  selectedNode === 'phone'
                    ? 'bg-emerald-500/15 border border-emerald-500/50'
                    : 'bg-zinc-900 border border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-zinc-100">Teléfono Móvil</div>
                  <div className="text-[10px] text-emerald-400">Rutina de descanso</div>
                </div>
              </button>

              {/* Node 4: Smart TV Sala (Right Center) */}
              <button
                onClick={() => setSelectedNode('tv')}
                className={`absolute right-0 sm:right-4 top-1/3 flex items-center gap-2.5 px-4 py-2.5 rounded-lg transition-colors duration-300 ${
                  selectedNode === 'tv'
                    ? 'bg-emerald-500/15 border border-emerald-500/50'
                    : 'bg-zinc-900 border border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Tv className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-zinc-100">Smart TV Sala</div>
                  <div className="text-[10px] text-emerald-400">Ahorro por validar</div>
                </div>
              </button>
            </div>

            {/* Explanatory Node Inspector Panel */}
            <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-6 sm:p-8">
              {selectedNode === 'hub' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-zinc-50 text-lg">
                        Hub ByeBut del Hogar
                      </h3>
                      <p className="text-xs text-emerald-400">Vista de demostración</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    La arquitectura local-first es un objetivo de diseño. Esta vista no está
                    conectada a dispositivos y no demuestra aislamiento de datos ni operación sin
                    servicios externos.
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-800">
                    <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
                      <div className="text-xs text-emerald-400 font-medium">Estado de conexión</div>
                      <div className="text-base font-bold text-zinc-100 mt-0.5">No conectado</div>
                    </div>
                    <div className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
                      <div className="text-xs text-emerald-400 font-medium">Ahorro energético</div>
                      <div className="text-base font-bold text-emerald-400 mt-0.5">Sin medir</div>
                    </div>
                  </div>
                </div>
              )}

              {selectedNode === 'parents' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">👨‍👩‍👧</span>
                    <div>
                      <h3 className="font-display font-bold text-zinc-50 text-lg">
                        Panel de los Padres
                      </h3>
                      <p className="text-xs text-emerald-400">Ejemplo ilustrativo</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    La propuesta contempla horarios familiares compartidos. El panel de esta demo no
                    configura ni ejecuta reglas en dispositivos.
                  </p>
                  <div className="p-3.5 bg-zinc-900 rounded-lg border border-zinc-800 text-xs text-zinc-300">
                    ✨ <strong className="text-zinc-100">Ejemplo de regla:</strong> horario de
                    descanso; no se ejecuta desde esta demostración.
                  </div>
                </div>
              )}

              {selectedNode === 'laptop' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                      <Laptop className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-zinc-50 text-lg">
                        Laptops & PCs de Estudio
                      </h3>
                      <p className="text-xs text-emerald-400">Escenario de estudio</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    Esta vista no supervisa actividad, recomienda pausas ni apaga equipos. El nodo
                    solo ilustra una función propuesta.
                  </p>
                </div>
              )}

              {selectedNode === 'phone' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-zinc-50 text-lg">
                        Smartphones Infantiles
                      </h3>
                      <p className="text-xs text-emerald-400">Rutina de descanso propuesta</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    La demostración no bloquea pantallas ni evalúa el sueño o la salud de menores.
                  </p>
                </div>
              )}

              {selectedNode === 'tv' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                      <Tv className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-zinc-50 text-lg">
                        Smart TV del Living
                      </h3>
                      <p className="text-xs text-emerald-400">Ahorro por validar</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    Esta vista no detecta ocupación, controla el brillo ni mide el consumo de una
                    televisión.
                  </p>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-zinc-800 flex justify-between items-center">
                <span className="text-xs text-zinc-500">Haz clic en cada nodo para explorar</span>
                <Link
                  href="/contact?plan=family-beta&type=families"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  Consultar acceso beta <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
