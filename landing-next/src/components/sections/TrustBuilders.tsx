/**
 * TrustBuilders - Sección de confianza sin stats inventados
 * Muestra: certificaciones reales, características verificables, garantías
 * P1 Goal: Generar confianza sin mentir
 */

import { Shield, Lock, CheckCircle, Award } from 'lucide-react';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

interface TrustBuilderProps {
  segment?: 'families' | 'schools' | 'enterprise' | 'healthcare' | 'government';
}

export function TrustBuilders({ segment = 'families' }: TrustBuilderProps) {
  const segmentData = {
    families: {
      title: '✓ Confía en ByeBut',
      subtitle: 'Privacidad por diseño, seguridad verificada, código abierto',
      items: [
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Encriptación Criptográfica',
          description: 'Ed25519 + SHA-256 en Rust Sidecar. Anti-replay con nonces',
        },
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Arquitectura Local-First',
          description: 'Procesamiento local con zero privacy egress. Datos bajo tu control',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'Código Abierto',
          description: 'Auditable y verificable. Sin black boxes en el core de seguridad',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Trial 7 Días',
          description: 'Prueba gratis sin compromiso. Cancela cuando quieras',
        },
      ],
    },
    schools: {
      title: '✓ Confianza Escolar',
      subtitle: 'Diseñado con docentes, procesamiento local, código auditable',
      items: [
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Cumplimiento FERPA/COPPA',
          description: 'Privacidad absoluta para estudiantes. Cero telemetría invasiva',
        },
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Filtro Local de Contenidos',
          description: 'Procesamiento en dispositivo con reglas locales seguras',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'Aprobado Educativo',
          description: 'Políticas configurables por grado y nivel académico',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Implementación Rápida',
          description: 'Despliegue centralizado en minutos',
        },
      ],
    },
    enterprise: {
      title: '✓ Confianza Empresarial',
      subtitle: 'Arquitectura verificable, procesamiento local, soporte dedicado',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Arquitectura Local-First',
          description: 'Procesamiento en premises. Datos bajo control corporativo',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Criptografía Rust',
          description: 'Ed25519 + SHA-256. Validación matemática de integridad',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'SLA Garantizado',
          description: '99.5% uptime con compensación por downtime',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Soporte Dedicado',
          description: 'Success manager, technical support, monitoring 24/7',
        },
      ],
    },
    healthcare: {
      title: '✓ Confianza Sanitaria',
      subtitle: 'Protección estricta de datos clínicos y bienestar digital',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Zero Data Egress',
          description: 'Los datos nunca salen de la infraestructura médica',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Cumplimiento HIPAA',
          description: 'Estándares estrictos de confidencialidad de datos de pacientes',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'Auditoría Continua',
          description: 'Logs criptográficos inmutables para compliance',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Soporte Especializado',
          description: 'Acompañamiento en integración con sistemas de salud',
        },
      ],
    },
    government: {
      title: '✓ Confianza Institucional',
      subtitle: 'Soberanía de datos y seguridad verificable de nivel estatal',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Soberanía Total',
          description: 'Alojamiento e inferencia 100% on-premises',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Seguridad Militar',
          description: 'Cifrado robusto y aislamiento de entornos críticos',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'Trazabilidad Criptográfica',
          description: 'Registros auditables para organismos de control',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Garantía de Continuidad',
          description: 'Arquitectura resiliente sin dependencias externas',
        },
      ],
    },
  };

  const data = segmentData[segment] || segmentData.families;
  const gradient = GRADIENTS[segment] || GRADIENTS.families;

  return (
    <section className={`${SPACING.section} bg-gradient-to-r ${gradient.light}`}>
      <div className={SPACING.container}>
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
            {data.title}
          </h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            {data.subtitle}
          </p>
        </div>

        {/* Trust Items Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {data.items.map((item, idx) => (
            <div
              key={idx}
              className="bg-white rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow border border-gray-100"
            >
              {/* Icon */}
              <div className="text-slate-700 mb-4">
                {item.icon}
              </div>

              {/* Label */}
              <h3 className="font-semibold text-slate-900 mb-2">
                {item.label}
              </h3>

              {/* Description */}
              <p className="text-sm text-slate-600 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Footer Trust Message */}
        <div className="mt-12 pt-8 border-t border-gray-200 text-center">
          <p className="text-slate-600 mb-4">
            ByeBut es transparente. No inventamos números. Solo herramientas que funcionan, 
            privacidad verificada, y soporte que responde.
          </p>
        </div>
      </div>
    </section>
  );
}

export default TrustBuilders;
