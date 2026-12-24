/** ISO/IEC 17025:2017 — cláusulas con checks (datos del catálogo norms/). */
import type { NormStandard } from '../types.js';

export const ISO_17025: NormStandard = {
  id: 'iso-iec-17025',
  name: 'ISO/IEC 17025',
  version: '2017',
  domain: 'laboratory_testing_calibration',
  clauses: [
    {
      id: '4.1',
      title: 'Impartiality',
      description:
        'The laboratory shall be impartial and structurally independent from activities that could compromise impartiality.',
      mandatory: true,
      checks: [
        {
          id: '4.1.impartiality_statement',
          description: 'Declaración de imparcialidad documentada y aprobada por la dirección',
          evidence_required: ['impartiality_statement', 'management_approval'],
        },
        {
          id: '4.1.conflict_register',
          description: 'Registro de conflictos de interés y análisis de riesgo de imparcialidad',
          evidence_required: ['conflict_of_interest_register', 'risk_analysis'],
        },
      ],
    },
    {
      id: '4.2',
      title: 'Confidentiality',
      description: 'The laboratory shall be responsible for the confidentiality of information.',
      mandatory: true,
      checks: [
        {
          id: '4.2.confidentiality_policy',
          description:
            'Política de confidencialidad documentada que cubre personal, subcontratistas y equipos',
          evidence_required: ['confidentiality_policy', 'nda_records'],
        },
      ],
    },
    {
      id: '5.1',
      title: 'General requirements — management system',
      description:
        'Establish and maintain a management system appropriate to the scope of activities.',
      mandatory: true,
      checks: [
        {
          id: '5.1.qms_manual',
          description:
            'Manual de calidad o sistema de gestión documentado cubriendo el alcance declarado',
          evidence_required: ['qms_manual', 'scope_statement'],
        },
      ],
    },
    {
      id: '5.2',
      title: 'Personnel',
      description: 'Personnel shall be competent, qualified and continuously evaluated.',
      mandatory: true,
      checks: [
        {
          id: '5.2.competence_matrix',
          description: 'Matriz de competencias por puesto y por técnica',
          evidence_required: ['competence_matrix', 'job_descriptions'],
        },
        {
          id: '5.2.training_records',
          description: 'Registros de formación, entrenamiento y evaluación de desempeño',
          evidence_required: ['training_records', 'performance_reviews'],
        },
      ],
    },
    {
      id: '5.3',
      title: 'Accommodation and environmental conditions',
      description:
        'Facilities and environmental conditions shall permit valid performance of tests/calibrations.',
      mandatory: true,
      checks: [
        {
          id: '5.3.facilities',
          description: 'Control de condiciones ambientales (temperatura, humedad) con registros',
          evidence_required: ['environmental_monitoring_records', 'facility_layout'],
        },
      ],
    },
    {
      id: '5.4',
      title: 'Equipment',
      description: 'Equipment shall be fit for purpose, calibrated and maintained.',
      mandatory: true,
      checks: [
        {
          id: '5.4.equipment_inventory',
          description: 'Inventario de equipos con estado de calibración y trazabilidad',
          evidence_required: ['equipment_inventory', 'calibration_certificates'],
        },
        {
          id: '5.4.maintenance_records',
          description: 'Registros de mantenimiento y verificación intermedia',
          evidence_required: ['maintenance_records', 'intermediate_checks'],
        },
      ],
    },
    {
      id: '5.5',
      title: 'Metrological traceability',
      description: 'Measurement results shall be metrologically traceable to SI units.',
      mandatory: true,
      checks: [
        {
          id: '5.5.traceability',
          description: 'Declaraciones de trazabilidad metrológica y calibraciones contra patrones',
          evidence_required: ['traceability_statements', 'calibration_reports'],
        },
      ],
    },
    {
      id: '5.6',
      title: 'Reference materials',
      description: 'Reference materials shall be suitable, traceable and managed.',
      mandatory: true,
      checks: [
        {
          id: '5.6.reference_materials',
          description: 'Inventario de materiales de referencia con certificados y vencimientos',
          evidence_required: ['reference_material_inventory', 'certificates'],
        },
      ],
    },
    {
      id: '5.7',
      title: 'Transport and handling of items',
      description: 'Procedures shall preserve the integrity of test/calibration items.',
      mandatory: true,
      checks: [
        {
          id: '5.7.handling_procedures',
          description: 'Procedimientos de manipulación, transporte y recepción de muestras',
          evidence_required: ['handling_procedures', 'chain_of_custody'],
        },
      ],
    },
    {
      id: '5.8',
      title: 'Test and calibration items',
      description: 'Items shall be identified and protected during all stages.',
      mandatory: true,
      checks: [
        {
          id: '5.8.item_identification',
          description: 'Sistema de identificación única de ítems y control de estado',
          evidence_required: ['identification_procedure', 'sample_register'],
        },
      ],
    },
    {
      id: '5.9',
      title: 'Sampling',
      description: 'Sampling methods shall be documented and validated where applicable.',
      mandatory: true,
      checks: [
        {
          id: '5.9.sampling_methods',
          description: 'Métodos de muestreo documentados y su validación',
          evidence_required: ['sampling_procedures', 'validation_records'],
        },
      ],
    },
    {
      id: '5.10',
      title: 'Laboratory control of processes',
      description: 'Processes shall be controlled to deliver valid results consistently.',
      mandatory: true,
      checks: [
        {
          id: '5.10.process_control',
          description: 'Controles de proceso documentados (SOPs) por técnica',
          evidence_required: ['sop_documents', 'process_flow'],
        },
      ],
    },
    {
      id: '5.11',
      title: 'Ensuring validity of results',
      description: 'QC measures shall monitor the validity of test/calibration results.',
      mandatory: true,
      checks: [
        {
          id: '5.11.qc_program',
          description: 'Programa de control de calidad: patrones, duplicados, ensayos de aptitud',
          evidence_required: ['qc_program', 'proficiency_testing_results', 'control_charts'],
        },
      ],
    },
    {
      id: '6.1',
      title: 'Review of requests and contracts',
      description:
        'Requests, tenders and contracts shall be reviewed for capability and resources.',
      mandatory: true,
      checks: [
        {
          id: '6.1.contract_review',
          description: 'Proceso de revisión de solicitudes/contratos con verificación de capacidad',
          evidence_required: ['contract_review_records', 'capability_checklist'],
        },
      ],
    },
    {
      id: '6.2',
      title: 'Method selection and validation',
      description: 'Methods shall be appropriate, verified and validated.',
      mandatory: true,
      checks: [
        {
          id: '6.2.method_validation',
          description: 'Registros de validación/verificación de métodos por técnica',
          evidence_required: ['method_validation_reports', 'verification_records'],
        },
      ],
    },
    {
      id: '6.3',
      title: 'Deviations from methods',
      description: 'Deviations shall be authorized, documented and evaluated.',
      mandatory: true,
      checks: [
        {
          id: '6.3.deviation_control',
          description:
            'Control de desviaciones: autorización, justificación y evaluación de impacto',
          evidence_required: ['deviation_records', 'impact_assessments'],
        },
      ],
    },
    {
      id: '6.4',
      title: 'Calculations and data handling',
      description: 'Calculations and data handling shall be checked and verified.',
      mandatory: true,
      checks: [
        {
          id: '6.4.data_integrity',
          description: 'Verificación de cálculos y control de integridad de datos (LIMS/hojas)',
          evidence_required: ['calculation_checks', 'data_integrity_procedure'],
        },
      ],
    },
    {
      id: '6.5',
      title: 'Measurement uncertainty',
      description: 'Uncertainty shall be evaluated and reported where relevant.',
      mandatory: true,
      checks: [
        {
          id: '6.5.uncertainty_budget',
          description: 'Presupuestos de incertidumbre por técnica (GUM u otro método)',
          evidence_required: ['uncertainty_budgets', 'uncertainty_reports'],
        },
      ],
    },
    {
      id: '7.1',
      title: 'Reporting of results',
      description: 'Reports shall be clear, objective, unambiguous and traceable.',
      mandatory: true,
      checks: [
        {
          id: '7.1.report_template',
          description: 'Plantilla de informe de ensayo/calibración conforme a la norma',
          evidence_required: ['report_template', 'report_examples'],
        },
      ],
    },
    {
      id: '7.2',
      title: 'Review before release',
      description: 'Reports shall be reviewed and authorized before release.',
      mandatory: true,
      checks: [
        {
          id: '7.2.review_process',
          description: 'Proceso de revisión y aprobación de informes antes de su emisión',
          evidence_required: ['review_records', 'authorization_log'],
        },
      ],
    },
    {
      id: '7.3',
      title: 'Complaints',
      description: 'A documented process shall handle complaints and appeals.',
      mandatory: true,
      checks: [
        {
          id: '7.3.complaints_process',
          description: 'Procedimiento de gestión de reclamos con trazabilidad y respuesta',
          evidence_required: ['complaints_procedure', 'complaint_register'],
        },
      ],
    },
    {
      id: '7.4',
      title: 'Control of nonconforming work',
      description: 'Nonconforming work shall be identified, controlled and corrected.',
      mandatory: true,
      checks: [
        {
          id: '7.4.nc_control',
          description: 'Control de trabajo no conforme: detección, contención y acción correctiva',
          evidence_required: ['nc_procedure', 'corrective_action_records'],
        },
      ],
    },
    {
      id: '7.5',
      title: 'Data and information management',
      description: 'Data integrity shall be protected throughout its lifecycle.',
      mandatory: true,
      checks: [
        {
          id: '7.5.data_management',
          description: 'Control de datos e información: acceso, respaldo, retención y trazabilidad',
          evidence_required: ['data_management_procedure', 'backup_policy', 'audit_trail'],
        },
      ],
    },
    {
      id: '7.6',
      title: 'Management of risk and opportunity',
      description: 'Risks and opportunities shall be identified and addressed.',
      mandatory: true,
      checks: [
        {
          id: '7.6.risk_register',
          description: 'Registro de riesgos y oportunidades con acciones asignadas',
          evidence_required: ['risk_register', 'risk_reviews'],
        },
      ],
    },
  ],
};
