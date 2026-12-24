import type { NormStandard } from '../types.js';

export const ISO_9001: NormStandard = {
  id: 'iso-9001',
  name: 'Sistemas de gestión de la calidad - Requisitos',
  version: '2015',
  domain: 'quality_management',
  clauses: [
    {
      id: '4',
      title: 'Contexto de la organización',
      description:
        'La organización debe determinar las cuestiones internas y externas que son relevantes para su propósito y dirección estratégica, y que afectan a su capacidad para lograr los resultados previstos de su sistema de gestión de la calidad.',
      mandatory: true,
      checks: [
        {
          id: '4.1',
          description:
            'La organización debe determinar las cuestiones internas y externas relevantes para su propósito y dirección estratégica.',
          evidence_required: [
            'Análisis de contexto (PESTEL o similar)',
            'Actas de reuniones de dirección sobre contexto',
          ],
        },
        {
          id: '4.2',
          description:
            'La organización debe determinar las partes interesadas y sus requisitos que son relevantes para el sistema de gestión de la calidad.',
          evidence_required: [
            'Lista de partes interesadas',
            'Matriz de requisitos de partes interesadas',
          ],
        },
        {
          id: '4.3',
          description:
            'La organización debe determinar el alcance de su sistema de gestión de la calidad, considerando las cuestiones de las cláusulas 4.1 y 4.2.',
          evidence_required: [
            'Declaración de alcance del SGQ',
            'Diagrama de procesos incluidos en el alcance',
          ],
        },
        {
          id: '4.4',
          description:
            'La organización debe establecer, implementar, mantener y mejorar continuamente un sistema de gestión de la calidad, incluidos los procesos que se necesitan y sus interacciones.',
          evidence_required: [
            'Mapa de procesos del SGQ',
            'Procedimiento de control de procesos',
            'Registros de interacción entre procesos',
          ],
        },
      ],
    },
    {
      id: '5',
      title: 'Liderazgo',
      description:
        'La alta dirección debe demostrar liderazgo y compromiso con el sistema de gestión de la calidad, estableciendo la política de calidad, roles y responsabilidades.',
      mandatory: true,
      checks: [
        {
          id: '5.1',
          description:
            'La alta dirección debe demostrar liderazgo y compromiso en relación con el sistema de gestión de la calidad, incluyendo la asunción de responsabilidad por la eficacia del SGQ.',
          evidence_required: [
            'Actas de reuniones de alta dirección',
            'Política de calidad aprobada',
            'Evidencia de asignación de recursos',
          ],
        },
        {
          id: '5.2',
          description:
            'La alta dirección debe establecer una política de calidad que sea apropiada al propósito y contexto de la organización, y que proporcione un marco para el establecimiento de objetivos de calidad.',
          evidence_required: [
            'Documento de política de calidad',
            'Evidencia de comunicación de la política',
            'Evidencia de revisión de la política',
          ],
        },
        {
          id: '5.3',
          description:
            'La alta dirección debe asegurar que se asignen y sean comprensibles las responsabilidades y autoridades para los roles pertinentes dentro de la organización.',
          evidence_required: [
            'Organigrama actualizado',
            'Descripciones de puestos',
            'Matriz de responsabilidades RACI',
          ],
        },
      ],
    },
    {
      id: '6',
      title: 'Planificación',
      description:
        'La organización debe planificar las acciones para abordar los riesgos y oportunidades, establecer objetivos de calidad y planificar los cambios en el sistema de gestión de la calidad.',
      mandatory: true,
      checks: [
        {
          id: '6.1',
          description:
            'La organización debe determinar los riesgos y oportunidades que se necesitan abordar para asegurar que el sistema de gestión de la calidad pueda lograr sus resultados previstos.',
          evidence_required: [
            'Matriz de riesgos y oportunidades',
            'Plan de acciones para riesgos',
            'Evidencia de evaluación de riesgos',
          ],
        },
        {
          id: '6.2',
          description:
            'La organización debe establecer objetivos de calidad en las funciones, niveles y procesos pertinentes, que sean medibles y coherentes con la política de calidad.',
          evidence_required: [
            'Lista de objetivos de calidad',
            'Planes de acción para objetivos',
            'Indicadores de desempeño (KPIs)',
          ],
        },
        {
          id: '6.3',
          description:
            'La organización debe planificar los cambios necesarios en el sistema de gestión de la calidad, asegurando que el SGQ mantenga su integridad.',
          evidence_required: [
            'Procedimiento de gestión de cambios',
            'Registros de cambios implementados',
            'Evaluación de impacto de cambios',
          ],
        },
      ],
    },
    {
      id: '7',
      title: 'Soporte',
      description:
        'La organización debe determinar y proporcionar los recursos necesarios para el establecimiento, implementación, mantenimiento y mejora continua del sistema de gestión de la calidad.',
      mandatory: true,
      checks: [
        {
          id: '7.1',
          description:
            'La organización debe determinar y proporcionar los recursos necesarios para el establecimiento, implementación, mantenimiento y mejora continua del SGQ.',
          evidence_required: [
            'Presupuesto del SGQ',
            'Inventario de recursos',
            'Evidencia de asignación de recursos',
          ],
        },
        {
          id: '7.2',
          description:
            'La organización debe determinar la competencia necesaria del trabajo que afecta al desempeño y la eficacia del SGQ, y asegurar que el personal sea competente.',
          evidence_required: [
            'Matriz de competencias',
            'Planes de formación',
            'Registros de capacitación',
            'Evaluaciones de competencia',
          ],
        },
        {
          id: '7.3',
          description:
            'La organización debe asegurar que las personas que realizan trabajo bajo su control sean conscientes de la política de calidad, los objetivos de calidad pertinentes y su contribución a la eficacia del SGQ.',
          evidence_required: [
            'Inducción de nuevos empleados',
            'Comunicaciones internas',
            'Encuestas de toma de conciencia',
          ],
        },
        {
          id: '7.4',
          description:
            'La organización debe determinar las comunicaciones necesarias para el SGQ, incluyendo qué comunicar, cuándo, con quién, cómo y quién comunica.',
          evidence_required: [
            'Plan de comunicación',
            'Registros de comunicaciones internas y externas',
            'Procedimiento de comunicación',
          ],
        },
        {
          id: '7.5',
          description:
            'La organización debe establecer, implementar y mantener el sistema de gestión de la calidad, y conservar la información documentada requerida por la norma.',
          evidence_required: [
            'Manual de calidad',
            'Procedimientos documentados',
            'Control de documentos y registros',
            'Sistema de gestión documental',
          ],
        },
      ],
    },
    {
      id: '8',
      title: 'Operación',
      description:
        'La organización debe planificar, implementar y controlar los procesos necesarios para satisfacer los requisitos para la provisión de productos y servicios, y gestionar los procesos externos, el diseño y desarrollo, y la producción.',
      mandatory: true,
      checks: [
        {
          id: '8.1',
          description:
            'La organización debe planificar, implementar y controlar los procesos necesarios para satisfacer los requisitos para la provisión de productos y servicios, y gestionar los procesos determinados como externos.',
          evidence_required: [
            'Mapa de procesos operativos',
            'Criterios de aceptación de productos/servicios',
            'Procedimientos de control de procesos',
          ],
        },
        {
          id: '8.2',
          description:
            'La organización debe establecer procesos para la comunicación con clientes, la determinación de requisitos para productos y servicios, y la revisión de requisitos antes de comprometerse a entregarlos.',
          evidence_required: [
            'Procedimiento de gestión de requisitos',
            'Registros de revisión de requisitos',
            'Comunicaciones con clientes',
          ],
        },
        {
          id: '8.3',
          description:
            'La organización debe establecer, implementar y mantener un proceso de diseño y desarrollo para asegurar los resultados posteriores de productos y servicios.',
          evidence_required: [
            'Plan de diseño y desarrollo',
            'Criterios de diseño',
            'Registros de verificación y validación',
            'Control de cambios de diseño',
          ],
        },
        {
          id: '8.4',
          description:
            'La organización debe asegurar que los procesos, productos y servicios determinados como externos estén conformes con los requisitos, y controlar los proveedores externos.',
          evidence_required: [
            'Lista de proveedores aprobados',
            'Criterios de selección de proveedores',
            'Evaluaciones de proveedores',
            'Acuerdos con proveedores',
          ],
        },
        {
          id: '8.5',
          description:
            'La organización debe planificar y controlar las condiciones para la producción y provisión del servicio, incluyendo la disponibilidad de información documentada y el seguimiento de los procesos.',
          evidence_required: [
            'Instrucciones de trabajo',
            'Registros de producción',
            'Control de condiciones de producción',
            'Mediciones y monitoreo de procesos',
          ],
        },
        {
          id: '8.6',
          description:
            'La organización debe implementar arreglos para la liberación de productos y servicios a los clientes en las etapas apropiadas, asegurando que los criterios de aceptación se hayan cumplido.',
          evidence_required: [
            'Registros de liberación',
            'Criterios de aceptación documentados',
            'Autorizaciones de liberación',
            'Trazabilidad de lotes/series',
          ],
        },
        {
          id: '8.7',
          description:
            'La organización debe asegurarse de que la salida que no es conforme con sus requisitos sea identificada y controlada para prevenir su uso o entrega no intencional.',
          evidence_required: [
            'Procedimiento de no conformidades',
            'Registros de no conformidades',
            'Acciones correctivas para no conformidades',
            'Control de productos no conformes',
          ],
        },
      ],
    },
    {
      id: '9',
      title: 'Evaluación del desempeño',
      description:
        'La organización debe determinar qué necesita ser monitorizado y medido, los métodos de monitorización, medición, análisis y evaluación, y cuando estas actividades deben realizarse.',
      mandatory: true,
      checks: [
        {
          id: '9.1',
          description:
            'La organización debe determinar qué necesita ser monitorizado y medido, los métodos de monitorización, medición, análisis y evaluación necesarios para asegurar el resultado conforme y la eficacia del SGQ.',
          evidence_required: [
            'Plan de monitorización y medición',
            'Indicadores de desempeño (KPIs)',
            'Resultados de análisis y evaluación',
            'Satisfacción del cliente',
          ],
        },
        {
          id: '9.2',
          description:
            'La organización debe realizar auditorías internas a intervalos planificados para proporcionar información sobre si el SGQ es conforme con los requisitos de la organización y de la norma.',
          evidence_required: [
            'Programa de auditorías internas',
            'Planes de auditoría',
            'Informes de auditoría',
            'Acciones correctivas de auditorías',
          ],
        },
        {
          id: '9.3',
          description:
            'La alta dirección debe revisar el sistema de gestión de la calidad de la organización a intervalos planificados para asegurar su conveniencia, adecuación, eficacia y alineación con la dirección estratégica.',
          evidence_required: [
            'Programa de revisión por la dirección',
            'Actas de revisión por la dirección',
            'Insumos de revisión',
            'Decisiones y acciones de revisión',
          ],
        },
      ],
    },
    {
      id: '10',
      title: 'Mejora',
      description:
        'La organización debe determinar y seleccionar las oportunidades de mejora e implementar las acciones necesarias para satisfacer los requisitos del cliente y mejorar la eficacia del SGQ.',
      mandatory: true,
      checks: [
        {
          id: '10.1',
          description:
            'La organización debe determinar y seleccionar las oportunidades de mejora e implementar las acciones necesarias para satisfacer los requisitos del cliente y mejorar la eficacia del SGQ.',
          evidence_required: [
            'Plan de mejora continua',
            'Proyectos de mejora',
            'Resultados de iniciativas de mejora',
            'Indicadores de mejora',
          ],
        },
        {
          id: '10.2',
          description:
            'La organización debe mantener un procedimiento para el control de no conformidades y acciones correctivas, incluyendo la evaluación de la necesidad de acciones para eliminar las causas de la no conformidad.',
          evidence_required: [
            'Procedimiento de acciones correctivas',
            'Registros de no conformidades',
            'Análisis de causas raíz',
            'Eficacia de acciones correctivas',
          ],
        },
        {
          id: '10.3',
          description:
            'La organización debe asegurar que la mejora continua de la adecuación, adecuación y eficacia del sistema de gestión de la calidad sea promovida.',
          evidence_required: [
            'Política de mejora continua',
            'Indicadores de mejora continua',
            'Resultados de auditorías de mejora',
            'Cultura de mejora continua',
          ],
        },
      ],
    },
  ],
};
