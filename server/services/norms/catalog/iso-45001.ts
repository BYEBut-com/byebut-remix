import type { NormStandard } from '../types.js';

/**
 * Catálogo de cláusulas ISO 45001:2018 — Sistemas de gestión de la seguridad
 * y salud en el trabajo. Estructura Annex SL adaptada a SST.
 */
export const ISO_45001: NormStandard = {
  id: 'iso-45001',
  name: 'ISO 45001:2018 - Sistemas de gestión de la seguridad y salud en el trabajo',
  version: '2018',
  domain: 'occupational_health_safety',
  clauses: [
    {
      id: '4',
      title: 'Contexto de la organización',
      description: 'Determinación de peligros, riesgos, oportunidades y partes interesadas en SST.',
      mandatory: true,
      checks: [
        {
          id: '4.peligros-riesgos',
          description: 'Identificar peligros, riesgos y oportunidades relevantes al SG-SST',
          evidence_required: ['Matriz de peligros y riesgos', 'Análisis de contexto'],
        },
        {
          id: '4.consulta-participacion',
          description: 'Evidenciar consulta y participación de los trabajadores',
          evidence_required: ['Registro de consultas', 'Actas de comité de SST'],
        },
      ],
    },
    {
      id: '5',
      title: 'Liderazgo y participación de los trabajadores',
      description: 'Compromiso de la alta dirección, política SST y roles definidos.',
      mandatory: true,
      checks: [
        {
          id: '5.politica-sst',
          description: 'Verificar existencia y difusión de la política de SST',
          evidence_required: ['Documento de política', 'Evidencia de comunicación'],
        },
        {
          id: '5.roles-responsabilidades',
          description: 'Confirmar asignación de roles, responsabilidades y autoridades',
          evidence_required: ['Organigrama SST', 'Descripciones de puesto'],
        },
      ],
    },
    {
      id: '6.1',
      title: 'Planificación - acciones para abordar riesgos',
      description: 'Evaluación de peligros y planificación de acciones de control.',
      mandatory: true,
      checks: [
        {
          id: '6.1.evaluacion-peligros',
          description: 'Verificar metodología de evaluación de peligros y riesgos',
          evidence_required: ['Procedimiento de evaluación', 'Registros de evaluación'],
        },
        {
          id: '6.1.requisitos-legales',
          description: 'Confirmar identificación de requisitos legales aplicables en SST',
          evidence_required: ['Matriz legal', 'Evidencia de actualización'],
        },
      ],
    },
    {
      id: '6.2',
      title: 'Objetivos de SST y planificación',
      description: 'Objetivos medibles de SST y planes para alcanzarlos.',
      mandatory: true,
      checks: [
        {
          id: '6.2.objetivos-medibles',
          description: 'Verificar objetivos SST medibles y coherentes con la política',
          evidence_required: ['Documento de objetivos', 'Indicadores de seguimiento'],
        },
        {
          id: '6.2.plan-accion',
          description: 'Confirmar planes de acción con responsables y plazos',
          evidence_required: ['Plan de acción SST', 'Cronograma'],
        },
      ],
    },
    {
      id: '7',
      title: 'Soporte',
      description: 'Recursos, competencia, toma de conciencia y comunicación en SST.',
      mandatory: true,
      checks: [
        {
          id: '7.competencia-formacion',
          description: 'Verificar competencia y formación del personal en SST',
          evidence_required: ['Registros de capacitación', 'Evaluaciones de competencia'],
        },
        {
          id: '7.comunicacion',
          description: 'Confirmar mecanismos de comunicación interna y externa de SST',
          evidence_required: ['Procedimiento de comunicación', 'Registros de comunicados'],
        },
      ],
    },
    {
      id: '8.1',
      title: 'Control operacional',
      description: 'Controles operacionales para eliminar o reducir riesgos de SST.',
      mandatory: true,
      checks: [
        {
          id: '8.1.jerarquia-controles',
          description: 'Verificar aplicación de la jerarquía de controles de riesgo',
          evidence_required: ['Procedimientos operativos', 'Registros de controles implementados'],
        },
        {
          id: '8.1.epp',
          description: 'Confirmar gestión y uso adecuado de equipos de protección personal',
          evidence_required: ['Registro de entrega de EPP', 'Procedimiento de uso de EPP'],
        },
      ],
    },
    {
      id: '8.1.4',
      title: 'Gestión de contratistas y compras',
      description: 'Control de riesgos de SST en contratistas, subcontratistas y adquisiciones.',
      mandatory: true,
      checks: [
        {
          id: '8.1.4.evaluacion-contratistas',
          description: 'Verificar criterios de evaluación SST para contratistas',
          evidence_required: ['Procedimiento de homologación', 'Registros de evaluación'],
        },
        {
          id: '8.1.4.coordinacion-actividades',
          description: 'Confirmar coordinación de actividades con contratistas en sitio',
          evidence_required: ['Permisos de trabajo', 'Actas de coordinación'],
        },
      ],
    },
    {
      id: '8.2',
      title: 'Preparación y respuesta ante emergencias',
      description: 'Planes de respuesta ante situaciones de emergencia potenciales.',
      mandatory: true,
      checks: [
        {
          id: '8.2.plan-emergencia',
          description: 'Verificar existencia de plan de respuesta ante emergencias',
          evidence_required: ['Plan de emergencia', 'Registro de simulacros'],
        },
        {
          id: '8.2.recursos-emergencia',
          description: 'Confirmar disponibilidad de recursos y brigadas de emergencia',
          evidence_required: ['Inventario de recursos', 'Listado de brigadistas'],
        },
      ],
    },
    {
      id: '9.1',
      title: 'Seguimiento, medición y evaluación',
      description: 'Monitoreo de incidentes, accidentes e indicadores de desempeño SST.',
      mandatory: true,
      checks: [
        {
          id: '9.1.monitoreo-incidentes',
          description: 'Verificar registro y análisis de incidentes y accidentes',
          evidence_required: ['Registro de incidentes', 'Investigación de causas'],
        },
        {
          id: '9.1.indicadores-desempeno',
          description: 'Confirmar seguimiento de indicadores de desempeño en SST',
          evidence_required: ['Tablero de indicadores', 'Informes periódicos'],
        },
      ],
    },
    {
      id: '9.2',
      title: 'Auditoría interna',
      description: 'Programa de auditorías internas del sistema de gestión de SST.',
      mandatory: true,
      checks: [
        {
          id: '9.2.programa-auditoria',
          description: 'Verificar existencia de programa anual de auditorías internas',
          evidence_required: ['Programa de auditoría', 'Informes de auditoría'],
        },
        {
          id: '9.2.seguimiento-hallazgos',
          description: 'Confirmar seguimiento al cierre de hallazgos de auditoría',
          evidence_required: ['Plan de acción correctiva', 'Evidencia de cierre'],
        },
      ],
    },
    {
      id: '9.3',
      title: 'Revisión por la dirección',
      description: 'Revisión periódica del desempeño y eficacia del SG-SST por la dirección.',
      mandatory: true,
      checks: [
        {
          id: '9.3.revision-direccion',
          description: 'Verificar realización periódica de revisiones por la dirección',
          evidence_required: ['Actas de revisión', 'Registro de decisiones'],
        },
        {
          id: '9.3.entradas-salidas',
          description: 'Confirmar entradas y salidas documentadas de la revisión',
          evidence_required: ['Informe de entradas', 'Acciones derivadas'],
        },
      ],
    },
    {
      id: '10',
      title: 'Mejora continua',
      description: 'Gestión de incidentes, no conformidades y acciones de mejora del SG-SST.',
      mandatory: true,
      checks: [
        {
          id: '10.no-conformidades',
          description: 'Verificar tratamiento de no conformidades y acciones correctivas',
          evidence_required: ['Registro de no conformidades', 'Acciones correctivas'],
        },
        {
          id: '10.mejora-continua',
          description: 'Confirmar evidencia de mejora continua del desempeño en SST',
          evidence_required: ['Plan de mejora', 'Indicadores de progreso'],
        },
      ],
    },
  ],
};
