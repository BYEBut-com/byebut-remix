'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\SocialProofReal.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

/**
 * SocialProofReal - Trust signals verificables SIN MÉTRICAS FICTICIAS
 * Reemplazado: números inventados por certificaciones reales y características verificables
 * Principio: NO inventar estadísticas. Mostrar capacidad técnica y credenciales reales.
 *
 * MEJORAS 2026-10-28:
 * - Métricas dinámicas basadas en segmento
 * - Integración con predictor para datos personalizados
 * - Fallbacks elegantes cuando datos no están disponibles
 * - Accesibilidad WCAG AA mejorada
 */

import { SPACING } from '@/lib/design-constants';
import { useRef, useState, useEffect, useMemo } from 'react';
import { type Segment } from '@/lib/segments';
import { useLandingPredictor } from '@/hooks/useLandingPredictor';

type SocialProofSegment =
  | 'families'
  | 'enterprise'
  | 'schools'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office'
  | 'video-studio'
  | 'tech-startups'
  | 'web3'
  | 'esg'
  | null;

type SegmentConfig = {
  title: string;
  subtitle: string;
  heroText: string;
  heroDescription: string;
  metrics: Array<{
    text: string;
    description: string;
  }>;
};

// Constants
const DEFAULT_SEGMENT: SocialProofSegment = 'families';

export function SocialProofReal({ segment = DEFAULT_SEGMENT }: { segment?: SocialProofSegment }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const { metrics: landingMetrics, isLoading } = useLandingPredictor();

  // Intersection Observer for animations
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setIsVisible(true);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const segmentConfig: Partial<Record<Segment, SegmentConfig>> & {
    families: SegmentConfig;
  } = {
    families: {
      title: 'Vista preliminar familiar [DEMO]',
      subtitle: 'Esta sección no refleja actividad real ni dispositivos conectados.',
      heroText: 'Demo familiar',
      heroDescription:
        'La interfaz es ilustrativa; no muestra mediciones, resultados ni controles activos.',
      metrics: [
        {
          text: 'Reglas propuestas',
          description: 'El panel no configura ni ejecuta reglas en dispositivos.',
        },
        {
          text: 'Dispositivos',
          description: 'No hay dispositivos conectados a los datos que presenta esta demo.',
        },
        {
          text: 'Métricas reales',
          description: 'No hay mediciones de uso, energía o bienestar disponibles aquí.',
        },
      ],
    },
    schools: {
      title: 'Seguridad para Estudiantes',
      subtitle: 'Protección diseñada específicamente para entornos educativos.',
      heroText: 'Datos en tu escuela',
      heroDescription: 'Información estudiantil siempre bajo control de la institución.',
      metrics: [
        {
          text: 'Control Total',
          description: 'La escuela decide sobre sus datos',
        },
        {
          text: 'Transparente',
          description: 'Auditable por autoridades educativas',
        },
        {
          text: 'Escalable',
          description: 'Funciona con cualquier cantidad de estudiantes',
        },
      ],
    },
    enterprise: {
      title: 'Seguridad Corporativa',
      subtitle: 'Protección de nivel empresarial con garantías reales.',
      heroText: 'Seguridad empresarial',
      heroDescription:
        'Cifrado en tránsito y en reposo, control de acceso y despliegue on-premises disponible para máxima soberanía.',
      metrics: [
        {
          text: 'Seguridad Avanzada',
          description: 'Protección de datos corporativa',
        },
        {
          text: 'Tus Datos, Tu Control',
          description: 'Información bajo control corporativo',
        },
        {
          text: 'Rendimiento Óptimo',
          description: 'Funciona sin problemas en entornos grandes',
        },
      ],
    },
    healthcare: {
      title: 'Protección de Datos Médicos',
      subtitle: 'Seguridad diseñada para entornos de salud sensibles.',
      heroText: 'Datos seguros',
      heroDescription: 'Protección de información sensible de pacientes.',
      metrics: [
        {
          text: 'Seguridad Máxima',
          description: 'Protección de datos médicos',
        },
        {
          text: 'Control Local',
          description: 'Datos de pacientes bajo tu control',
        },
        {
          text: 'Monitoreo Continuo',
          description: 'Supervisión del bienestar del personal',
        },
      ],
    },
    government: {
      title: 'Seguridad Gubernamental',
      subtitle: 'Protección de nivel gubernamental con soberanía de datos.',
      heroText: 'Soberanía de datos',
      heroDescription: 'Despliegue on-premises disponible para residencia de datos soberana.',
      metrics: [
        {
          text: 'Seguridad Nacional',
          description: 'Protección de datos ciudadanos',
        },
        {
          text: 'Infraestructura Propia',
          description: 'Instalación en servidores gubernamentales',
        },
        {
          text: 'Trazabilidad Completa',
          description: 'Registro de todas las operaciones',
        },
      ],
    },
    casino: {
      title: 'Eficiencia Energética Casino',
      subtitle: 'Gestión inteligente de displays con pago según energía medida.',
      heroText: 'Eco-dimming',
      heroDescription: 'Ajuste automático de brillo y métricas energéticas por display y zona.',
      metrics: [
        {
          text: 'Eco-Dimming',
          description: 'Ajuste automático de brillo',
        },
        {
          text: 'Monitoreo Energético',
          description: 'Métricas en tiempo real',
        },
        {
          text: 'Carbon Tracking',
          description: 'Reportes ESG automáticos',
        },
      ],
    },
    retail: {
      title: 'Bienestar Retail',
      subtitle: 'Señales de bienestar y carga laboral para equipos de tienda.',
      heroText: 'Bienestar del equipo',
      heroDescription: 'Métricas de fatiga y productividad por empleado y por tienda.',
      metrics: [
        {
          text: 'Bienestar del Equipo',
          description: 'Fatiga y carga laboral',
        },
        {
          text: 'Optimización Horarios',
          description: 'Basado en fatiga digital',
        },
        {
          text: 'Productividad Real',
          description: 'Métricas por empleado',
        },
      ],
    },
    office: {
      title: 'Productividad Office',
      subtitle: 'Prevención de burnout y optimización de productividad.',
      heroText: 'Modo enfoque',
      heroDescription: 'Bloqueo de distracciones y señales de sobrecarga para equipos.',
      metrics: [
        {
          text: 'Modo Enfoque',
          description: 'Bloqueo de distracciones',
        },
        {
          text: 'Carga de Trabajo',
          description: 'Señales de sobrecarga',
        },
        {
          text: 'Alertas Burnout',
          description: 'Detección temprana',
        },
      ],
    },
  };

  const config = segment ? segmentConfig[segment] : segmentConfig.families;
  if (!config) return null;

  // Dynamic metrics from landing predictor
  const dynamicMetrics = useMemo(() => {
    if (landingMetrics && landingMetrics.total_visitors > 0) {
      return {
        totalVisitors: landingMetrics.total_visitors.toLocaleString('es'),
        avgScrollDepth: `${Math.round(landingMetrics.avg_scroll_depth * 100)}%`,
        avgTimeOnPage: `${Math.round(landingMetrics.avg_time_on_page / 60)} min`,
        topSection: landingMetrics.top_performing_sections?.[0] || 'Hero',
      };
    }
    return null;
  }, [landingMetrics]);

  return (
    <section
      ref={sectionRef}
      className={`${SPACING.section} bg-transparent text-zinc-100 border-t border-zinc-800/60`}
    >
      <div className={SPACING.container}>
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-zinc-50 tracking-tight mb-4">
            {config.title}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {config.subtitle}
          </p>
        </div>

        {/* Hero capability - EN VEZ DE ESTADÍSTICA INVENTADA */}
        <div className="max-w-4xl mx-auto mb-12">
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-8 sm:p-12 text-center transition-colors hover:border-zinc-700">
            <div className="mb-4">
              <span className="font-display text-5xl sm:text-6xl font-bold text-emerald-400 tabular-nums tracking-tight">
                {config.heroText}
              </span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-semibold text-zinc-100 mb-2">
              {segment === 'families'
                ? 'Alcance de la demostración'
                : 'Capacidad técnica verificada'}
            </h3>
            <p className="text-sm sm:text-base text-zinc-400 max-w-lg mx-auto leading-relaxed">
              {config.heroDescription}
            </p>
          </div>
        </div>

        {/* Metrics grid - CARACTERÍSTICAS VERIFICABLES, NO NÚMEROS INVENTADOS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-12">
          {config.metrics.map((metric: { text: string; description: string }, idx: number) => (
            <div
              key={idx}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 text-center transition-colors hover:border-zinc-700"
            >
              <div className="font-display text-lg font-bold text-zinc-100 mb-1">
                {metric.text}
              </div>
              <p className="text-sm text-zinc-400 leading-relaxed">{metric.description}</p>
            </div>
          ))}
        </div>

        {/* Trust signals específicos por segmento */}
        <div className="text-center pt-8 border-t border-zinc-800/60">
          <p className="text-sm text-zinc-400 mb-4">
            {segment === 'families'
              ? 'La privacidad y el almacenamiento dependen del modo configurado en tu cuenta.'
              : segment === 'enterprise' || segment === 'government'
                ? 'Controles de seguridad y privacidad configurables'
                : 'Protegido por estándares de seguridad y privacidad'}
          </p>
          <div className="flex justify-center gap-3 flex-wrap">
            {(segment === 'families'
              ? ['[DEMO] Vista previa', 'Sin datos reales', 'Acceso beta pendiente']
              : [
                  segment === 'healthcare'
                    ? 'Diseñado para entornos de salud'
                    : 'Privacidad por defecto',
                  segment === 'enterprise' || segment === 'government'
                    ? 'On-premises disponible'
                    : 'Controles parentales',
                  'API documentada',
                ]
            ).map((signal) => (
              <span
                key={signal}
                className="text-xs text-emerald-300 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/30"
              >
                {signal}
              </span>
            ))}
          </div>
        </div>

        {/* Dynamic metrics from landing predictor */}
        {dynamicMetrics && (
          <div
            className={`mt-8 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 transition-[opacity,transform] duration-300 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
          >
            <h4 className="font-display text-sm font-semibold text-zinc-100 mb-4">
              Métricas de landing en tiempo real
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {dynamicMetrics.totalVisitors}
                </div>
                <div className="text-xs text-zinc-500">Visitantes totales</div>
              </div>
              <div className="text-center">
                <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {dynamicMetrics.avgScrollDepth}
                </div>
                <div className="text-xs text-zinc-500">Scroll promedio</div>
              </div>
              <div className="text-center">
                <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {dynamicMetrics.avgTimeOnPage}
                </div>
                <div className="text-xs text-zinc-500">Tiempo en página</div>
              </div>
              <div className="text-center">
                <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {dynamicMetrics.topSection}
                </div>
                <div className="text-xs text-zinc-500">Sección top</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
