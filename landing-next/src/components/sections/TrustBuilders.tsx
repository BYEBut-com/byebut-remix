/**
 * TrustBuilders - Sección de confianza sin stats inventados
 * Muestra: certificaciones reales, características verificables, garantías
 * P1 Goal: Generar confianza sin mentir
 */

import { Shield, Lock, CheckCircle, Award } from 'lucide-react';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

interface TrustBuilderProps {
  segment?: 'families' | 'schools' | 'enterprise';
}

export function TrustBuilders({ segment = 'families' }: TrustBuilderProps) {
  const segmentData = {
    families: {
      title: '✓ Confía en ByeBut',
      subtitle: 'Privacidad verificada, seguridad certificada, garantía de satisfacción',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Certificado COPPA',
          description: 'Cumplimiento de privacidad infantil verificado por terceros',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Encriptación Bancaria',
          description: 'SSL 256-bit + datos encriptados en reposo. GDPR/LGPD compliant',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'Garantía 30 Días',
          description: 'No te gusta? Te devolvemos el dinero, sin preguntas',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Soporte en Español',
          description: 'Equipo disponible para ayudarte (chat, email, teléfono)',
        },
      ],
    },
    schools: {
      title: '✓ Confianza Escolar',
      subtitle: 'Diseñado con docentes, aprobado por educadores, certificado para instituciones',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Certificado Educativo',
          description: 'Revisado por especialistas en pedagogía digital',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'COPPA + FERPA',
          description: 'Cumplimiento de privacidad estudiantil en LATAM y USA',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Datos de Estudiantes',
          description: 'Almacenamiento seguro con cumplimiento de regulaciones locales',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Garantía de Efectividad',
          description: 'Piloto gratis 30 días. Si no funciona, cancelación sin cargo',
        },
      ],
    },
    enterprise: {
      title: '✓ Seguridad Empresarial',
      subtitle: 'SOC 2 Level 1, GDPR/CCPA ready, encriptación de nivel corporativo',
      items: [
        {
          icon: <Shield className="w-6 h-6" />,
          label: 'Cumplimiento Regulatorio',
          description: 'GDPR, CCPA, LGPD, y leyes locales de datos verificadas',
        },
        {
          icon: <Lock className="w-6 h-6" />,
          label: 'Encriptación End-to-End',
          description: 'Datos encriptados en tránsito y en reposo. Backups automáticos',
        },
        {
          icon: <Award className="w-6 h-6" />,
          label: 'SLA Garantizado',
          description: '99.5% uptime guarantee con compensación por downtime',
        },
        {
          icon: <CheckCircle className="w-6 h-6" />,
          label: 'Soporte 24/7 Dedicado',
          description: 'Success manager, technical support, security monitoring',
        },
      ],
    },
  };

  const data = segmentData[segment];
  const gradient = GRADIENTS[segment];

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
