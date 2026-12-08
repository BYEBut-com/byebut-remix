'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useAnimation } from 'motion/react';
import { ResonanceVisualizer } from '@/components/ResonanceVisualizer';

export default function ResonanceDashboard() {
  const [activeTab, setActiveTab] = useState<'cymatics' | 'energy' | 'chaos'>('cymatics');
  const [resonanceFreq, setResonanceFreq] = useState(432); // Solfeggio frequency

  return (
    <main className="min-h-screen bg-[#030712] text-white font-sans overflow-hidden relative selection:bg-emerald-500/30">
      {/* Background ambient glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[20%] left-[20%] w-[500px] h-[500px] bg-cyan-900/20 rounded-full blur-[120px] mix-blend-screen" />
        <div className="absolute bottom-[20%] right-[20%] w-[600px] h-[600px] bg-emerald-900/20 rounded-full blur-[150px] mix-blend-screen" />
      </div>

      <div className="relative z-10 container mx-auto px-6 py-12 max-w-7xl h-screen flex flex-col">
        {/* Header */}
        <header className="flex justify-between items-center mb-8 border-b border-white/10 pb-6">
          <div>
            <motion.h1
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-4xl font-light tracking-tight text-emerald-400"
            >
              Resonance Explorer
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-gray-400 mt-2 text-sm tracking-wide uppercase"
            >
              Interactive frequency & ecology simulation
            </motion.p>
          </div>

          <div className="flex items-center gap-4">
            <div className="px-4 py-2 bg-white/5 border border-white/10 rounded-full flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-medium text-emerald-400 uppercase tracking-widest">
                Simulación visual
              </span>
            </div>
            <div className="text-xs text-zinc-400 font-mono">
              FREQ: <span className="text-emerald-400">{resonanceFreq} Hz</span>
            </div>
          </div>
        </header>

        {/* Main Content Grid */}
        <div className="grid grid-cols-12 gap-8 flex-1 min-h-0">
          {/* Left Panel - Controls & Data */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="col-span-12 lg:col-span-3 flex flex-col gap-6"
          >
            {/* Nav Tabs */}
            <div className="flex flex-col gap-2">
              {[
                { id: 'cymatics', label: 'Cymatic Rendering', icon: '🌀' },
                { id: 'energy', label: 'Energy Topology', icon: '⚡' },
                { id: 'chaos', label: 'Non-linear Chaos', icon: '🕸️' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all duration-300 ${
                    activeTab === tab.id
                      ? 'bg-cyan-900/20 border-emerald-500/50 text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.15)]'
                      : 'bg-white/5 border-white/5 text-gray-400 hover:bg-white/10'
                  }`}
                >
                  <span className="text-xl">{tab.icon}</span>
                  <span className="text-sm font-medium uppercase tracking-wider">{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Frequency Slider */}
            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl mt-auto">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">
                Harmonic Tuning
              </h3>
              <div className="mb-2 flex justify-between text-xs text-emerald-400 font-mono">
                <span>136 Hz</span>
                <span>{resonanceFreq} Hz</span>
                <span>963 Hz</span>
              </div>
              <input
                type="range"
                min="136"
                max="963"
                value={resonanceFreq}
                onChange={(e) => setResonanceFreq(Number(e.target.value))}
                className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <p className="text-[10px] text-zinc-400 mt-4 leading-relaxed">
                Adjust the base frequency to observe shifting resonance patterns in the simulated
                flora biome.
              </p>
            </div>
          </motion.div>

          {/* Center Visualization Panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="col-span-12 lg:col-span-6 bg-black/40 border border-white/10 rounded-xl relative overflow-hidden flex items-center justify-center"
          >
            {/* Interactive Canvas Visualizer */}
            <ResonanceVisualizer mode={activeTab} frequency={resonanceFreq} />

            {/* Overlay UI */}
            <div className="absolute top-4 left-4 bg-black/60 px-3 py-1.5 rounded-lg border border-white/10 text-[10px] font-mono text-emerald-400">
              {activeTab === 'cymatics' && 'MODE: CYMATIC_RESONANCE'}
              {activeTab === 'energy' && 'MODE: TOPOLOGY_MAP'}
              {activeTab === 'chaos' && 'MODE: NON_LINEAR_PREDICTION'}
            </div>

            {/* Scanline effect */}
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:100%_4px] pointer-events-none opacity-20 mix-blend-overlay"></div>
          </motion.div>

          {/* Right Panel - Metrics & Models */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 }}
            className="col-span-12 lg:col-span-3 flex flex-col gap-4"
          >
            {/* Métrica real: posición del slider de frecuencia (136–963 Hz) */}
            <div className="bg-white/5 border border-white/10 p-5 rounded-2xl">
              <h4 className="text-[10px] uppercase tracking-[0.2em] text-zinc-400 mb-1">
                Frecuencia activa
              </h4>
              <div className="text-2xl font-light text-white mb-2">
                {resonanceFreq}
                <span className="text-sm text-gray-400 ml-1">Hz</span>
              </div>
              <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-zinc-900 from-emerald-500 to-emerald-500"
                  animate={{
                    width: `${((resonanceFreq - 136) / (963 - 136)) * 100}%`,
                  }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                />
              </div>
              <p className="text-[9px] text-zinc-400 mt-2">Rango del oscilador: 136–963 Hz</p>
            </div>

            {/* Real-time Telemetry stream */}
            <div className="flex-1 bg-white/5 border border-white/10 p-5 rounded-2xl flex flex-col">
              <h4 className="text-[10px] uppercase tracking-[0.2em] text-emerald-400 mb-4 flex justify-between">
                <span>Biome Telemetry</span>
                <span className="text-emerald-400/80">SIMULACIÓN</span>
              </h4>
              <div className="flex-1 overflow-hidden relative">
                <div className="absolute inset-0 flex flex-col justify-end space-y-2 font-mono text-[9px] text-emerald-500/70">
                  <TelemetryStream frequency={resonanceFreq} mode={activeTab} />
                </div>
                {/* Fade top */}
                <div className="absolute top-0 left-0 right-0 h-12 bg-zinc-900 from-[#0e121a] to-transparent z-10" />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </main>
  );
}

// Simple Fake Telemetry Component for the demo
function TelemetryStream({ frequency, mode }: { frequency: number; mode: string }) {
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    const interval = setInterval(() => {
      const timestamp = new Date().toISOString().split('T')[1].slice(0, -1);
      let eventStr = '';

      if (mode === 'cymatics') {
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        eventStr = `NODE_RES_${Math.floor(Math.random() * 99)}: Harmonics matched at ${frequency + (Math.random() * 10 - 5).toFixed(2)}Hz`;
      } else if (mode === 'energy') {
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        eventStr = `FLUX_DELTA: ${(Math.random() * 0.05).toFixed(4)} TeV detected in canopy sector ${Math.floor(Math.random() * 10)}`;
      } else {
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        eventStr = `CHAOS_PRED: Trajectory diverging by ${Math.floor(Math.random() * 5)} degrees`;
      }

      setLogs((prev) => [...prev.slice(-15), `[${timestamp}] ${eventStr}`]);
    }, 800);

    return () => clearInterval(interval);
  }, [frequency, mode]);

  return (
    <>
      {logs.map((log, i) => (
        <div key={i} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          {log}
        </div>
      ))}
    </>
  );
}
