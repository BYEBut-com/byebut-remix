'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  GraduationCap,
  Home,
  UserCheck,
  Shield,
  Clock,
  Zap,
  CheckCircle,
  AlertCircle,
  Sliders,
  Sparkles,
  EyeOff,
  Flame,
  ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Scenario {
  id: string;
  name: string;
  badge: string;
  icon: React.ComponentType<any>;
  color: string;
  glow: string;
  border: string;
  targetTitle: string;
  agentTitle: string;
  description: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: 'corporate',
    name: '🏢 Empresa: Desconexión & Foco',
    badge: 'Productividad Saludable',
    icon: Building2,
    color: 'from-blue-500 to-indigo-600',
    glow: 'shadow-blue-500/10',
    border: 'border-blue-500/30',
    targetTitle: 'Laptop Corporativa del Colaborador',
    agentTitle: 'Asistente de Foco y Desconexión On-Device',
    description:
      'Crea bloques de trabajo profundo y suspende automáticamente las alertas de trabajo al finalizar la jornada laboral.',
  },
  {
    id: 'school',
    name: '🎓 Escuela: Modo Aula Activo',
    badge: 'Educación Consciente',
    icon: GraduationCap,
    color: 'from-emerald-500 to-teal-600',
    glow: 'shadow-emerald-500/10',
    border: 'border-emerald-500/30',
    targetTitle: 'Chromebook / Tablet del Estudiante',
    agentTitle: 'Regulador de Atención en el Aula',
    description:
      'El docente activa el Modo Clase con un clic: los distractores web se pausan y se prioriza la herramienta educativa.',
  },
  {
    id: 'family',
    name: '🏠 Familia: Cenas sin Pantallas',
    badge: 'Acuerdos Consensuados',
    icon: Home,
    color: 'from-orange-500 to-amber-600',
    glow: 'shadow-orange-500/10',
    border: 'border-orange-500/30',
    targetTitle: 'Dispositivos del Hogar',
    agentTitle: 'Gestor de Acuerdos Familiares',
    description:
      'Pausa coordinada para el momento de la cena o descanso nocturno. 100% privado: no lee mensajes ni monitorea contenido.',
  },
  {
    id: 'personal',
    name: '✨ Personal: Deep Work & Descanso',
    badge: 'Equilibrio Personal',
    icon: UserCheck,
    color: 'from-purple-500 to-violet-600',
    glow: 'shadow-purple-500/10',
    border: 'border-purple-500/30',
    targetTitle: 'Tu Computadora de Trabajo',
    agentTitle: 'Protector de Energía y Hábitos',
    description:
      'Separación clara entre tiempo de trabajo y tiempo libre, asegurando que cierres tu jornada a tiempo.',
  },
];

export function InteractiveDemo() {
  const [activeScenario, setActiveScenario] = useState<string>('corporate');
  const [sensitivity, setSensitivity] = useState<number>(85);
  const [simulationState, setSimulationState] = useState<
    'idle' | 'running' | 'detected' | 'notified'
  >('idle');
  const [feedItems, setFeedItems] = useState<
    Array<{ type: 'event' | 'action' | 'info'; text: string }>
  >([]);
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [screenProtected, setScreenProtected] = useState<boolean>(false);

  useEffect(() => {
    setSimulationState('idle');
    setScreenProtected(false);
    setAgentLogs([
      '🟢 Asistente de bienestar ByeBut listo en el dispositivo.',
      '🔒 Protección 100% Local-First: Cero datos enviados a servidores externos.',
      '📡 Monitoreo de hábitos y sincronía listo.',
    ]);

    if (activeScenario === 'corporate') {
      setFeedItems([
        { type: 'info', text: 'Horario laboral actual: 09:00 - 18:00 (Finalizado)' },
        { type: 'event', text: '18:05: Alerta de correo entrante en laptop de trabajo.' },
      ]);
    } else if (activeScenario === 'school') {
      setFeedItems([
        { type: 'info', text: 'Clase de Matemáticas activa: Bloque de 50 minutos' },
        { type: 'event', text: 'Intento de apertura de juego web en pestaña secundaria.' },
      ]);
    } else if (activeScenario === 'family') {
      setFeedItems([
        { type: 'info', text: "Acuerdo familiar: 'Cena sin dispositivos' (20:30 - 21:30)" },
        { type: 'event', text: '20:32: Dispositivos detectados con pantalla encendida.' },
      ]);
    } else if (activeScenario === 'personal') {
      setFeedItems([
        { type: 'info', text: 'Objetivo: 2 horas de trabajo profundo en informe' },
        { type: 'event', text: 'Intento compulsivo de abrir red social durante bloque de foco.' },
      ]);
    }
  }, [activeScenario]);

  const handleSimulate = () => {
    if (simulationState !== 'idle') return;
    setSimulationState('running');

    if (activeScenario === 'corporate') {
      setTimeout(() => {
        setFeedItems((prev) => [
          ...prev,
          {
            type: 'action',
            text: '🌙 Ritual de desconexión activado: Notificaciones de trabajo pausadas.',
          },
        ]);
        setAgentLogs((prev) => [
          ...prev,
          '🔍 Evaluando horario y política de desconexión laboral...',
          '✨ Fin de jornada alcanzado: Notificaciones de Slack y correo silenciadas.',
        ]);
        setSimulationState('detected');

        setTimeout(() => {
          setAgentLogs((prev) => [
            ...prev,
            '🛡️ Modo Descanso Saludable activo en la laptop.',
            '📊 Métrica agregada registrada: +1 hora de descanso real para el colaborador.',
            '✅ 100% Privado — Sin monitoreo de actividad privada.',
          ]);
          setScreenProtected(true);
          setSimulationState('notified');
        }, 1000);
      }, 800);
    } else if (activeScenario === 'school') {
      setTimeout(() => {
        setFeedItems((prev) => [
          ...prev,
          {
            type: 'action',
            text: '📚 Pestaña de juego pausada. Redirigiendo a libro digital de clase.',
          },
        ]);
        setAgentLogs((prev) => [
          ...prev,
          '🔍 Verificando políticas del Modo Clase...',
          '⚠️ Intento de distracción en horario lectivo detectado.',
        ]);
        setSimulationState('detected');

        setTimeout(() => {
          setAgentLogs((prev) => [
            ...prev,
            '🔒 Foco guiado: Aplicación educativa priorizada.',
            '🎉 +10 Puntos de concentración ganados para el grupo.',
            '✅ Atención recuperada sin castigo, mediante foco guiado.',
          ]);
          setScreenProtected(true);
          setSimulationState('notified');
        }, 1000);
      }, 800);
    } else if (activeScenario === 'family') {
      setTimeout(() => {
        setFeedItems((prev) => [
          ...prev,
          {
            type: 'action',
            text: '🍽️ Pausa familiar activada: Modo convivencia en todos los dispositivos.',
          },
        ]);
        setAgentLogs((prev) => [
          ...prev,
          '🔍 Horario de Cena Familiar detectado según acuerdo familiar...',
          '✨ Pausa suave iniciada en celulares y tablets.',
        ]);
        setSimulationState('detected');

        setTimeout(() => {
          setAgentLogs((prev) => [
            ...prev,
            '🔥 Racha familiar extendida a 8 días consecutivos de cenas juntos.',
            "🏆 Medalla 'Tiempo en Familia' desbloqueada.",
            '✅ Privacidad absoluta garantizada.',
          ]);
          setScreenProtected(true);
          setSimulationState('notified');
        }, 1000);
      }, 800);
    } else if (activeScenario === 'personal') {
      setTimeout(() => {
        setFeedItems((prev) => [
          ...prev,
          {
            type: 'action',
            text: '🧘 Pausa de 10 segundos para respirar: Modo Deep Work protegido.',
          },
        ]);
        setAgentLogs((prev) => [
          ...prev,
          '🔍 Detectando patrón de micro-distracción compulsiva...',
          '⚡ Bloqueador de impulso activo: Redirigiendo a tu meta actual.',
        ]);
        setSimulationState('detected');

        setTimeout(() => {
          setAgentLogs((prev) => [
            ...prev,
            '🎯 Sesión de trabajo profundo de 45 minutos completada con éxito.',
            '📊 +25 Puntos de bienestar acumulados en tu dashboard.',
            '✅ Foco recuperado con éxito.',
          ]);
          setScreenProtected(true);
          setSimulationState('notified');
        }, 1000);
      }, 800);
    }
  };

  const currentScenario = SCENARIOS.find((s) => s.id === activeScenario)!;

  return (
    <section
      className="py-24 bg-slate-900 text-white relative overflow-hidden font-sans border-t border-b border-slate-800"
      id="interactive-demo"
    >
      {/* Dynamic light glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-gradient-to-r from-blue-500/5 to-violet-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Title */}
        <div className="text-center max-w-3xl mx-auto mb-14 space-y-3">
          <span className="px-3.5 py-1 rounded-full text-xs font-bold tracking-wider text-blue-400 bg-blue-500/10 border border-blue-500/20 uppercase">
            EXPERIENCIA UNIVERSAL EN VIVO
          </span>
          <h2 className="text-3xl md:text-5xl font-black font-display tracking-tight text-white leading-tight">
            Simulador de <span className="text-gradient">Bienestar y Hábitos</span>
          </h2>
          <p className="text-slate-400 text-base md:text-lg font-light leading-relaxed">
            Comprueba cómo ByeBut regula el tiempo de pantalla y fomenta el foco positivo en
            cualquier contexto, con tecnología 100% privada on-device.
          </p>
        </div>

        {/* Tab Scenario Selectors */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl mx-auto mb-10">
          {SCENARIOS.map((scenario) => {
            const Icon = scenario.icon;
            const isActive = activeScenario === scenario.id;
            return (
              <button
                key={scenario.id}
                onClick={() => setActiveScenario(scenario.id)}
                className={`p-3.5 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? `bg-gradient-to-br ${scenario.color} text-white shadow-lg border-white/20 scale-[1.02]`
                    : 'bg-slate-800/40 border-slate-700/60 text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/20">
                    {scenario.badge}
                  </span>
                </div>
                <p className="font-bold text-xs leading-snug">{scenario.name.split(':')[0]}</p>
              </button>
            );
          })}
        </div>

        {/* Interactive Dual Panel Simulation Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl mx-auto items-stretch">
          {/* Left Panel: Target Device Screen */}
          <div className="lg:col-span-6 bg-slate-950/90 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between shadow-2xl relative overflow-hidden">
            <div>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-400" />
                  <h4 className="font-bold text-sm text-white">{currentScenario.targetTitle}</h4>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">Pantalla Activa</span>
              </div>

              {/* Feed items */}
              <div className="space-y-3 mb-6">
                {feedItems.map((item, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                      item.type === 'action'
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-semibold'
                        : item.type === 'event'
                          ? 'bg-amber-500/10 border border-amber-500/20 text-amber-300'
                          : 'bg-slate-800/60 border border-slate-700/50 text-slate-300'
                    }`}
                  >
                    {item.text}
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Trigger Button */}
            <div>
              <button
                onClick={handleSimulate}
                disabled={simulationState !== 'idle'}
                className={`w-full py-3.5 rounded-2xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
                  simulationState === 'idle'
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/25 hover:scale-[1.02]'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {simulationState === 'idle' && (
                  <>
                    <span>Simular Evento de Bienestar</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
                {simulationState === 'running' && <span>Analizando hábitos locales...</span>}
                {simulationState === 'detected' && <span>Aplicando ajuste saludable...</span>}
                {simulationState === 'notified' && (
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle className="w-4 h-4" /> ¡Hábito saludable completado!
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Right Panel: On-Device Intelligence Engine */}
          <div className="lg:col-span-6 bg-slate-950/90 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between shadow-2xl">
            <div>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <h4 className="font-bold text-sm text-white">{currentScenario.agentTitle}</h4>
                </div>
                <span className="text-[11px] text-emerald-400 font-mono">100% On-Device</span>
              </div>

              {/* Console Logs */}
              <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 font-mono text-xs text-slate-300 space-y-2 min-h-[160px]">
                {agentLogs.map((log, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="leading-relaxed"
                  >
                    {log}
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Privacy Badge */}
            <div className="mt-4 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <EyeOff className="w-4 h-4 text-blue-400" />
                <span>Sin servidores externos intermediarios</span>
              </div>
              <span className="text-slate-500 font-bold">Local-First</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
