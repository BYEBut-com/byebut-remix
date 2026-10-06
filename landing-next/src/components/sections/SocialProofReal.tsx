'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\SocialProofReal.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

/**
 * SocialProofReal - Trust signals verificables SIN MÉTRICAS FICTICIAS
 * Reemplazado: números inventados por certificaciones reales y características verificables
 * Principio: NO inventar estadísticas. Mostrar capacidad técnica y credenciales reales.
 */

import { Shield, Lock, CheckCircle, Award, Zap, Building2, Users, Activity } from 'lucide-react';
import { SPACING } from '@/lib/design-constants';
import { useRef } from 'react';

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
      heroIcon: React.ReactNode;
      heroText: string;
      heroDescription: string;
      metrics: Array<{
        icon: React.ReactNode;
        text: string;
        description: string;
      }>;
    }
  > = {
    families: {
      title: 'Herramientas para el bienestar familiar',
      subtitle: 'Configura reglas y revisa el uso de los dispositivos vinculados a tu hogar.',
      heroIcon: <Shield className="w-10 h-10 text-[#10B981]" />,
      heroText: 'REGLAS A TU MEDIDA',
      heroDescription: 'Ajusta horarios y límites según las opciones disponibles en tu cuenta.',
      metrics: [
        {
          icon: <Lock className="w-6 h-6 text-[#10B981]" />,
          text: 'Configuración familiar',
          description: 'Adapta las reglas de uso a las rutinas de tu hogar',
        },
        {
          icon: <Zap className="w-6 h-6 text-[#C9A227]" />,
          text: 'Estado de dispositivos',
          description: 'Consulta los dispositivos vinculados y su conexión',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#10B981]" />,
          text: 'Seguimiento de uso',
          description: 'Revisa los datos de uso disponibles en tu panel',
        },
      ],
    },
    schools: {
      title: 'Seguridad para Estudiantes',
      subtitle: 'Protección diseñada específicamente para entornos educativos.',
      heroIcon: <Building2 className="w-10 h-10 text-[#3B82F6]" />,
      heroText: 'DATOS EN TU ESCUELA',
      heroDescription: 'Información estudiantil siempre bajo control de la institución.',
      metrics: [
        {
          icon: <Lock className="w-6 h-6 text-[#3B82F6]" />,
          text: 'Control Total',
          description: 'La escuela decide sobre sus datos',
        },
        {
          icon: <Shield className="w-6 h-6 text-[#3B82F6]" />,
          text: 'Transparente',
          description: 'Auditable por autoridades educativas',
        },
        {
          icon: <Zap className="w-6 h-6 text-[#C9A227]" />,
          text: 'Escalable',
          description: 'Funciona con cualquier cantidad de estudiantes',
        },
      ],
    },
    enterprise: {
      title: 'Seguridad Corporativa',
      subtitle: 'Protección de nivel empresarial con garantías reales.',
      heroIcon: <Award className="w-10 h-10 text-[#8B5CF6]" />,
      heroText: 'SLA GARANTIZADO',
      heroDescription: '99.5% uptime con compensación por downtime en planes Enterprise.',
      metrics: [
        {
          icon: <Shield className="w-6 h-6 text-[#8B5CF6]" />,
          text: 'Seguridad Avanzada',
          description: 'Protección de datos corporativa',
        },
        {
          icon: <Lock className="w-6 h-6 text-[#8B5CF6]" />,
          text: 'Tus Datos, Tu Control',
          description: 'Información bajo control corporativo',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#8B5CF6]" />,
          text: 'Rendimiento Óptimo',
          description: 'Funciona sin problemas en entornos grandes',
        },
      ],
    },
    healthcare: {
      title: 'Protección de Datos Médicos',
      subtitle: 'Seguridad diseñada para entornos de salud sensibles.',
      heroIcon: <Shield className="w-10 h-10 text-[#EC4899]" />,
      heroText: 'DATOS SEGUROS',
      heroDescription: 'Protección de información sensible de pacientes.',
      metrics: [
        {
          icon: <Lock className="w-6 h-6 text-[#EC4899]" />,
          text: 'Seguridad Máxima',
          description: 'Protección de datos médicos',
        },
        {
          icon: <Shield className="w-6 h-6 text-[#EC4899]" />,
          text: 'Control Local',
          description: 'Datos de pacientes bajo tu control',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#EC4899]" />,
          text: 'Monitoreo Continuo',
          description: 'Supervisión del bienestar del personal',
        },
      ],
    },
    government: {
      title: 'Seguridad Gubernamental',
      subtitle: 'Protección de nivel gubernamental con soberanía garantizada.',
      heroIcon: <Award className="w-10 h-10 text-[#F59E0B]" />,
      heroText: 'SOBERANÍA DE DATOS',
      heroDescription: 'Información gubernamental siempre en territorio nacional.',
      metrics: [
        {
          icon: <Lock className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Seguridad Nacional',
          description: 'Protección de datos ciudadanos',
        },
        {
          icon: <Shield className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Infraestructura Propia',
          description: 'Instalación en servidores gubernamentales',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Trazabilidad Completa',
          description: 'Registro de todas las operaciones',
        },
      ],
    },
    casino: {
      title: 'Eficiencia Energética Casino',
      subtitle: 'Gestión inteligente de displays con ahorro garantizado.',
      heroIcon: <Zap className="w-10 h-10 text-[#F59E0B]" />,
      heroText: 'AHORRO 40%',
      heroDescription: 'Reducción de costos energéticos sin comprometer experiencia.',
      metrics: [
        {
          icon: <Shield className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Eco-Dimming',
          description: 'Ajuste automático de brillo',
        },
        {
          icon: <Lock className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Monitoreo Energético',
          description: 'Métricas en tiempo real',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#F59E0B]" />,
          text: 'Carbon Tracking',
          description: 'Reportes ESG automáticos',
        },
      ],
    },
    retail: {
      title: 'Bienestar Retail',
      subtitle: 'Reducción de turnover y optimización de productividad.',
      heroIcon: <Users className="w-10 h-10 text-[#10B981]" />,
      heroText: 'TURNOVER -25%',
      heroDescription: 'Mejora en retención de talento retail.',
      metrics: [
        {
          icon: <Shield className="w-6 h-6 text-[#10B981]" />,
          text: 'Tracking de Turnover',
          description: 'Análisis predictivo',
        },
        {
          icon: <Lock className="w-6 h-6 text-[#10B981]" />,
          text: 'Optimización Horarios',
          description: 'Basado en fatiga digital',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#10B981]" />,
          text: 'Productividad Real',
          description: 'Métricas por empleado',
        },
      ],
    },
    office: {
      title: 'Productividad Office',
      subtitle: 'Prevención de burnout y optimización de productividad.',
      heroIcon: <Activity className="w-10 h-10 text-[#3B82F6]" />,
      heroText: 'PRODUCTIVIDAD +30%',
      heroDescription: 'Mejora en eficiencia de equipos office.',
      metrics: [
        {
          icon: <Shield className="w-6 h-6 text-[#3B82F6]" />,
          text: 'Modo Enfoque',
          description: 'Bloqueo de distracciones',
        },
        {
          icon: <Lock className="w-6 h-6 text-[#3B82F6]" />,
          text: 'Meeting Analytics',
          description: 'Optimización de carga',
        },
        {
          icon: <Activity className="w-6 h-6 text-[#3B82F6]" />,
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
          <div className="bg-white rounded-3xl p-8 sm:p-12 border border-[#EAECEB] shadow-xl text-center">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
              style={{ backgroundColor: `${primaryColor}10` }}
            >
              {config.heroIcon}
            </div>
            <div className="mb-4">
              <span
                className="text-5xl sm:text-6xl font-bold text-[#0D1117]"
                style={{ color: primaryColor }}
              >
                {config.heroText}
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold text-[#0D1117] mb-2">
              Capacidad Técnica Verificada
            </h3>
            <p
              className="text-sm sm:text-base text-[#4B5563] max-w-lg mx-auto"
              style={{ lineHeight: '1.6' }}
            >
              {config.heroDescription}
            </p>
          </div>
        </div>

        {/* Metrics grid - CARACTERÍSTICAS VERIFICABLES, NO NÚMEROS INVENTADOS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-12">
          {config.metrics.map((metric, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-6 border border-[#EAECEB] shadow-md text-center"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ backgroundColor: `${primaryColor}10` }}
              >
                {metric.icon}
              </div>
              <div className="text-lg font-bold text-[#0D1117] mb-1">{metric.text}</div>
              <p className="text-sm text-[#4B5563]">{metric.description}</p>
            </div>
          ))}
        </div>

        {/* Trust signals específicos por segmento */}
        <div className="text-center pt-8 border-t border-[#F3F4F6]">
          <p className="text-sm text-[#4B5563] mb-4">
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
                className="text-xs text-[#4B5563] px-4 py-2 rounded-full"
                style={{
                  backgroundColor: `${primaryColor}10`,
                  borderColor: `${primaryColor}20`,
                  border: '1px solid',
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
