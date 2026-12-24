import type { NormStandard } from '../types.js';

export const ISO_22000: NormStandard = {
  id: 'iso-22000',
  name: 'ISO 22000:2018 — Sistemas de gestión de la inocuidad de los alimentos',
  version: '2018',
  domain: 'food_safety',
  clauses: [
    {
      id: '4',
      title: 'Contexto de la organización',
      description:
        'Definir el alcance y contexto del sistema de gestión de inocuidad de los alimentos (SGIA).',
      mandatory: true,
      checks: [
        {
          id: '4.scope',
          description: 'Alcance del SGIA documentado y comunicado.',
          evidence_required: ['Documento de alcance'],
        },
        {
          id: '4.context',
          description: 'Contexto interno y externo analizado.',
          evidence_required: ['Análisis de contexto'],
        },
      ],
    },
    {
      id: '5',
      title: 'Liderazgo',
      description: 'Compromiso de la alta dirección y asignación de roles y responsabilidades.',
      mandatory: true,
      checks: [
        {
          id: '5.commitment',
          description: 'Compromiso de la dirección documentado.',
          evidence_required: ['Política de inocuidad'],
        },
        {
          id: '5.roles',
          description: 'Responsabilidades y autoridades definidas.',
          evidence_required: ['Organigrama'],
        },
      ],
    },
    {
      id: '6',
      title: 'Planificación',
      description: 'Planificación de la gestión de la inocuidad, incluyendo peligros y riesgos.',
      mandatory: true,
      checks: [
        {
          id: '6.hazards',
          description: 'Identificación y evaluación de peligros.',
          evidence_required: ['Matriz de peligros'],
        },
        {
          id: '6.risks',
          description: 'Riesgos y oportunidades del SGIA considerados.',
          evidence_required: ['Análisis de riesgos'],
        },
      ],
    },
    {
      id: '7',
      title: 'Apoyo',
      description:
        'Recursos, competencia, toma de conciencia, comunicación y información documentada.',
      mandatory: true,
      checks: [
        {
          id: '7.resources',
          description: 'Recursos adecuados provistos.',
          evidence_required: ['Plan de recursos'],
        },
        {
          id: '7.competence',
          description: 'Competencia del personal asegurada.',
          evidence_required: ['Registros de capacitación'],
        },
      ],
    },
    {
      id: '8',
      title: 'Operación',
      description: 'Planificación y control operacional, incluyendo HACCP y PRPs.',
      mandatory: true,
      checks: [
        {
          id: '8.haccp',
          description: 'Plan HACCP implementado y mantenido.',
          evidence_required: ['Plan HACCP'],
        },
        {
          id: '8.prcs',
          description: 'Programas de requisitos previos (PRPs) definidos.',
          evidence_required: ['Documentos PRPs'],
        },
      ],
    },
    {
      id: '9',
      title: 'Evaluación del desempeño',
      description:
        'Seguimiento, medición, análisis, auditoría interna y revisión por la dirección.',
      mandatory: true,
      checks: [
        {
          id: '9.audit',
          description: 'Auditorías internas realizadas periódicamente.',
          evidence_required: ['Plan de auditoría'],
        },
        {
          id: '9.review',
          description: 'Revisión por la dirección documentada.',
          evidence_required: ['Actas de revisión'],
        },
      ],
    },
    {
      id: '10',
      title: 'Mejora',
      description: 'No conformidades, acciones correctivas y mejora continua.',
      mandatory: true,
      checks: [
        {
          id: '10.nonconformity',
          description: 'Gestión de no conformidades establecida.',
          evidence_required: ['Registros de NC'],
        },
        {
          id: '10.improvement',
          description: 'Mejora continua del SGIA demostrada.',
          evidence_required: ['Plan de mejora'],
        },
      ],
    },
    {
      id: '2.3',
      title: 'Programas de requisitos previos',
      description: 'PRPs para infraestructura, higiene y control de plagas según el estándar.',
      mandatory: true,
      checks: [
        {
          id: '2.3.infra',
          description: 'Infraestructura adecuada para inocuidad.',
          evidence_required: ['Plano de planta'],
        },
        {
          id: '2.3.hygiene',
          description: 'Control de higiene y plagas implementado.',
          evidence_required: ['Registro de plagas'],
        },
      ],
    },
    {
      id: '8.5',
      title: 'Planificación y control operacional',
      description: 'Control operacional basado en principios HACCP y validación de procesos.',
      mandatory: true,
      checks: [
        {
          id: '8.5.ccp',
          description: 'Puntos críticos de control (CCP) identificados.',
          evidence_required: ['Diagrama de flujo'],
        },
        {
          id: '8.5.validation',
          description: 'Validación de medidas de control realizada.',
          evidence_required: ['Informe de validación'],
        },
      ],
    },
    {
      id: '8.6',
      title: 'Trazabilidad',
      description: 'Sistema de trazabilidad para identificar lotes y productos.',
      mandatory: true,
      checks: [
        {
          id: '8.6.trace',
          description: 'Sistema de trazabilidad funcional.',
          evidence_required: ['Procedimiento de trazabilidad'],
        },
        {
          id: '8.6.lot',
          description: 'Identificación de lotes en productos.',
          evidence_required: ['Etiquetado de lotes'],
        },
      ],
    },
  ],
};
