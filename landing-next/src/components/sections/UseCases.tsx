'use client';

/**
 * UseCases - Casos de uso principal de ByeBut
 *
 * Equivalente a "Use cases" de Devin (Code review, Codebase understanding,
 * Vulnerability remediation), pero adaptado al contexto de ByeBut:
 * revisión de hábitos, análisis de impacto, detección de anomalías.
 */

import Link from 'next/link';
import {
  ArrowRight,
  Eye,
  Activity,
  AlertTriangle,
  CheckCircle,
  BarChart3,
  Clock,
} from 'lucide-react';

const USE_CASES = [
  {
    id: 'habit-review',
    name: 'Revisión de Hábitos Digitales',
    icon: Eye,
    description:
      'Analizá patrones de uso de dispositivos y aplicaciones con reportes detallados y visualizaciones claras.',
    features: [
      'Heatmaps de actividad por hora/día',
      'Ranking de apps por tiempo de uso',
      'Comparativas entre miembros del hogar/equipo',
      'Alertas de desvíos de patrones normales',
    ],
    link: '/dashboard/family',
    linkText: 'Ver análisis de hábitos',
  },
  {
    id: 'impact-measurement',
    name: 'Medición de Impacto',
    icon: BarChart3,
    description:
      'Metricas cuantificables de bienestar digital, ahorro de energía y retorno de inversión tangible.',
    features: [
      'Reportes de impacto ambiental (CO2)',
      'Métricas de tiempo recuperado',
      'KPIs de productividad y foco',
      'Dashboards exportables (PDF, CSV)',
    ],
    link: '/dashboard/carbon',
    linkText: 'Ver métricas de impacto',
  },
  {
    id: 'anomaly-detection',
    name: 'Detección de Anomalías',
    icon: AlertTriangle,
    description:
      'Alertas automáticas sobre comportamientos inusuales, accesos no autorizados o riesgos de seguridad.',
    features: [
      'Detección de uso excesivo fuera de horarios',
      'Alertas de apps no permitidas',
      'Monitoreo de accesos geográficos',
      'Notificaciones push en tiempo real',
    ],
    link: '/dashboard/monitoring',
    linkText: 'Configurar alertas',
  },
  {
    id: 'wellness-optimization',
    name: 'Optimización de Bienestar',
    icon: Activity,
    description:
      'Recomendaciones personalizadas basadas en tus datos para mejorar el equilibrio digital.',
    features: [
      'Sugerencias de límites de tiempo',
      'Rutinas de desconexión saludables',
      'Zonas libres de dispositivos',
      'Gamificación de metas de bienestar',
    ],
    link: '/dashboard/wellness',
    linkText: 'Explorar recomendaciones',
  },
  {
    id: 'compliance-reporting',
    name: 'Reportes de Cumplimiento',
    icon: CheckCircle,
    description:
      'Documentación automática para auditorías internas, regulaciones y certificaciones (ESG, COPPA, GDPR).',
    features: [
      'Reportes de cumplimiento COPPA',
      'Documentación ESG certificable',
      'Logs de consentimiento y privacidad',
      'Exportación para auditores externos',
    ],
    link: '/dashboard/esg',
    linkText: 'Ver reportes de cumplimiento',
  },
  {
    id: 'time-management',
    name: 'Gestión de Tiempo',
    icon: Clock,
    description:
      'Herramientas para planificar, rastrear y optimizar el tiempo en dispositivos y proyectos.',
    features: [
      'Bloques de tiempo enfocados',
      'Pomodoro integrado con pausas',
      'Calendar sync (Google, Outlook)',
      'Análisis de productividad por proyecto',
    ],
    link: '/dashboard/time',
    linkText: 'Configurar gestión de tiempo',
  },
] as const;

export function UseCases() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Activity className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Casos de Uso
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            ByeBut en acción
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Desde familias que buscan equilibrio hasta empresas que necesitan cumplimiento, ByeBut
            se adapta a tu contexto con casos de uso específicos y medibles.
          </p>
        </div>

        {/* Use cases grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {USE_CASES.map((useCase) => {
            const IconComponent = useCase.icon;
            return (
              <div
                key={useCase.id}
                className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-6 hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300 hover:-translate-y-1"
              >
                {/* Icon */}
                <div className="w-12 h-12 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-4 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300 shadow-lg">
                  <IconComponent className="w-6 h-6 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                </div>

                {/* Content */}
                <h3 className="font-display text-lg font-bold text-zinc-50 mb-2 group-hover:text-emerald-300 transition-colors">
                  {useCase.name}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed mb-4">{useCase.description}</p>

                {/* Features */}
                <ul className="space-y-1.5 mb-4">
                  {useCase.features.slice(0, 3).map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-zinc-500">
                      <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                  {useCase.features.length > 3 && (
                    <li className="text-xs text-zinc-600">+{useCase.features.length - 3} más</li>
                  )}
                </ul>

                {/* CTA */}
                <Link
                  href={useCase.link}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group-hover:translate-x-1 transition-transform"
                >
                  <span>{useCase.linkText}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
