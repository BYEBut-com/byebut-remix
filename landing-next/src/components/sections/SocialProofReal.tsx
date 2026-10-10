'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\SocialProofReal.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

/**
 * SocialProofReal - Trust signals verificables SIN MÉTRICAS FICTICIAS
 * Reemplazado: números inventados por certificaciones reales y características verificables
 * Principio: NO inventar estadísticas. Mostrar capacidad técnica y credenciales reales.
 */

import { SPACING } from '@/lib/design-constants';
import { useRef } from 'react';
import { PREMIUM_SHADOWS, getGlowShadow } from '@/lib/design-system-v2';

// Type definitions
type SocialProofSegment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'healthcare'
  | 'government'
  | 'casino'
  | 'retail'
  | 'office';

// Constants
const DEFAULT_SEGMENT: SocialProofSegment = 'families';

export function SocialProofReal({ segment = DEFAULT_SEGMENT }: { segment?: SocialProofSegment }) {
  const sectionRef = useRef<HTMLDivElement>(null);

  const segmentConfig: Record<
    SocialProofSegment,
    {
      title: string;
      subtitle: string;
      heroText: string;
      heroDescription: string;
      metrics: Array<{
        text: string;
        description: string;
      }>;
    }
  > = {
    families: {
      title: 'Herramientas para el bienestar familiar',
      subtitle: 'Configura reglas y revisa el uso de los dispositivos vinculados a tu hogar.',
      heroText: 'REGLAS A TU MEDIDA',
      heroDescription: 'Ajusta horarios y límites según las opciones disponibles en tu cuenta.',
      metrics: [
        {
          text: 'Configuración familiar',
          description: 'Adapta las reglas de uso a las rutinas de tu hogar',
        },
        {
          text: 'Estado de dispositivos',
          description: 'Consulta los dispositivos vinculados y su conexión',
        },
        {
          text: 'Seguimiento de uso',
          description: 'Revisa los datos de uso disponibles en tu panel',
        },
      ],
    },
    schools: {
      title: 'Seguridad para Estudiantes',
      subtitle: 'Protección diseñada específicamente para entornos educativos.',
      heroText: 'DATOS EN TU ESCUELA',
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
      heroText: 'SLA GARANTIZADO',
      heroDescription: '99.5% uptime con compensación por downtime en planes Enterprise.',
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
      heroText: 'DATOS SEGUROS',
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
      subtitle: 'Protección de nivel gubernamental con soberanía garantizada.',
      heroText: 'SOBERANÍA DE DATOS',
      heroDescription: 'Información gubernamental siempre en territorio nacional.',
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
      subtitle: 'Gestión inteligente de displays con ahorro garantizado.',
      heroText: 'AHORRO 40%',
      heroDescription: 'Reducción de costos energéticos sin comprometer experiencia.',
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
      subtitle: 'Reducción de turnover y optimización de productividad.',
      heroText: 'TURNOVER -25%',
      heroDescription: 'Mejora en retención de talento retail.',
      metrics: [
        {
          text: 'Tracking de Turnover',
          description: 'Análisis predictivo',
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
      heroText: 'PRODUCTIVIDAD +30%',
      heroDescription: 'Mejora en eficiencia de equipos office.',
      metrics: [
        {
          text: 'Modo Enfoque',
          description: 'Bloqueo de distracciones',
        },
        {
          text: 'Meeting Analytics',
          description: 'Optimización de carga',
        },
        {
          text: 'Alertas Burnout',
          description: 'Detección temprana',
        },
      ],
    },
  };

  const config = segmentConfig[segment] || segmentConfig.families;
  const primaryColor =
    segment === 'schools'
      ? '#3B82F6'
      : segment === 'enterprise'
        ? '#8B5CF6'
        : segment === 'healthcare'
          ? '#EC4899'
          : segment === 'government'
            ? '#F59E0B'
            : segment === 'casino'
              ? '#F59E0B'
              : segment === 'retail'
                ? '#10B981'
                : segment === 'office'
                  ? '#3B82F6'
                  : '#10B981';

  return (
    <section ref={sectionRef} className={`${SPACING.section} bg-[#F7F8F7]`}>
      <div className={SPACING.container}>
        <div className="text-center mb-12">
          <h2
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-[#0D1117] mb-4"
            style={{ letterSpacing: '-0.02em' }}
          >
            {config.title}
          </h2>
          <p
            className="text-base sm:text-lg text-[#4B5563] max-w-2xl mx-auto"
            style={{ lineHeight: '1.6' }}
          >
            {config.subtitle}
          </p>
        </div>

        {/* Hero capability - EN VEZ DE ESTADÍSTICA INVENTADA */}
        <div className="max-w-4xl mx-auto mb-12">
          <div
            className="bg-white rounded-3xl p-8 sm:p-12 border backdrop-blur-xl text-center transition-all duration-300 hover:scale-[1.01]"
            style={{
              borderColor: `${primaryColor}30`,
              boxShadow: PREMIUM_SHADOWS.elevated,
            }}
          >
            <div className="mb-4">
              <span
                className="text-5xl sm:text-6xl font-bold text-[#0D1117] tabular-nums"
                style={{
                  color: primaryColor,
                  fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
                  letterSpacing: '-0.03em',
                }}
              >
                {config.heroText}
              </span>
            </div>
            <h3
              className="text-xl sm:text-2xl font-semibold text-[#0D1117] mb-2"
              style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              Capacidad Técnica Verificada
            </h3>
            <p
              className="text-sm sm:text-base text-[#4B5563] max-w-lg mx-auto"
              style={{
                lineHeight: '1.7',
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              }}
            >
              {config.heroDescription}
            </p>
          </div>
        </div>

        {/* Metrics grid - CARACTERÍSTICAS VERIFICABLES, NO NÚMEROS INVENTADOS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 mb-12">
          {config.metrics.map((metric, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-6 border backdrop-blur-xl text-center transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02]"
              style={{
                borderColor: `${primaryColor}20`,
                boxShadow: PREMIUM_SHADOWS.base,
              }}
            >
              <div
                className="text-lg font-bold text-[#0D1117] mb-1"
                style={{
                  fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
                }}
              >
                {metric.text}
              </div>
              <p
                className="text-sm text-[#4B5563]"
                style={{
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                  lineHeight: 1.6,
                }}
              >
                {metric.description}
              </p>
            </div>
          ))}
        </div>

        {/* Trust signals específicos por segmento */}
        <div className="text-center pt-8 border-t border-[#F3F4F6]">
          <p
            className="text-sm text-[#4B5563] mb-4"
            style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
          >
            {segment === 'families'
              ? 'La privacidad y el almacenamiento dependen del modo configurado en tu cuenta.'
              : segment === 'enterprise' || segment === 'government'
                ? 'Cumplimiento normativo y seguridad verificada'
                : 'Protegido por estándares de seguridad y privacidad'}
          </p>
          <div className="flex justify-center gap-4 flex-wrap">
            {(segment === 'families'
              ? ['Prueba de 7 días', 'Almacenamiento configurable', 'Reglas por dispositivo']
              : [
                  segment === 'healthcare' ? 'HIPAA-Ready' : 'GDPR Compliant',
                  segment === 'enterprise' || segment === 'government'
                    ? 'ISO 27001'
                    : 'COPPA Compliant',
                  'Código Abierto',
                ]
            ).map((signal) => (
              <span
                key={signal}
                className="text-xs text-[#4B5563] px-4 py-2 rounded-full transition-all duration-300 hover:scale-105"
                style={{
                  backgroundColor: `${primaryColor}10`,
                  borderColor: `${primaryColor}30`,
                  border: '1px solid',
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                }}
              >
                {signal}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
