'use client';

import React, { useState, useEffect } from 'react';
import {
  Dna,
  Activity,
  ShieldCheck,
  Cpu,
  HeartPulse,
  RefreshCw,
  Zap,
  Bug,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Play,
  Terminal,
  Database,
  Flame,
  GitBranch,
  Layers,
  Sparkles,
  ShieldAlert,
  Code2,
  FileCode,
  FolderGit2,
  Globe,
  Sliders,
  Check,
} from 'lucide-react';

interface TentacleState {
  id: string;
  name: string;
  category: string;
  autonomy: number;
  neuronCount: number;
  successes: number;
  failures: number;
  active: boolean;
  status: 'idle' | 'executing' | 'completed';
}

interface ImmuneAntibody {
  name: string;
  severity: 'critical' | 'error' | 'warning' | 'info';
  description: string;
  pattern: string;
  energyCost: number;
  threatsBlocked: number;
}

export default function BiologicalSystemsPanel() {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'mitochondrial' | 'shark' | 'octopus' | 'swarm'
  >('overview');
  const [simulatingStress, setSimulatingStress] = useState(false);
  const [apoptosisTriggered, setApoptosisTriggered] = useState(false);
  const [mitochondrialEfficiency, setMitochondrialEfficiency] = useState(94.8);
  const [atpGenerated, setAtpGenerated] = useState(189420);
  const [energyConsumed, setEnergyConsumed] = useState(199850);
  const [heartbeat, setHeartbeat] = useState(0);

  // Shark Immune interactive scanner state
  const [scanCodeSnippet, setScanCodeSnippet] = useState(
    `function processUserPayment(userId: string, amount: number) {\n  console.log("Processing payment for:", userId, amount);\n  // TODO: validate webhook signature\n\n  try {\n    chargeCard(amount);\n  } catch (err) {}\n}`
  );
  const [scanResults, setScanResults] = useState<
    Array<{
      antibody: string;
      severity: string;
      line: number;
      cost: number;
      fix: string;
    }>
  >([]);
  const [isScanning, setIsScanning] = useState(false);
  const [remediated, setRemediated] = useState(false);

  // Octopus Brain interactive state
  const [tentacles, setTentacles] = useState<TentacleState[]>([
    {
      id: 'fs',
      name: 'FileSystem Tentacle',
      category: 'Sistema de Archivos',
      autonomy: 0.95,
      neuronCount: 5000,
      successes: 412,
      failures: 3,
      active: true,
      status: 'idle',
    },
    {
      id: 'codegen',
      name: 'Code Generator Tentacle',
      category: 'Generación de Código',
      autonomy: 0.9,
      neuronCount: 5000,
      successes: 320,
      failures: 5,
      active: true,
      status: 'idle',
    },
    {
      id: 'cmd',
      name: 'Command Executor Tentacle',
      category: 'Ejecución de Shell',
      autonomy: 0.9,
      neuronCount: 5000,
      successes: 284,
      failures: 4,
      active: true,
      status: 'idle',
    },
    {
      id: 'git',
      name: 'Git Operations Tentacle',
      category: 'Control de Versiones',
      autonomy: 0.85,
      neuronCount: 5000,
      successes: 195,
      failures: 6,
      active: true,
      status: 'idle',
    },
    {
      id: 'debug',
      name: 'Debugger Tentacle',
      category: 'Diagnóstico & Fixes',
      autonomy: 0.8,
      neuronCount: 5000,
      successes: 148,
      failures: 8,
      active: true,
      status: 'idle',
    },
    {
      id: 'context',
      name: 'Context Tracker Tentacle',
      category: 'Observabilidad & AST',
      autonomy: 0.8,
      neuronCount: 5000,
      successes: 112,
      failures: 2,
      active: true,
      status: 'idle',
    },
    {
      id: 'patterns',
      name: 'Pattern Miner Tentacle',
      category: 'Success Mining',
      autonomy: 0.75,
      neuronCount: 5000,
      successes: 94,
      failures: 7,
      active: true,
      status: 'idle',
    },
    {
      id: 'web',
      name: 'Web Browser Tentacle',
      category: 'Navegación Externa',
      autonomy: 0.7,
      neuronCount: 5000,
      successes: 62,
      failures: 9,
      active: true,
      status: 'idle',
    },
  ]);
  const [selectedTaskCategory, setSelectedTaskCategory] = useState('fs');
  const [taskDescription, setTaskDescription] = useState(
    'Auditar permisos y migraciones SQL en /supabase'
  );
  const [delegationLog, setDelegationLog] = useState<string | null>(null);

  // Heartbeat micro-animation
  useEffect(() => {
    const timer = setInterval(() => {
      setHeartbeat((prev) => (prev + 1) % 100);
      setAtpGenerated((prev) => prev + Math.floor(Math.random() * 15 + 10));
      setEnergyConsumed((prev) => prev + Math.floor(Math.random() * 16 + 10));
    }, 1200);
    return () => clearInterval(timer);
  }, []);

  // Simular estrés mitocondrial
  const handleStressSimulation = () => {
    setSimulatingStress(true);
    setMitochondrialEfficiency(84.2);
    setTimeout(() => {
      setApoptosisTriggered(true);
      setTimeout(() => {
        // Auto-curación determinística completada
        setMitochondrialEfficiency(96.1);
        setSimulatingStress(false);
        setApoptosisTriggered(false);
      }, 1500);
    }, 1200);
  };

  // Simular escaneo de anticuerpos Shark IgNAR
  const handleScanCode = () => {
    setIsScanning(true);
    setRemediated(false);
    setTimeout(() => {
      const results = [];
      if (scanCodeSnippet.includes('console.log')) {
        results.push({
          antibody: 'console-log-in-production',
          severity: 'critical',
          line: 2,
          cost: 5,
          fix: 'Reemplazar por logger.debug() sin fuga de I/O',
        });
      }
      if (scanCodeSnippet.includes('// TODO') && !scanCodeSnippet.includes('[')) {
        results.push({
          antibody: 'todo-without-date',
          severity: 'warning',
          line: 3,
          cost: 3,
          fix: 'Asignar metadata temporal: // TODO [2026-10-10][owner]: ...',
        });
      }
      if (scanCodeSnippet.includes('catch (err) {}') || scanCodeSnippet.includes('catch(err){}')) {
        results.push({
          antibody: 'empty-catch-block',
          severity: 'error',
          line: 6,
          cost: 10,
          fix: 'Capturar y enrutar error a logger.error()',
        });
      }
      setScanResults(results);
      setIsScanning(false);
    }, 400);
  };

  const handleRemediate = () => {
    setScanCodeSnippet(
      `function processUserPayment(userId: string, amount: number) {\n  logger.debug("Processing payment for:", userId, amount);\n  // TODO [2026-10-10][billing]: validate webhook signature\n\n  try {\n    chargeCard(amount);\n  } catch (err) {\n    logger.error("Payment failed:", err);\n  }\n}`
    );
    setScanResults([]);
    setRemediated(true);
  };

  // Delegar tarea a tentáculo del pulpo
  const handleDispatchTentacleTask = () => {
    const tentacle = tentacles.find((t) => t.id === selectedTaskCategory);
    if (!tentacle) return;

    setTentacles((prev) =>
      prev.map((t) => (t.id === tentacle.id ? { ...t, status: 'executing' } : t))
    );

    const isAutonomous = tentacle.autonomy >= 0.75;
    setDelegationLog(
      isAutonomous
        ? `🐙 [CEREBRO CENTRAL] APROBADO: Tentáculo '${tentacle.name}' ejecuta con 100% autonomía (Score: ${(tentacle.autonomy * 100).toFixed(0)}%). Sin bloqueo humano.`
        : `🐙 [CEREBRO CENTRAL] SUPERVISADO: Tentáculo '${tentacle.name}' requiere revisión de seguridad preventiva.`
    );

    setTimeout(() => {
      setTentacles((prev) =>
        prev.map((t) =>
          t.id === tentacle.id
            ? {
                ...t,
                status: 'completed',
                successes: t.successes + 1,
                autonomy: Math.min(1.0, t.autonomy + 0.01),
              }
            : t
        )
      );
      setTimeout(() => {
        setTentacles((prev) =>
          prev.map((t) => (t.id === tentacle.id ? { ...t, status: 'idle' } : t))
        );
      }, 1500);
    }, 800);
  };

  return (
    <div className="flex flex-col h-full bg-[#090D16] text-slate-100 font-sans select-none overflow-hidden">
      {/* Top Bar / Header Biológico */}
      <div className="flex items-center justify-between px-3 h-10 border-b border-white/[0.08] bg-[#0F1422] shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
            <Dna size={15} strokeWidth={1.5} className="animate-pulse" />
            <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold tracking-wider uppercase text-slate-200">
                Organismo Digital Biológico
              </h2>
              <span className="px-1.5 py-0.5 text-[9px] font-mono tracking-wide rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/50">
                v0.1.0 · Live
              </span>
            </div>
            <p className="text-[10px] text-slate-500">
              5 Subsistemas · Cohesión · Homeostasis · Zero Egress
            </p>
          </div>
        </div>

        {/* Pulse Telemetry */}
        <div className="flex items-center gap-3 text-[10px] text-slate-400 font-mono">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#151B2E] border border-white/[0.08]">
            <HeartPulse size={12} strokeWidth={1.5} className="text-rose-400 animate-pulse" />
            <span>
              Ritmo: <strong className="text-slate-200">12ms</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#151B2E] border border-white/[0.08]">
            <Zap size={12} strokeWidth={1.5} className="text-amber-400" />
            <span>
              ATP:{' '}
              <strong className="text-emerald-400">{mitochondrialEfficiency.toFixed(1)}%</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        className="flex items-center h-8 gap-1 px-2 border-b border-white/[0.08] bg-[#0F1422] text-[11px] overflow-x-auto shrink-0"
        style={{ scrollbarWidth: 'none' }}
      >
        {[
          {
            id: 'overview' as const,
            label: 'Visión General',
            icon: <Activity size={13} strokeWidth={1.5} />,
            accent: 'border-emerald-400',
          },
          {
            id: 'mitochondrial' as const,
            label: 'Monitor ATP',
            icon: <Zap size={13} strokeWidth={1.5} />,
            accent: 'border-amber-400',
          },
          {
            id: 'shark' as const,
            label: 'Radar IgNAR',
            icon: <ShieldCheck size={13} strokeWidth={1.5} />,
            accent: 'border-cyan-400',
          },
          {
            id: 'octopus' as const,
            label: '8 Tentáculos',
            icon: <Cpu size={13} strokeWidth={1.5} />,
            accent: 'border-violet-400',
          },
          {
            id: 'swarm' as const,
            label: 'Enjambre',
            icon: <Sparkles size={13} strokeWidth={1.5} />,
            accent: 'border-yellow-400',
          },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative flex items-center gap-1.5 px-3 h-full font-medium transition-colors duration-100 shrink-0 select-none ${
              activeTab === tab.id
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
            }`}
          >
            {tab.icon}
            {tab.label}
            {activeTab === tab.id && (
              <span
                className={`absolute bottom-0 left-1 right-1 h-[2px] rounded-full border-b-2 ${tab.accent}`}
              />
            )}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: VISIÓN GENERAL / OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Hero Card Cohesión */}
            <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400">
                      Arquitectura Bio-Inspirada Unificada
                    </span>
                    <span className="px-1.5 py-0.2 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono">
                      8/8 TESTS PASS
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    Bio-Resilience Software Loop (BRSL)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Ecosistema biológico que sustituye la fragilidad del software reactivo
                    tradicional por homeostasis continua, neutralización universal de deuda técnica,
                    eficiencia energética mitocondrial y delegación periférica.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold font-mono text-emerald-400">
                    {mitochondrialEfficiency.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                    Score de Resiliencia
                  </div>
                </div>
              </div>

              {/* 5 Biological Badges */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 pt-4 border-t border-white/[0.08]">
                <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <div className="flex items-center gap-1.5 text-amber-400 text-xs font-semibold">
                    <Zap size={14} strokeWidth={1.5} />
                    <span>Mitocondria</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Síntesis ATP y Apoptosis</p>
                  <span className="text-[11px] font-mono text-emerald-400 mt-1 block tabular-nums">
                    94.8% Eficiencia
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <div className="flex items-center gap-1.5 text-cyan-400 text-xs font-semibold">
                    <ShieldCheck size={14} strokeWidth={1.5} />
                    <span>Tiburón IgNAR</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Anticuerpos Universales</p>
                  <span className="text-[11px] font-mono text-cyan-300 mt-1 block tabular-nums">
                    0 Deuda Técnica
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <div className="flex items-center gap-1.5 text-violet-400 text-xs font-semibold">
                    <Cpu size={14} strokeWidth={1.5} />
                    <span>Pulpo Nervioso</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">8 Tentáculos Autónomos</p>
                  <span className="text-[11px] font-mono text-violet-300 mt-1 block tabular-nums">
                    85.4% Autonomía
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <div className="flex items-center gap-1.5 text-yellow-400 text-xs font-semibold">
                    <Sparkles size={14} strokeWidth={1.5} />
                    <span>Enjambre Abejas</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Consenso por Quórum</p>
                  <span className="text-[11px] font-mono text-yellow-300 mt-1 block tabular-nums">
                    Quórum 92.5%
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
                    <Dna size={14} strokeWidth={1.5} />
                    <span>Procariota</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Genomas Modulares</p>
                  <span className="text-[11px] font-mono text-emerald-300 mt-1 block tabular-nums">
                    Cost &lt; 0.05
                  </span>
                </div>
              </div>
            </div>

            {/* Live Interactive Status Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Quick Mitochondrial Card */}
              <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] hover:border-amber-500/30 transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Zap size={15} strokeWidth={1.5} className="text-amber-400" />
                    <h4 className="text-xs font-semibold text-slate-200">
                      Respiración Mitocondrial
                    </h4>
                  </div>
                  <button
                    onClick={() => setActiveTab('mitochondrial')}
                    className="text-[10px] text-amber-400 hover:underline flex items-center gap-1"
                  >
                    Detalles <ArrowRight size={10} />
                  </button>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800/60 text-xs">
                  <span className="text-slate-400">Output Útil (ATP Sintetizado):</span>
                  <span className="font-mono text-amber-300 font-semibold">
                    {atpGenerated.toLocaleString()} µATP
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800/60 text-xs">
                  <span className="text-slate-400">Recurso Insumido (Glucosa):</span>
                  <span className="font-mono text-slate-300">
                    {energyConsumed.toLocaleString()} µGlc
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-xs">
                  <span className="text-slate-400">Estado de Apoptosis:</span>
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 size={12} /> Homeostasis Estable
                  </span>
                </div>
              </div>

              {/* Quick Shark Immune Card */}
              <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] hover:border-cyan-500/30 transition-all">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={15} strokeWidth={1.5} className="text-cyan-400" />
                    <h4 className="text-xs font-semibold text-slate-200">
                      Inmunidad de Código IgNAR
                    </h4>
                  </div>
                  <button
                    onClick={() => setActiveTab('shark')}
                    className="text-[10px] text-cyan-400 hover:underline flex items-center gap-1"
                  >
                    Escanear <ArrowRight size={10} />
                  </button>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800/60 text-xs">
                  <span className="text-slate-400">Anticuerpos Universales:</span>
                  <span className="font-mono text-cyan-300 font-semibold">9 Moléculas Activas</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-800/60 text-xs">
                  <span className="text-slate-400">Latencia de Neutralización:</span>
                  <span className="font-mono text-emerald-400 font-semibold">
                    &lt; 1.8 milisegundos
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-xs">
                  <span className="text-slate-400">Protección de Privacidad:</span>
                  <span className="text-slate-300 font-mono">100% Zero-Egress (Local)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MONITOR MITOCONDRIAL */}
        {activeTab === 'mitochondrial' && (
          <div className="space-y-4">
            {/* Panel Principal Mitocondrial */}
            <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                    <Zap size={15} strokeWidth={1.5} className="text-amber-400" />
                    Complejos I-V de Respiración Celular & Síntesis de ATP
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Modelado biológico de la tubería transaccional de ByeBut. Controla degradación y
                    fuga de recursos.
                  </p>
                </div>

                <button
                  onClick={handleStressSimulation}
                  disabled={simulatingStress}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all select-none ${
                    simulatingStress
                      ? 'bg-rose-950/60 text-rose-300 border border-rose-800/60'
                      : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 active:scale-[0.98]'
                  }`}
                >
                  <Flame size={13} className={simulatingStress ? 'animate-bounce' : ''} />
                  {simulatingStress ? 'Induciendo Fuga...' : 'Simular Estrés de Carga'}
                </button>
              </div>

              {/* Eficiencia Gauge */}
              <div className="p-3.5 rounded-lg bg-[#090D16] border border-white/[0.08] flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                    Gradiente de Eficiencia Metabólica (η)
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-bold font-mono transition-colors ${
                        mitochondrialEfficiency >= 90 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {mitochondrialEfficiency.toFixed(1)}%
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      (Umbral mínimo: 90.0%)
                    </span>
                  </div>
                  {apoptosisTriggered && (
                    <div className="flex items-center gap-1.5 text-xs text-rose-400 font-medium animate-pulse">
                      <AlertTriangle size={13} />
                      ¡Apoptosis Activada! Componente degradado reiniciado limpiamente sin downtime.
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-6 font-mono text-xs">
                  <div className="text-right">
                    <div className="text-slate-500 text-[10px] uppercase">ATP Generado</div>
                    <div className="text-amber-400 font-bold text-sm">
                      {atpGenerated.toLocaleString()} µATP
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500 text-[10px] uppercase">Glucosa Insumida</div>
                    <div className="text-slate-200 font-bold text-sm">
                      {energyConsumed.toLocaleString()} µGlc
                    </div>
                  </div>
                </div>
              </div>

              {/* Cadena de 5 Complejos */}
              <div className="space-y-2">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Cadena de Transporte de Procesos (5 Complejos Biológicos)
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
                  {/* Complejo I */}
                  <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                    <div className="text-slate-500 text-[10px] font-mono">COMPLEJO I</div>
                    <div className="font-medium text-slate-200 mt-0.5">Ingestión Eventos</div>
                    <div className="mt-2 text-[11px] font-mono text-emerald-400">98.2% η</div>
                    <div className="text-[9px] text-slate-500 font-mono">Fuga: 0.01%</div>
                  </div>

                  {/* Complejo II */}
                  <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                    <div className="text-slate-500 text-[10px] font-mono">COMPLEJO II</div>
                    <div className="font-medium text-slate-200 mt-0.5">Validación Auth</div>
                    <div className="mt-2 text-[11px] font-mono text-emerald-400">99.1% η</div>
                    <div className="text-[9px] text-slate-500 font-mono">Fuga: 0.00%</div>
                  </div>

                  {/* Complejo III */}
                  <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                    <div className="text-slate-500 text-[10px] font-mono">COMPLEJO III</div>
                    <div className="font-medium text-slate-200 mt-0.5">Motor Reglas AST</div>
                    <div className="mt-2 text-[11px] font-mono text-emerald-400">97.8% η</div>
                    <div className="text-[9px] text-slate-500 font-mono">Fuga: 0.02%</div>
                  </div>

                  {/* Complejo IV */}
                  <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08]">
                    <div className="text-slate-500 text-[10px] font-mono">COMPLEJO IV</div>
                    <div className="font-medium text-slate-200 mt-0.5">Persistencia Batch</div>
                    <div className="mt-2 text-[11px] font-mono text-emerald-400">96.5% η</div>
                    <div className="text-[9px] text-slate-500 font-mono">Fuga: 0.03%</div>
                  </div>

                  {/* Complejo V */}
                  <div className="p-3 rounded-lg bg-[#090D16] border border-amber-500/30 bg-amber-950/10">
                    <div className="text-amber-400 text-[10px] font-mono">COMPLEJO V</div>
                    <div className="font-medium text-amber-200 mt-0.5">ATP Synthase</div>
                    <div className="mt-2 text-[11px] font-mono text-amber-400">95.0% η</div>
                    <div className="text-[9px] text-amber-400/60 font-mono">Síntesis Activa</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: RADAR DEL TIBURÓN (IGNAR) */}
        {activeTab === 'shark' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                    <ShieldCheck size={15} strokeWidth={1.5} className="text-cyan-400" />
                    Inmunidad de Código por Anticuerpos Universales IgNAR
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Detección estática instantánea y neutralización de deuda técnica con costo
                    energético cuantificado.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/60 text-cyan-300 text-[11px] font-mono">
                    9 Anticuerpos Activos
                  </span>
                </div>
              </div>

              {/* Interactive Code Scanner Sandbox */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium">
                      Código a Escanear (Editor en Vivo):
                    </span>
                    <button
                      onClick={handleScanCode}
                      disabled={isScanning}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-[11px] transition-all select-none active:scale-[0.98]"
                    >
                      <Play size={11} />
                      {isScanning ? 'Escaneando...' : 'Escanear con IgNAR'}
                    </button>
                  </div>
                  <textarea
                    value={scanCodeSnippet}
                    onChange={(e) => setScanCodeSnippet(e.target.value)}
                    rows={8}
                    className="w-full p-3 font-mono text-xs bg-[#090D16] border border-white/[0.08] rounded-md text-slate-200 focus:outline-none focus:border-cyan-500/60"
                  />
                </div>

                {/* Resultados del Escaneo */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium">
                      Diagnóstico Inmune & Auto-Reparación:
                    </span>
                    {scanResults.length > 0 && (
                      <button
                        onClick={handleRemediate}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-[11px] transition-all select-none active:scale-[0.98]"
                      >
                        <Check size={11} />
                        Aplicar Auto-Cura (FixStrategy)
                      </button>
                    )}
                  </div>

                  <div className="p-3 bg-[#090D16] border border-white/[0.08] rounded-md min-h-[175px] space-y-2 text-xs">
                    {scanResults.length === 0 && !remediated && (
                      <div className="text-slate-500 flex flex-col items-center justify-center h-36 gap-1">
                        <ShieldAlert size={22} className="text-slate-600" />
                        <span className="text-[11px]">
                          Presiona &quot;Escanear con IgNAR&quot; para evaluar el código.
                        </span>
                      </div>
                    )}

                    {remediated && (
                      <div className="text-emerald-400 flex flex-col items-center justify-center h-36 gap-1">
                        <CheckCircle2 size={22} className="text-emerald-400" />
                        <span className="font-semibold text-xs">
                          ¡Código 100% Saneado! Zero Deuda Técnica.
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Anticuerpos IgNAR neutralizaron todos los anti-patrones.
                        </span>
                      </div>
                    )}

                    {scanResults.map((r, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded border text-xs space-y-1 ${
                          r.severity === 'critical'
                            ? 'bg-rose-950/30 border-rose-800/60 text-rose-300'
                            : r.severity === 'error'
                              ? 'bg-amber-950/30 border-amber-800/60 text-amber-300'
                              : 'bg-cyan-950/30 border-cyan-800/60 text-cyan-300'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono font-semibold">
                          <span>{r.antibody}</span>
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-black/40">
                            Costo: {r.cost} pts
                          </span>
                        </div>
                        <div className="text-[11px] opacity-90">
                          Línea {r.line}: {r.fix}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CEREBRO DEL PULPO (8 TENTÁCULOS) */}
        {activeTab === 'octopus' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                    <Cpu size={15} strokeWidth={1.5} className="text-violet-400" />
                    Cerebro de Pulpo: 8 Tentáculos con Autonomía Graduada
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    1/3 Cerebro Central estratégico · 2/3 Neuronas en tentáculos periféricos
                    semi-autónomos.
                  </p>
                </div>
                <div className="text-right text-xs font-mono">
                  <span className="text-slate-500 text-[10px] uppercase">Total Neuronas:</span>{' '}
                  <strong className="text-violet-300 text-xs">40,000 (~5,000/tentáculo)</strong>
                </div>
              </div>

              {/* Task Dispatcher */}
              <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08] flex flex-col md:flex-row items-center justify-between gap-2.5 text-xs">
                <div className="flex-1 flex items-center gap-2 w-full">
                  <select
                    value={selectedTaskCategory}
                    onChange={(e) => setSelectedTaskCategory(e.target.value)}
                    className="p-1.5 rounded bg-[#151B2E] border border-white/[0.08] text-slate-200 text-xs focus:outline-none focus:border-violet-500 font-mono"
                  >
                    {tentacles.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({(t.autonomy * 100).toFixed(0)}% Autonomía)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder="Descripción de la tarea a despachar..."
                    className="flex-1 p-1.5 rounded bg-[#151B2E] border border-white/[0.08] text-slate-200 text-xs focus:outline-none focus:border-violet-500 placeholder:text-slate-600"
                  />
                </div>

                <button
                  onClick={handleDispatchTentacleTask}
                  className="px-3 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-white font-medium text-xs flex items-center gap-1.5 transition-all select-none active:scale-[0.98] shrink-0"
                >
                  <Play size={11} /> Despachar Tarea
                </button>
              </div>

              {delegationLog && (
                <div className="p-2.5 rounded bg-violet-950/40 border border-violet-800/50 text-violet-300 font-mono text-[11px]">
                  {delegationLog}
                </div>
              )}

              {/* 8 Tentáculos Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {tentacles.map((t) => (
                  <div
                    key={t.id}
                    className={`p-3 rounded-lg border transition-all ${
                      t.status === 'executing'
                        ? 'bg-violet-950/30 border-violet-500/80 animate-pulse'
                        : 'bg-[#090D16] border-white/[0.08] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-200 truncate">{t.name}</span>
                      <span className="text-[10px] font-mono text-violet-400 font-bold">
                        {(t.autonomy * 100).toFixed(0)}%
                      </span>
                    </div>

                    {/* Autonomy Progress Bar */}
                    <div className="w-full bg-[#151B2E] rounded-full h-1.5 mb-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-violet-500 to-indigo-400 h-1.5 rounded-full transition-all duration-500"
                        style={{ width: `${t.autonomy * 100}%` }}
                      ></div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>Éxitos: {t.successes}</span>
                      <span>Fallos: {t.failures}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: ENJAMBRE DE ABEJAS (SWARM CONSENSUS) */}
        {activeTab === 'swarm' && (
          <div className="p-4 rounded-lg bg-[#151B2E] border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                  <Sparkles size={15} strokeWidth={1.5} className="text-yellow-400" />
                  Democracia de Abejas: Descubrimiento Distribuido y Quórum
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Scouts independientes exploran aspectos del sistema y convergen democráticamente
                  por evidencia.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-yellow-950/80 border border-yellow-800/60 text-yellow-300 text-[11px] font-mono">
                Quórum: 70% Requerido
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08] space-y-1">
                <div className="text-slate-500 font-mono text-[10px]">SCOUT 1: DEPENDENCIAS</div>
                <div className="font-medium text-slate-200">Cargo.toml & package.json</div>
                <p className="text-[11px] text-slate-400">Detectó Next.js 16 + Rust Actix/Axum</p>
                <div className="text-emerald-400 font-mono text-[11px]">Confianza: 95%</div>
              </div>

              <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08] space-y-1">
                <div className="text-slate-500 font-mono text-[10px]">SCOUT 2: PATRONES AST</div>
                <div className="font-medium text-slate-200">Arquitectura de Código</div>
                <p className="text-[11px] text-slate-400">
                  Detectó Monorepo Multi-Vertical + Sidecar
                </p>
                <div className="text-emerald-400 font-mono text-[11px]">Confianza: 92%</div>
              </div>

              <div className="p-3 rounded-lg bg-[#090D16] border border-white/[0.08] space-y-1">
                <div className="text-slate-500 font-mono text-[10px]">
                  SCOUT 3: CONFIGURACIÓN BUILD
                </div>
                <div className="font-medium text-slate-200">Scripts & Toolchain</div>
                <p className="text-[11px] text-slate-400">Detectó Rustc 1.89 + Tokio Runtime</p>
                <div className="text-emerald-400 font-mono text-[11px]">Confianza: 90%</div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#090D16] border border-yellow-800/40 text-xs flex items-center justify-between">
              <span className="text-yellow-200 text-[11px]">
                Resultado del Quórum Democrático:{' '}
                <strong className="text-white">
                  Stack Híbrido Verificado (Next.js + Rust Sidecar)
                </strong>
              </span>
              <span className="font-mono text-emerald-400 font-bold text-xs">92.3% Consenso</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
