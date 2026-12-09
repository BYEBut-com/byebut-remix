/**
 * TrustBuilders - Sección de confianza sin stats inventados
 * Muestra: certificaciones reales, características verificables, garantías
 * P1 Goal: Generar confianza sin mentir
 */

import { SPACING } from '@/lib/design-constants';

interface TrustBuilderProps {
  segment?: string;
}

export function TrustBuilders({ segment = 'families' }: TrustBuilderProps) {
  const segmentData: Record<
    string,
    { title: string; subtitle: string; items: { label: string; description: string }[] }
  > = {
    families: {
      title: 'Transparencia del piloto familiar',
      subtitle:
        'El panel familiar está en demostración y todavía no muestra datos de dispositivos.',
      items: [
        {
          label: '[DEMO] Panel ilustrativo',
          description: 'Los datos mostrados no provienen de dispositivos conectados.',
        },
        {
          label: 'Integración pendiente',
          description:
            'La conexión y el control real de dispositivos aún no están disponibles en esta vista.',
        },
        {
          label: 'Sin métricas verificadas',
          description:
            'No se presentan ahorros energéticos, métricas de bienestar ni certificados reales.',
        },
        {
          label: 'Planes para Uruguay pendientes',
          description: 'Precios y contratación se publicarán cuando el flujo local esté validado.',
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
      subtitle: 'Arquitectura verificable, cifrado robusto, despliegue flexible',
      items: [
        {
          label: 'Despliegue On-Premises',
          description: 'Disponible self-hosted para control total de datos corporativos',
        },
        {
          label: 'Criptografía Rust',
          description: 'Ed25519 + SHA-256. Validación matemática de integridad',
        },
        {
          label: 'Control de Acceso',
          description: 'Roles, permisos y auditoría de acciones por usuario',
        },
        {
          label: 'Soporte Técnico',
          description: 'Acompañamiento en integración y despliegue',
        },
      ],
    },
    healthcare: {
      title: '✓ Confianza Sanitaria',
      subtitle: 'Protección de datos sensibles y bienestar digital',
      items: [
        {
          label: 'Despliegue Aislado',
          description: 'Opción on-premises para que los datos no salgan de tu infraestructura',
        },
        {
          label: 'Privacidad por Diseño',
          description: 'Minimización de datos y controles de acceso configurables',
        },
        {
          label: 'Auditoría',
          description: 'Logs de actividad para revisión y compliance interno',
        },
        {
          label: 'Soporte Especializado',
          description: 'Acompañamiento en integración con sistemas de salud',
        },
      ],
    },
    government: {
      title: '✓ Confianza Institucional',
      subtitle: 'Soberanía de datos y seguridad verificable',
      items: [
        {
          label: 'Soberanía de Datos',
          description: 'Despliegue on-premises: hosting e inferencia dentro de tu infraestructura',
        },
        {
          label: 'Cifrado Robusto',
          description: 'Criptografía verificada y aislamiento de entornos críticos',
        },
        {
          label: 'Trazabilidad',
          description: 'Registros auditables para organismos de control',
        },
        {
          label: 'Arquitectura Resiliente',
          description: 'Diseño tolerante a fallos y recuperable',
        },
      ],
    },
    casino: {
      title: '✓ Confianza Eco Timing',
      subtitle: 'Gestión energética inteligente para operaciones sostenibles',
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
          label: 'Pago por Resultado',
          description: 'Modelo pay-per-savings: se factura según la energía medida como ahorrada',
        },
      ],
    },
    retail: {
      title: '✓ Confianza Retail',
      subtitle: 'Reducción de turnover y optimización de productividad',
      items: [
        {
          label: 'Bienestar del Equipo',
          description: 'Fatiga digital y carga laboral por empleado',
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
          label: 'Carga de Trabajo',
          description: 'Señales de sobrecarga y fatiga digital',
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

  return (
    <section
      className={`${SPACING.section} bg-transparent text-zinc-100 border-t border-zinc-800/60`}
    >
      <div className={SPACING.container}>
        <div className="text-center mb-16">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-zinc-50 tracking-tight mb-4">
            {data.title}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {data.subtitle}
          </p>
        </div>

        {/* Trust Items Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {data.items.map((item: { label: string; description: string }, idx: number) => (
            <div
              key={idx}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 transition-colors hover:border-zinc-700"
            >
              {/* Label */}
              <h3 className="font-display font-semibold text-zinc-100 mb-2">{item.label}</h3>

              {/* Description */}
              <p className="text-sm text-zinc-400 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        {/* Footer Trust Message */}
        <div className="mt-12 pt-8 border-t border-zinc-800/60 text-center">
          <p className="text-sm text-zinc-400">
            Mostramos el estado de conexión y distinguimos las estimaciones de los datos
            registrados.
          </p>
        </div>
      </div>
    </section>
  );
}

export default TrustBuilders;
