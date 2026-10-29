'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronRight, Sparkles, Target, TrendingUp, Award } from 'lucide-react';

interface Segment {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  gradient: string;
  stats: { label: string; value: string }[];
  ctaText: string;
  ctaUrl: string;
  features: string[];
}

const segments: Segment[] = [
  {
    id: 'families',
    title: 'Familias',
    description: 'Control parental para crear hábitos digitales saludables en el hogar',
    icon: <Sparkles className="w-8 h-8" />,
    color: 'text-emerald-600',
    gradient: 'from-emerald-50 to-teal-50',
    stats: [
      { label: 'Batallas reducidas', value: '-40%' },
      { label: 'Tareas completas', value: '+35%' },
      { label: 'Conflictos menos', value: '-70%' },
    ],
    ctaText: 'Ver Soluciones Familiares',
    ctaUrl: '/families',
    features: [
      'Modo Académico para tareas',
      'Tiempo en Familia programado',
      'Optimización del Sueño',
      'Filtrado de Contenido',
    ],
  },
  {
    id: 'schools',
    title: 'Escuelas',
    description: 'Entornos de aprendizaje digitales productivos con cumplimiento de normativas',
    icon: <Target className="w-8 h-8" />,
    color: 'text-purple-600',
    gradient: 'from-purple-50 to-pink-50',
    stats: [
      { label: 'Tiempo enfocado', value: '+27%' },
      { label: 'Monitoreo docente', value: '-80%' },
      { label: 'Quejas de padres', value: '-80%' },
    ],
    ctaText: 'Ver Soluciones Educativas',
    ctaUrl: '/schools',
    features: [
      'Filtrado de Contenido Educativo',
      'Panel Docente en tiempo real',
      'Portal para Padres',
      'Reportes de Cumplimiento ESG',
    ],
  },
  {
    id: 'enterprise',
    title: 'Empresas',
    description: 'Productividad digital empresarial con métricas de impacto y sostenibilidad',
    icon: <TrendingUp className="w-8 h-8" />,
    color: 'text-blue-600',
    gradient: 'from-blue-50 to-indigo-50',
    stats: [
      { label: 'Tiempo de enfoque', value: '+55%' },
      { label: 'Velocidad de sprint', value: '+41%' },
      { label: 'ROI promedio', value: '18x' },
    ],
    ctaText: 'Ver Soluciones Empresariales',
    ctaUrl: '/enterprise',
    features: [
      'Seguimiento Inteligente no-invasivo',
      'Modo Enfoque para productividad',
      'Optimización Energética',
      'Reportes de Impacto ESG',
    ],
  },
];

export function SegmentSelectorGamified() {
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  const handleSegmentSelect = (segmentId: string) => {
    if (selectedSegment === segmentId) return;

    setIsAnimating(true);
    setSelectedSegment(segmentId);

    // Update URL without full page reload
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/${segmentId}`);
    }

    setTimeout(() => setIsAnimating(false), 500);
  };

  return (
    <section className="py-24 bg-slate-900 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-4xl md:text-5xl font-bold mb-6 bg-gradient-to-r from-white via-blue-200 to-white bg-clip-text text-transparent">
              Soluciones Para Cada Necesidad
            </h2>
            <p className="text-xl text-slate-400 max-w-2xl mx-auto">
              Una plataforma que se adapta a diferentes tipos de clientes y requerimientos.
              <span className="text-blue-400">
                {' '}
                Elige tu segmento para ver soluciones personalizadas.
              </span>
            </p>
          </motion.div>
        </div>

        {/* Interactive Cards */}
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          <AnimatePresence mode="wait">
            {segments.map((segment) => (
              <motion.div
                key={segment.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{
                  opacity: 1,
                  scale: selectedSegment === segment.id ? 1.05 : 1,
                  boxShadow:
                    selectedSegment === segment.id
                      ? '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                      : '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{
                  type: 'spring',
                  stiffness: 300,
                  damping: 30,
                  duration: 0.4,
                }}
                className={`
                  cursor-pointer group
                  rounded-3xl p-8 border-2 transition-all duration-300
                  ${
                    selectedSegment === segment.id
                      ? `border-${segment.color.split('-')[1]}-400 bg-gradient-to-br ${segment.gradient}`
                      : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
                  }
                `}
                onClick={() => handleSegmentSelect(segment.id)}
              >
                {/* Icon */}
                <div
                  className={`mb-6 p-4 rounded-2xl w-fit ${selectedSegment === segment.id ? `bg-${segment.color.split('-')[1]}-500/20` : 'bg-slate-700/50'}`}
                >
                  <div
                    className={
                      selectedSegment === segment.id
                        ? segment.color
                        : 'text-slate-400 group-hover:text-white transition-colors'
                    }
                  >
                    {segment.icon}
                  </div>
                </div>

                {/* Title */}
                <h3
                  className={`text-2xl font-bold mb-3 ${selectedSegment === segment.id ? 'text-slate-900' : 'text-white'}`}
                >
                  {segment.title}
                </h3>

                {/* Description */}
                <p
                  className={`mb-6 ${selectedSegment === segment.id ? 'text-slate-600' : 'text-slate-400'}`}
                >
                  {segment.description}
                </p>

                {/* Features (only show if selected) */}
                <AnimatePresence>
                  {selectedSegment === segment.id && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3 }}
                      className="mb-6 overflow-hidden"
                    >
                      <div
                        className={`p-4 rounded-xl ${selectedSegment === segment.id ? 'bg-white/50' : 'bg-slate-700/30'}`}
                      >
                        <h4 className="font-semibold mb-3 flex items-center gap-2 text-sm uppercase tracking-wider opacity-70">
                          <Check className="w-4 h-4" /> Incluye
                        </h4>
                        <ul className="space-y-2">
                          {segment.features.map((feature, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 mt-0.5 text-emerald-500 flex-shrink-0" />
                              <span>{feature}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Stats (only show if selected) */}
                <AnimatePresence>
                  {selectedSegment === segment.id && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: 0.1 }}
                      className="grid grid-cols-3 gap-2 mb-6"
                    >
                      {segment.stats.map((stat, idx) => (
                        <div key={idx} className="text-center p-2 rounded-lg bg-white/30">
                          <div className={`text-lg font-bold ${segment.color}`}>{stat.value}</div>
                          <div className="text-xs opacity-80">{stat.label}</div>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* CTA Button */}
                <Link
                  href={segment.ctaUrl}
                  className={`
                    flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold
                    transition-all duration-300 transform hover:scale-105 active:scale-95
                    ${
                      selectedSegment === segment.id
                        ? `bg-${segment.color.split('-')[1]}-500 text-white shadow-lg shadow-${segment.color.split('-')[1]}-500/25`
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600 hover:text-white'
                    }
                  `}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSegmentSelect(segment.id);
                  }}
                >
                  {segment.ctaText}
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Result Section */}
        <AnimatePresence>
          {selectedSegment && (
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-3xl p-8 md:p-12 text-center"
            >
              <Award className="w-16 h-16 mx-auto mb-6 text-yellow-300 animate-pulse" />
              <h3 className="text-3xl font-bold mb-4">
                ¡{segments.find((s) => s.id === selectedSegment)?.title}! 🎯
              </h3>
              <p className="text-blue-100 text-lg mb-8 max-w-2xl mx-auto">
                Perfecto. Te he seleccionado las soluciones más adecuadas para{' '}
                {segments.find((s) => s.id === selectedSegment)?.title.toLowerCase()}.
                <br />
                <span className="font-semibold">
                  Todo lo que necesitas para mejorar el bienestar digital.
                </span>
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  href={`/${selectedSegment}`}
                  className="px-8 py-4 bg-white text-blue-700 rounded-xl font-bold hover:bg-blue-50 transition-colors shadow-xl"
                >
                  Explorar {segments.find((s) => s.id === selectedSegment)?.title}
                </Link>
                <Link
                  href="/contact"
                  className="px-8 py-4 bg-blue-800/50 text-white border border-blue-400 rounded-xl font-semibold hover:bg-blue-800/70 transition-colors"
                >
                  Preguntar algo primero
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
