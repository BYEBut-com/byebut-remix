import type { NormStandard } from '../types.js';

export const ISO_14001: NormStandard = {
  id: 'iso-14001',
  name: 'Sistemas de gestión ambiental — Requisitos con orientación para su uso',
  version: '2015',
  domain: 'ambiental',
  clauses: [
    {
      id: '4',
      title: 'Contexto de la organización',
      description:
        'Determinar factores internos/externos, partes interesadas y alcance del sistema de gestión ambiental.',
      mandatory: true,
      checks: [
        {
          id: '4.contexto',
          description:
            'Documentar factores ambientales internos y externos relevantes para el propósito de la organización.',
          evidence_required: ['Análisis de contexto', 'Acta de partes interesadas'],
        },
        {
          id: '4.alcance',
          description:
            'Definir y documentar el alcance del SGAM, incluyendo límites, actividades y sitios físicos.',
          evidence_required: ['Documento de alcance', 'Mapa de procesos'],
        },
      ],
    },
    {
      id: '5.1',
      title: 'Liderazgo y compromiso',
      description:
        'La alta dirección debe demostrar liderazgo y compromiso con el SGAM y su integración en la estrategia.',
      mandatory: true,
      checks: [
        {
          id: '5.1.liderazgo',
          description:
            'Evidencia de que la alta dirección asume la responsabilidad de la eficacia del SGAM.',
          evidence_required: ['Minuta de reunión', 'Declaración de responsabilidad'],
        },
        {
          id: '5.1.integracion',
          description:
            'El SGAM está integrado en los procesos de negocio y estrategias organizacionales.',
          evidence_required: ['Estrategia corporativa', 'Plan de negocio'],
        },
      ],
    },
    {
      id: '5.2',
      title: 'Política ambiental',
      description:
        'Establecer una política ambiental apropiada al propósito y contexto, con compromiso de mejora continua.',
      mandatory: true,
      checks: [
        {
          id: '5.2.politica',
          description:
            'La política incluye compromiso con prevención de la contaminación y cumplimiento de obligaciones.',
          evidence_required: ['Política ambiental firmada', 'Comunicación interna'],
        },
        {
          id: '5.2.comunicacion',
          description: 'La política es comunicada, entendida y aplicada en toda la organización.',
          evidence_required: ['Material de difusión', 'Entrevistas a empleados'],
        },
      ],
    },
    {
      id: '6.1.2',
      title: 'Aspectos e impactos ambientales',
      description:
        'Identificar aspectos ambientales de las actividades, productos y servicios, y evaluar sus impactos.',
      mandatory: true,
      checks: [
        {
          id: '6.1.2.identificacion',
          description:
            'Metodología documentada para identificar aspectos ambientales en todo el ciclo de vida.',
          evidence_required: ['Matriz de aspectos', 'Procedimiento de identificación'],
        },
        {
          id: '6.1.2.significancia',
          description:
            'Criterios definidos para determinar la significancia de los impactos ambientales.',
          evidence_required: ['Criterios de significancia', 'Lista de aspectos significativos'],
        },
      ],
    },
    {
      id: '6.1.3',
      title: 'Obligaciones de cumplimiento',
      description:
        'Determinar y tener acceso a las obligaciones de cumplimiento ambiental aplicables.',
      mandatory: true,
      checks: [
        {
          id: '6.1.3.leyes',
          description:
            'Inventario de leyes, reglamentos y requisitos legales ambientales vigentes y aplicables.',
          evidence_required: ['Matriz legal', 'Registro de licencias'],
        },
        {
          id: '6.1.3.acceso',
          description:
            'Proceso para mantener actualizada la información sobre obligaciones de cumplimiento.',
          evidence_required: ['Procedimiento de vigilancia', 'Fuentes de información'],
        },
      ],
    },
    {
      id: '6.2',
      title: 'Objetivos ambientales y planificación',
      description:
        'Establecer objetivos ambientales medibles, coherentes con la política, y planificar acciones.',
      mandatory: true,
      checks: [
        {
          id: '6.2.objetivos',
          description:
            'Objetivos ambientales específicos, medibles y alcanzables, alineados con la política.',
          evidence_required: ['Documento de objetivos', 'Indicadores KPI'],
        },
        {
          id: '6.2.acciones',
          description:
            'Plan de acción detallado con recursos, responsables, plazos y criterios de éxito.',
          evidence_required: ['Plan de acción', 'Asignación de recursos'],
        },
      ],
    },
    {
      id: '7.2',
      title: 'Conocimiento',
      description:
        'Determinar el conocimiento necesario para el funcionamiento del SGAM y su eficacia.',
      mandatory: true,
      checks: [
        {
          id: '7.2.conocimiento',
          description:
            'Identificación del conocimiento técnico y normativo necesario para operar el SGAM.',
          evidence_required: ['Matriz de competencias', 'Planes de formación'],
        },
        {
          id: '7.2.acceso',
          description:
            'Acceso a información externa relevante sobre aspectos ambientales y tecnología.',
          evidence_required: ['Suscripciones técnicas', 'Biblioteca normativa'],
        },
      ],
    },
    {
      id: '8.1',
      title: 'Planificación y control operacional',
      description:
        'Establecer criterios para el control operacional y controlar las operaciones de forma coherente.',
      mandatory: true,
      checks: [
        {
          id: '8.1.criterios',
          description:
            'Criterios operacionales definidos para actividades asociadas a aspectos significativos.',
          evidence_required: ['Procedimientos operativos', 'Estándares de trabajo'],
        },
        {
          id: '8.1.control',
          description:
            'Controles operacionales implementados y documentados para garantizar el cumplimiento.',
          evidence_required: ['Registros de operación', 'Listas de verificación'],
        },
      ],
    },
    {
      id: '8.2',
      title: 'Preparación y respuesta ante emergencias',
      description:
        'Planificar la preparación y respuesta ante situaciones de emergencia ambientales potenciales.',
      mandatory: true,
      checks: [
        {
          id: '8.2.plan',
          description:
            'Plan de emergencias ambiental que identifica escenarios y recursos necesarios.',
          evidence_required: ['Plan de emergencias', 'Análisis de riesgos'],
        },
        {
          id: '8.2.ejercicios',
          description:
            'Simulacros periódicos para probar la eficacia de la respuesta ante emergencias.',
          evidence_required: ['Actas de simulacros', 'Informe de lecciones aprendidas'],
        },
      ],
    },
    {
      id: '9.1',
      title: 'Seguimiento, medición y evaluación',
      description:
        'Determinar qué debe seguirse y medirse, métodos y criterios de desempeño ambiental.',
      mandatory: true,
      checks: [
        {
          id: '9.1.seguimiento',
          description:
            'Programa de seguimiento de emisiones, consumos y cumplimiento de objetivos.',
          evidence_required: ['Tablero de indicadores', 'Datos de medición'],
        },
        {
          id: '9.1.evaluacion',
          description:
            'Evaluación periódica del desempeño ambiental contra los objetivos establecidos.',
          evidence_required: ['Informes de desempeño', 'Análisis de tendencias'],
        },
      ],
    },
    {
      id: '9.2',
      title: 'Auditoría interna',
      description:
        'Realizar auditorías internas a intervalos planificados para determinar la conformidad del SGAM.',
      mandatory: true,
      checks: [
        {
          id: '9.2.plan',
          description:
            'Plan de auditoría interna anual con criterios, alcance y frecuencia definidos.',
          evidence_required: ['Plan de auditoría', 'Calendario de auditorías'],
        },
        {
          id: '9.2.resultados',
          description: 'Registros de hallazgos de auditoría y acciones correctivas implementadas.',
          evidence_required: ['Informes de auditoría', 'Registro de no conformidades'],
        },
      ],
    },
    {
      id: '10.1',
      title: 'Mejora continua',
      description:
        'Identificar oportunidades de mejora y aplicarlas para mejorar la eficacia del SGAM.',
      mandatory: true,
      checks: [
        {
          id: '10.1.oportunidades',
          description:
            'Proceso para identificar oportunidades de mejora ambiental a partir de datos y auditorías.',
          evidence_required: ['Análisis de oportunidades', 'Propuestas de mejora'],
        },
        {
          id: '10.1.implementacion',
          description:
            'Implementación y seguimiento de acciones de mejora para el desempeño ambiental.',
          evidence_required: ['Plan de mejora', 'Resultados de implementación'],
        },
      ],
    },
  ],
};
