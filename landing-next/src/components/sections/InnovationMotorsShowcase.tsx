/**
 * InnovationMotorsShowcase - Features Section con Motores de Innovación
 *
 * Características:
 * - Cohesión visual con Innovation Hub
 * - Mostrar conexiones entre motores
 * - Interactividad hover y click
 * - Responsive perfecto
 * - Animaciones fluidas 60fps
 * - Dark mode integrado
 */

'use client';

import { useState, useEffect, useRef } from 'react';
import { useScrollEffect } from '@/hooks/useScrollEffect';
import { useInnovationPredictor } from '@/hooks/useInnovationPredictor';
import {
  COLORS,
  TYPOGRAPHY,
  getGlowShadow,
  PREMIUM_SHADOWS,
  getStaggerDelay,
} from '@/lib/design-system-v2';
import { type Segment } from '@/lib/segments';
import {
  AlertTriangle,
  Zap,
  TestTube,
  Network,
  Clock,
  Shield,
  ArrowRight,
  CheckCircle,
  Sparkles,
  Link as LinkIcon,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';

// Type definitions
type SegmentType = Segment | null;

interface InnovationMotorsShowcaseProps {
  segment?: SegmentType;
}

// Innovation Engine Extended Configuration
const INNOVATION_ENGINES = [
  {
    id: 'diana',
    name: 'DIANA',
    icon: AlertTriangle,
    color: '#ef4444',
    gradient: 'from-red-500 to-orange-500',
    description: 'Debt Intelligence & Automated Remediation',
    capabilities: [
      'Detecta deuda técnica automáticamente',
      'Prioriza remediación por impacto',
      'Sugiere refactors específicos',
      'Integración con pull requests',
    ],
    connections: ['spark', 'guardian'],
    stats: { value: '85%', label: 'debt reducida' },
  },
  {
    id: 'spark',
    name: 'SPARK',
    icon: Zap,
    color: '#eab308',
    gradient: 'from-yellow-500 to-amber-500',
    description: 'Smart Performance & Auto-Recovery',
    capabilities: [
      'Monitorea performance en tiempo real',
      'Auto-recupera de errores',
      'Optimiza recursos automáticamente',
      'Alertas predictivas',
    ],
    connections: ['diana', 'nexus', 'chronos'],
    stats: { value: '3x', label: 'mejora performance' },
  },
  {
    id: 'omni_test',
    name: 'OMNI-TEST',
    icon: TestTube,
    color: '#3b82f6',
    gradient: 'from-blue-500 to-cyan-500',
    description: 'Omni-Test Engine',
    capabilities: [
      'Ejecuta tests en paralelo',
      'Detecta tests flaky',
      'Genera coverage reports',
      'Integración CI/CD',
    ],
    connections: ['spark', 'guardian'],
    stats: { value: '99%', label: 'coverage' },
  },
  {
    id: 'nexus',
    name: 'NEXUS',
    icon: Network,
    color: '#a855f7',
    gradient: 'from-purple-500 to-pink-500',
    description: 'Mesh Router',
    capabilities: [
      'Enruta requests inteligentemente',
      'Balancea carga automáticamente',
      'Detecta cuellos de botella',
      'Optimiza latencia',
    ],
    connections: ['spark', 'chronos'],
    stats: { value: '40%', label: 'latencia reducida' },
  },
  {
    id: 'chronos',
    name: 'CHRONOS',
    icon: Clock,
    color: '#f97316',
    gradient: 'from-orange-500 to-red-500',
    description: 'Conflict Resolver',
    capabilities: [
      'Detecta conflictos de código',
      'Sugiere resoluciones automáticas',
      'Previene merge conflicts',
      'Integración con git',
    ],
    connections: ['nexus', 'diana'],
    stats: { value: '90%', label: 'conflictos resueltos' },
  },
  {
    id: 'guardian',
    name: 'GUARDIAN',
    icon: Shield,
    color: '#22c55e',
    gradient: 'from-green-500 to-emerald-500',
    description: 'Security Auditor',
    capabilities: [
      'Escanea vulnerabilidades',
      'Audita dependencias',
      'Genera reports de seguridad',
      'Compliance automático',
    ],
    connections: ['diana', 'omni_test'],
    stats: { value: '100%', label: 'compliance' },
  },
] as const;

export function InnovationMotorsShowcase({ segment }: InnovationMotorsShowcaseProps) {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const [hoveredEngine, setHoveredEngine] = useState<number | null>(null);
  const [selectedEngine, setSelectedEngine] = useState<number | null>(null);
  const [feedbackSent, setFeedbackSent] = useState<Set<number>>(new Set());
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const { elementRef: sectionRef, isVisible: sectionVisible } = useScrollEffect({
    threshold: 0.1,
  });

  // Keyboard navigation handler
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedEngine(selectedEngine === idx ? null : idx);
    } else if (e.key === 'Escape') {
      setSelectedEngine(null);
    }
  };

  // Innovation predictor integration for feedback loop
  const { sendFeedback } = useInnovationPredictor();

  useEffect(() => {
    const observers = refs.current.map((el, idx) => {
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setVisibleItems((prev) => new Set([...prev, idx]));
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach((o) => o?.disconnect());
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-t border-white/10 bg-gradient-to-b from-[#0f172a] via-[#1e293b] to-[#050811] py-24 sm:py-28 md:py-32"
    >
      {/* Background effects */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px',
          }}
        />
        {/* Ambient glows - optimized with willChange */}
        <div
          className={`absolute top-0 right-[25%] w-[400px] h-[400px] bg-[#10B981]/3 rounded-full blur-[120px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`}
          style={{ willChange: 'transform' }}
        />
        <div
          className={`absolute bottom-0 left-[15%] w-[300px] h-[300px] bg-[#a855f7]/3 rounded-full blur-[100px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`}
          style={{ transitionDelay: '0.2s', willChange: 'transform' }}
        />
      </div>

      <div
        className={`relative max-w-7xl mx-auto px-4 sm:px-6 md:px-8 transition-all duration-1000 ${sectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        {/* Section Header */}
        <div className="mb-16 max-w-3xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg" style={{ backgroundColor: `${COLORS.primary}20` }}>
              <Sparkles className="h-5 w-5" style={{ color: COLORS.primary }} />
            </div>
            <p
              className="text-xs font-semibold uppercase tracking-widest"
              style={{ color: COLORS.primary }}
            >
              Innovation Hub
            </p>
          </div>
          <h2
            className="text-4xl sm:text-5xl md:text-6xl font-bold leading-tight text-white mb-6"
            style={{
              letterSpacing: '-0.04em',
              fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
            }}
          >
            6 motores de innovación orquestados.
          </h2>
          <p
            className="text-lg text-white/70 max-w-2xl leading-relaxed"
            style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif", lineHeight: 1.7 }}
          >
            Cada motor trabaja en conjunto, detectando patrones, previniendo problemas y optimizando
            automáticamente tu ecosistema digital.
          </p>
        </div>

        {/* Engines Grid */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12"
          role="list"
          aria-label="Motores de innovación disponibles"
        >
          {INNOVATION_ENGINES.map((engine, idx) => {
            const Icon = engine.icon;
            const isVisible = visibleItems.has(idx);
            const isHovered = hoveredEngine === idx;
            const isSelected = selectedEngine === idx;

            return (
              <div
                key={engine.id}
                ref={(el) => {
                  refs.current[idx] = el;
                }}
                className={`
                  group relative rounded-2xl overflow-hidden border backdrop-blur-xl
                  transition-all duration-500 ease-out cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-emerald-500
                  ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}
                  ${isHovered || isSelected ? 'scale-[1.02] -translate-y-1' : ''}
                `}
                style={{
                  transitionDelay: getStaggerDelay(idx, 100),
                  borderColor:
                    isHovered || isSelected ? `${engine.color}60` : 'rgba(255, 255, 255, 0.1)',
                  backgroundColor:
                    isHovered || isSelected ? `${engine.color}08` : 'rgba(11, 15, 25, 0.6)',
                  boxShadow:
                    isHovered || isSelected
                      ? getGlowShadow(engine.color, 'medium')
                      : PREMIUM_SHADOWS.base,
                }}
                onMouseEnter={() => setHoveredEngine(idx)}
                onMouseLeave={() => setHoveredEngine(null)}
                onClick={() => setSelectedEngine(isSelected ? null : idx)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                role="listitem"
                tabIndex={0}
                aria-label={`${engine.name}: ${engine.description}. ${isSelected ? 'Seleccionado' : ''}`}
                aria-pressed={isSelected}
              >
                {/* Glow effect */}
                <div
                  className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-xl`}
                  style={{ backgroundColor: `${engine.color}15` }}
                />

                {/* Content */}
                <div className="relative z-10 p-6">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div
                      className="p-3 rounded-xl transition-transform duration-300 group-hover:scale-110"
                      style={{ backgroundColor: `${engine.color}20` }}
                    >
                      <Icon className="h-6 w-6" style={{ color: engine.color }} />
                    </div>
                    {isSelected && (
                      <div
                        className="px-2 py-1 rounded-full text-[10px] font-semibold text-white"
                        style={{ backgroundColor: engine.color }}
                      >
                        Activo
                      </div>
                    )}
                  </div>

                  {/* Name & Description */}
                  <h3
                    className="text-xl font-bold text-white mb-2 leading-snug"
                    style={{
                      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
                    }}
                  >
                    {engine.name}
                  </h3>
                  <p
                    className="text-sm text-white/60 mb-4 leading-relaxed"
                    style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                  >
                    {engine.description}
                  </p>

                  {/* Capabilities */}
                  <div className="space-y-2 mb-4">
                    {engine.capabilities.slice(0, 2).map((capability, capIdx) => (
                      <div key={capIdx} className="flex items-center gap-2">
                        <CheckCircle className="h-3 w-3" style={{ color: engine.color }} />
                        <span className="text-xs text-white/70">{capability}</span>
                      </div>
                    ))}
                    {engine.capabilities.length > 2 && (
                      <span className="text-xs text-white/50">
                        +{engine.capabilities.length - 2} más
                      </span>
                    )}
                  </div>

                  {/* Stats */}
                  <div
                    className="pt-4 border-t flex items-baseline gap-2"
                    style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
                  >
                    <span
                      className="text-2xl font-bold tabular-nums transition-all duration-300 group-hover:scale-110"
                      style={{ color: engine.color }}
                    >
                      {engine.stats.value}
                    </span>
                    <span className="text-xs text-white/50">{engine.stats.label}</span>
                  </div>

                  {/* Connections indicator */}
                  {engine.connections.length > 0 && (
                    <div className="mt-4 flex items-center gap-2 text-xs text-white/40">
                      <LinkIcon className="h-3 w-3" />
                      <span>
                        Conectado con: {engine.connections.map((c) => c.toUpperCase()).join(', ')}
                      </span>
                    </div>
                  )}

                  {/* Feedback UI - Shows when selected */}
                  {isSelected && !feedbackSent.has(idx) && (
                    <div
                      className="mt-4 pt-4 border-t flex items-center gap-3"
                      style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
                    >
                      <span className="text-xs text-white/50">¿Esta info te ayudó?</span>
                      <div
                        className="flex items-center gap-2"
                        role="group"
                        aria-label="Feedback sobre información"
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            sendFeedback({
                              engine: engine.id as any,
                              was_helpful: true,
                              context: { user_pattern: 'landing_showcase_click' },
                            });
                            setFeedbackSent((prev) => new Set([...prev, idx]));
                          }}
                          className="p-1.5 rounded-lg transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          style={{ backgroundColor: `${engine.color}20` }}
                          aria-label="Esta información fue útil"
                        >
                          <ThumbsUp className="h-3 w-3" style={{ color: engine.color }} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            sendFeedback({
                              engine: engine.id as any,
                              was_helpful: false,
                              context: { user_pattern: 'landing_showcase_click' },
                            });
                            setFeedbackSent((prev) => new Set([...prev, idx]));
                          }}
                          className="p-1.5 rounded-lg transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          style={{ backgroundColor: `${engine.color}20` }}
                          aria-label="Esta información no fue útil"
                        >
                          <ThumbsDown className="h-3 w-3" style={{ color: engine.color }} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feedback received indicator */}
                  {isSelected && feedbackSent.has(idx) && (
                    <div
                      className="mt-4 pt-4 border-t flex items-center gap-2 text-xs"
                      style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
                    >
                      <CheckCircle className="h-3 w-3" style={{ color: engine.color }} />
                      <span style={{ color: 'rgba(255, 255, 255, 0.6)' }}>
                        Gracias por tu feedback
                      </span>
                    </div>
                  )}
                </div>

                {/* Hover arrow */}
                <div
                  className={`absolute bottom-4 right-4 p-2 rounded-lg transition-all duration-300 ${isHovered ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2'}`}
                  style={{ backgroundColor: `${engine.color}20` }}
                >
                  <ArrowRight className="h-4 w-4" style={{ color: engine.color }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Orchestration Info */}
        <div
          className={`rounded-2xl border p-6 backdrop-blur-xl transition-all duration-700 delay-400 ${sectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          style={{
            borderColor: `${COLORS.primary}30`,
            backgroundColor: `${COLORS.primary}05`,
            boxShadow: getGlowShadow(COLORS.primary, 'subtle'),
          }}
        >
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: `${COLORS.primary}20` }}>
                <Sparkles className="h-5 w-5" style={{ color: COLORS.primary }} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">Orquestación Automática</h4>
                <p className="text-xs text-white/60">
                  Los motores se activan en cadena basándose en contexto y patrones detectados
                </p>
              </div>
            </div>
            <div className="flex-1" />
            <div className="flex items-center gap-4 text-xs text-white/50">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#ef4444' }} />
                DIANA → SPARK
              </span>
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#a855f7' }} />
                NEXUS → CHRONOS
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
