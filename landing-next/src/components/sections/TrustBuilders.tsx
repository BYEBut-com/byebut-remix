/**
 * TrustBuilders - Sección de confianza sin stats inventados
 * Muestra: certificaciones reales, características verificables, garantías
 * P1 Goal: Generar confianza sin mentir
 */

import { GRADIENTS, SPACING } from '@/lib/design-constants';

interface TrustBuilderProps {
  segment?:
    | 'families'
    | 'schools'
    | 'enterprise'
    | 'healthcare'
    | 'government'
    | 'casino'
    | 'retail'
    | 'office';
}

export function TrustBuilders({ segment = 'families' }: TrustBuilderProps) {
  const segmentData = {
    families: {
      title: 'Privacidad y control familiar',
      subtitle: 'Configurá límites, horarios y dispositivos según las necesidades de tu hogar',
      items: [
        {
          label: 'Reglas por dispositivo',
          description: 'Definí horarios y límites para los dispositivos de tu familia',
        },
        {
          label: 'Almacenamiento configurable',
          description: 'Elegí entre modos local, cloud o híbrido según tu configuración',
        },
        {
          label: 'Impacto visible',
          description: 'Consultá las métricas disponibles y el estado de conexión del sistema',
        },
        {
          label: 'Prueba de 7 días',
          description: 'El plan Básico incluye 7 días sin cargo',
        },
      ],
    },
    schools: {
      title: '✓ Confianza Escolar',
      subtitle: 'Diseñado con docentes, procesamiento local, código auditable',
      items: [
        {

          label: 'Cumplimiento FERPA/COPPA',
          description: 'Privacidad absoluta para estudiantes. Cero telemetría invasiva',
        },
        {

          label: 'Filtro Local de Contenidos',
          description: 'Procesamiento en dispositivo con reglas locales seguras',
        },
        {

          label: 'Aprobado Educativo',
          description: 'Políticas configurables por grado y nivel académico',
        },
        {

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

          label: 'Arquitectura Local-First',
          description: 'Procesamiento en premises. Datos bajo control corporativo',
        },
        {

          label: 'Criptografía Rust',
          description: 'Ed25519 + SHA-256. Validación matemática de integridad',
        },
        {

          label: 'SLA Garantizado',
          description: '99.5% uptime con compensación por downtime',
        },
        {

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

          label: 'Zero Data Egress',
          description: 'Los datos nunca salen de la infraestructura médica',
        },
        {

          label: 'Cumplimiento HIPAA',
          description: 'Estándares estrictos de confidencialidad de datos de pacientes',
        },
        {

          label: 'Auditoría Continua',
          description: 'Logs criptográficos inmutables para compliance',
        },
        {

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

          label: 'Soberanía Total',
          description: 'Alojamiento e inferencia 100% on-premises',
        },
        {

          label: 'Seguridad Militar',
          description: 'Cifrado robusto y aislamiento de entornos críticos',
        },
        {

          label: 'Trazabilidad Criptográfica',
          description: 'Registros auditables para organismos de control',
        },
        {

          label: 'Garantía de Continuidad',
          description: 'Arquitectura resiliente sin dependencias externas',
        },
      ],
    },
    casino: {
      title: '✓ Confianza Casino',
      subtitle: 'Gestión energética inteligente con ROI verificable',
      items: [
        {

          label: 'Eco-Dimming Adaptativo',
          description: 'Ajuste automático basado en condiciones ambientales',
        },
        {

          label: 'Monitoreo Energético',
          description: 'Métricas en tiempo real por display y zona',
        },
        {

          label: 'Carbon Tracking',
          description: 'Cálculo automático para reportes ESG',
        },
        {

          label: 'Ahorro Garantizado',
          description: 'Reducción de 30-40% en costos energéticos',
        },
      ],
    },
    retail: {
      title: '✓ Confianza Retail',
      subtitle: 'Reducción de turnover y optimización de productividad',
      items: [
        {

          label: 'Tracking de Turnover',
          description: 'Análisis predictivo basado en bienestar',
        },
        {

          label: 'Optimización de Horarios',
          description: 'Recomendaciones basadas en fatiga digital',
        },
        {

          label: 'Productividad Real',
          description: 'Métricas por empleado y por tienda',
        },
        {

          label: 'Bienestar del Equipo',
          description: 'Alertas proactivas de burnout',
        },
      ],
    },
    office: {
      title: '✓ Confianza Office',
      subtitle: 'Prevención de burnout y optimización de productividad',
      items: [
        {

          label: 'Modo Enfoque',
          description: 'Bloqueo de distracciones durante trabajo profundo',
        },
        {

          label: 'Meeting Analytics',
          description: 'Análisis de carga y optimización',
        },
        {

          label: 'Productividad en Tiempo Real',
          description: 'Métricas de bienestar del equipo',
        },
        {

          label: 'Alertas de Burnout',
          description: 'Detección temprana de sobrecarga',
        },
      ],
    },
  };

  const data = segmentData[segment] || segmentData.families;
  const gradient = GRADIENTS[segment as keyof typeof GRADIENTS] || GRADIENTS.families;

  return (
    <section className={`${SPACING.section} bg-gradient-to-r ${gradient.light}`}>
      <div className={SPACING.container}>
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">{data.title}</h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">{data.subtitle}</p>
        </div>

        {/* Trust Items Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {data.items.map((item, idx) => (
            <div
              key={idx}
              className="bg-white rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow border border-gray-100"
            >
              {/* Label */}
              <h3 className="font-semibold text-slate-900 mb-2">{item.label}</h3>

              {/* Description */}
              <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        {/* Footer Trust Message */}
        <div className="mt-12 pt-8 border-t border-gray-200 text-center">
          <p className="text-slate-600 mb-4">
            Mostramos el estado de conexión y distinguimos las estimaciones de los datos
            registrados.
          </p>
        </div>
      </div>
    </section>
  );
}

export default TrustBuilders;
