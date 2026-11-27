/**
 * TASK 8.2: Esquema de Validación Zod para Configuración de Valoración
 *
 * Define el esquema centralizado de validación para todos los parámetros
 * de configuración del sistema de valoración. Incluye validaciones de tipo,
 * restricciones de rango y mensajes de error personalizados.
 *
 * UPDATED: 2026-09-02 - Eliminados todos los hardcodes, ahora TODO es configurable
 *
 * Exporta:
 * - Esquemas Zod individuales para cada sección
 * - ConfigDEValoración tipo inferido de TypeScript
 * - Funciones de validación (.parse() y .safeParse())
 */

import { z } from 'zod';

/**
 * Schema para tasas de desarrollador por región
 * Define USD/hora o EUR/hora según la región
 */
const TasasDeDesarrolladorSchema = z.object({
  latAm: z
    .object({
      bajo: z.number().positive('Tarifa baja debe ser positiva').default(45),
      medio: z.number().positive('Tarifa media debe ser positiva').default(60),
      alto: z.number().positive('Tarifa alta debe ser positiva').default(75),
    })
    .describe('Tasas en LatAm (USD/hora)'),

  us: z
    .object({
      bajo: z.number().positive('Tarifa baja debe ser positiva').default(120),
      medio: z.number().positive('Tarifa media debe ser positiva').default(150),
      alto: z.number().positive('Tarifa alta debe ser positiva').default(200),
    })
    .describe('Tasas en US (USD/hora)'),

  eu: z
    .object({
      bajo: z.number().positive('Tarifa baja debe ser positiva').default(110),
      medio: z.number().positive('Tarifa media debe ser positiva').default(145),
      alto: z.number().positive('Tarifa alta debe ser positiva').default(190),
    })
    .describe('Tasas en EU (EUR/hora)'),
});

/**
 * Schema para factores de aceleración por tipo de módulo
 * Multiplicadores que representan la aceleración por IA
 */
const FactoresDEaceleraciónDEIASchema = z.object({
  ui: z
    .object({
      bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
      medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(4.5),
      alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(6),
    })
    .describe('Aceleración UI (Next.js, React)'),

  backend: z
    .object({
      bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
      medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
      alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(4),
    })
    .describe('Aceleración Backend (Express, APIs)'),

  sistemas: z
    .object({
      bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(1.2),
      medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(1.6),
      alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
    })
    .describe('Aceleración Sistemas (Rust, arquitectura)'),

  baseDatos: z
    .object({
      bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
      medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2.5),
      alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
    })
    .describe('Aceleración Base de Datos (Supabase, SQL)'),
});

/**
 * Schema para parámetros COCOMO II
 * Constantes de la fórmula de estimación
 */
const ParámetrosDECOCOMOSchema = z
  .object({
    a: z.number().positive('Parámetro A debe ser positivo').default(2.94),
    b: z
      .number()
      .min(0.9, 'Parámetro B debe ser >= 0.9')
      .max(1.3, 'Parámetro B debe ser <= 1.3')
      .default(1.08),
  })
  .describe('Parámetros COCOMO II (fórmula PM = A × (SLOC/1000)^B × EAF)');

/**
 * Schema para Scale Factors de COCOMO II
 * Factores que modifican el exponente B de la fórmula
 * Rango: 0 (muy bajo) a 5 (extra alto)
 */
const COCOMOScaleFactorsSchema = z
  .object({
    PREC: z
      .number()
      .min(0)
      .max(5)
      .default(4.0)
      .describe('Precedentedness (familiaridad con el proyecto)'),
    FLEX: z
      .number()
      .min(0)
      .max(5)
      .default(3.0)
      .describe('Development flexibility (flexibilidad de requisitos)'),
    RESL: z
      .number()
      .min(0)
      .max(5)
      .default(3.5)
      .describe('Architecture/risk resolution (resolución de riesgos)'),
    TEAM: z.number().min(0).max(5).default(2.0).describe('Team cohesion (cohesión del equipo)'),
    PMAT: z
      .number()
      .min(0)
      .max(5)
      .default(4.5)
      .describe('Process maturity (madurez de procesos CMM/CMMI)'),
  })
  .describe('Scale Factors de COCOMO II (modifican exponente B)');

/**
 * Schema para Cost Drivers de COCOMO II
 * Multiplicadores de esfuerzo por producto, plataforma, personal, y proyecto
 * Rango típico: 0.73 a 1.74
 */
const COCOMODriversSchema = z
  .object({
    // Product factors
    RELY: z.number().min(0.73).max(1.74).default(1.1).describe('Required software reliability'),
    DATA: z.number().min(0.73).max(1.74).default(1.0).describe('Database size'),
    CPLX: z.number().min(0.73).max(1.74).default(1.15).describe('Product complexity'),
    RUSE: z.number().min(0.73).max(1.74).default(1.0).describe('Required reusability'),
    DOCU: z.number().min(0.73).max(1.74).default(1.0).describe('Documentation match'),

    // Platform factors
    TIME: z.number().min(0.73).max(1.74).default(1.0).describe('Execution time constraint'),
    STOR: z.number().min(0.73).max(1.74).default(1.0).describe('Main storage constraint'),
    PVOL: z.number().min(0.73).max(1.74).default(1.0).describe('Platform volatility'),

    // Personnel factors (inverse scale: lower = better capability)
    ACAP: z.number().min(0.71).max(1.42).default(0.85).describe('Analyst capability'),
    PCAP: z.number().min(0.71).max(1.42).default(0.88).describe('Programmer capability'),
    PCON: z.number().min(0.71).max(1.42).default(1.0).describe('Personnel continuity'),
    APEX: z.number().min(0.71).max(1.42).default(0.9).describe('Applications experience'),
    PLEX: z.number().min(0.71).max(1.42).default(0.95).describe('Platform experience'),
    LTEX: z.number().min(0.71).max(1.42).default(0.92).describe('Language and tool experience'),

    // Project factors
    TOOL: z.number().min(0.71).max(1.42).default(0.9).describe('Use of software tools'),
    SITE: z.number().min(0.71).max(1.42).default(0.93).describe('Multisite development'),
    SCED: z.number().min(0.71).max(1.74).default(1.0).describe('Required development schedule'),
  })
  .describe('Cost Drivers de COCOMO II (multiplicadores de esfuerzo)');

/**
 * Schema para tasas de WACC por región
 * Weighted Average Cost of Capital
 */
const RangoDeWACCSchema = z.object({
  latAm: z
    .object({
      bajo: z
        .number()
        .min(0.25, 'WACC bajo debe ser >= 0.25 (25%)')
        .max(0.55, 'WACC bajo debe ser <= 0.55 (55%)')
        .default(0.35),
      medio: z
        .number()
        .min(0.25, 'WACC medio debe ser >= 0.25 (25%)')
        .max(0.55, 'WACC medio debe ser <= 0.55 (55%)')
        .default(0.45),
      alto: z
        .number()
        .min(0.25, 'WACC alto debe ser >= 0.25 (25%)')
        .max(0.55, 'WACC alto debe ser <= 0.55 (55%)')
        .default(0.55),
    })
    .describe('WACC LatAm (25-55%, premium por riesgo regional)'),

  us: z
    .object({
      bajo: z
        .number()
        .min(0.1, 'WACC bajo debe ser >= 0.10 (10%)')
        .max(0.25, 'WACC bajo debe ser <= 0.25 (25%)')
        .default(0.15),
      medio: z
        .number()
        .min(0.1, 'WACC medio debe ser >= 0.10 (10%)')
        .max(0.25, 'WACC medio debe ser <= 0.25 (25%)')
        .default(0.2),
      alto: z
        .number()
        .min(0.1, 'WACC alto debe ser >= 0.10 (10%)')
        .max(0.25, 'WACC alto debe ser <= 0.25 (25%)')
        .default(0.25),
    })
    .describe('WACC US (10-25%, riesgo soberano bajo)'),

  eu: z
    .object({
      bajo: z
        .number()
        .min(0.08, 'WACC bajo debe ser >= 0.08 (8%)')
        .max(0.22, 'WACC bajo debe ser <= 0.22 (22%)')
        .default(0.12),
      medio: z
        .number()
        .min(0.08, 'WACC medio debe ser >= 0.08 (8%)')
        .max(0.22, 'WACC medio debe ser <= 0.22 (22%)')
        .default(0.17),
      alto: z
        .number()
        .min(0.08, 'WACC alto debe ser >= 0.08 (8%)')
        .max(0.22, 'WACC alto debe ser <= 0.22 (22%)')
        .default(0.22),
    })
    .describe('WACC EU (8-22%, riesgo soberano bajo)'),
});

/**
 * Schema para tasas de obsolescencia
 * Depreciation por antigüedad y cambio tecnológico
 */
const TasasDEObsolescenciaSchema = z
  .object({
    bajo: z
      .number()
      .min(0.1, 'Obsolescencia baja debe ser >= 0.10 (10%)')
      .max(0.15, 'Obsolescencia baja debe ser <= 0.15 (15%)')
      .default(0.1),
    medio: z
      .number()
      .min(0.15, 'Obsolescencia media debe ser >= 0.15 (15%)')
      .max(0.25, 'Obsolescencia media debe ser <= 0.25 (25%)')
      .default(0.2),
    alto: z
      .number()
      .min(0.25, 'Obsolescencia alta debe ser >= 0.25 (25%)')
      .max(0.3, 'Obsolescencia alta debe ser <= 0.30 (30%)')
      .default(0.3),
  })
  .describe('Tasas de obsolescencia por tecnología (10-30%)');

/**
 * Schema para tasas de deuda técnica
 * Horas requeridas para resolver deuda técnica por KLOC
 */
const TechnicalDebtRatesSchema = z
  .object({
    horasPorKLOC: z
      .object({
        bajo: z.number().positive('Tasa baja debe ser positiva').default(1.6),
        medio: z.number().positive('Tasa media debe ser positiva').default(1.85),
        alto: z.number().positive('Tasa alta debe ser positiva').default(2.1),
      })
      .describe('Horas de remediación por 1000 líneas de código'),

    severityWeights: z
      .object({
        critica: z.number().positive('Peso crítico debe ser positivo').default(1.5),
        alta: z.number().positive('Peso alto debe ser positivo').default(1.0),
        media: z.number().positive('Peso medio debe ser positivo').default(0.5),
        baja: z.number().positive('Peso bajo debe ser positivo').default(0.2),
      })
      .describe('Multiplicadores por severidad de issue'),
  })
  .describe('Parámetros de cuantificación de deuda técnica');

/**
 * Schema para supuestos de DCF (Discounted Cash Flow)
 */
const DCFAssumptionsSchema = z
  .object({
    opexInicial: z
      .number()
      .nonnegative('OpEx inicial debe ser >= 0')
      .default(300000)
      .describe('Gastos operativos iniciales mensuales (USD)'),
    capexRatio: z
      .number()
      .min(0)
      .max(1)
      .default(0.05)
      .describe('CapEx como % de revenue (0.05 = 5%)'),
    crecimientoDEOpex: z
      .array(z.number())
      .length(5)
      .default([0.15, 0.12, 0.1, 0.08, 0.07])
      .describe('Crecimiento de OpEx por año (5 años)'),
    crecimientoDERevenue: z
      .array(z.number())
      .length(5)
      .default([2.0, 1.8, 1.5, 1.3, 1.2])
      .describe('Multiplicador de revenue por año (5 años)'),
    arrInicial: z
      .number()
      .nonnegative('ARR inicial debe ser >= 0')
      .default(0)
      .describe('ARR inicial (USD)'),
    arrObjetivo12Meses: z
      .number()
      .nonnegative('ARR objetivo debe ser >= 0')
      .default(120000)
      .describe('ARR objetivo a 12 meses (USD)'),
    margenEbitda: z.number().min(0).max(1).default(0.15).describe('Margen EBITDA (0.15 = 15%)'),
    tasaDeCrecimientoTerminal: z
      .number()
      .min(0)
      .max(0.1)
      .default(0.03)
      .describe('Tasa de crecimiento terminal para modelo Gordon (3%)'),
    años: z.number().min(1).max(10).default(5).describe('Número de años para proyección DCF'),
    múltiploSalida: z
      .number()
      .min(0)
      .max(20)
      .default(0)
      .describe('Múltiplo de salida (0 = usar Gordon Growth Model)'),
  })
  .describe('Supuestos para valoración DCF');

/**
 * Schema para parámetros de rendering/visualización
 */
const RenderingSchema = z
  .object({
    colors: z
      .object({
        primary: z.string().default('\x1b[36m'),
        secondary: z.string().default('\x1b[33m'),
        success: z.string().default('\x1b[32m'),
        warning: z.string().default('\x1b[33m'),
        danger: z.string().default('\x1b[31m'),
        reset: z.string().default('\x1b[0m'),
      })
      .optional()
      .default({
        primary: '\x1b[36m',
        secondary: '\x1b[33m',
        success: '\x1b[32m',
        warning: '\x1b[33m',
        danger: '\x1b[31m',
        reset: '\x1b[0m',
      }),
    chartWidth: z.number().positive().default(80).describe('Ancho de gráficos ASCII (caracteres)'),
    chartHeight: z.number().positive().default(20).describe('Altura de gráficos ASCII (líneas)'),
    locale: z.string().default('en-US').describe('Locale para formateo de números'),
    currency: z.string().default('USD').describe('Moneda para reportes'),
  })
  .optional()
  .describe('Parámetros de rendering y visualización');

/**
 * Schema para pesos de metodologías en valoración blended
 */
const MethodologyWeightsSchema = z
  .object({
    rcn: z.number().min(0).max(1).default(0.15),
    rcnld: z.number().min(0).max(1).default(0.2),
    dcf: z.number().min(0).max(1).default(0.3),
    comparables: z.number().min(0).max(1).default(0.2),
    berkus: z.number().min(0).max(1).default(0.1),
    scorecard: z.number().min(0).max(1).optional().default(0.05),
  })
  .refine(
    (data) => {
      const sum =
        data.rcn + data.rcnld + data.dcf + data.comparables + data.berkus + (data.scorecard || 0);
      return Math.abs(sum - 1.0) < 0.001; // Tolerancia de float
    },
    { message: 'Los pesos de metodologías deben sumar 1.0 (100%)' }
  )
  .optional()
  .describe('Pesos para valoración blended');

/**
 * Schema para análisis de sensibilidad
 */
const SensitivityAnalysisSchema = z
  .object({
    wacc: z
      .object({
        min: z.number().positive(),
        max: z.number().positive(),
        step: z.number().positive(),
      })
      .optional(),
    aiAcceleration: z
      .object({
        min: z.number().positive(),
        max: z.number().positive(),
        step: z.number().positive(),
      })
      .optional(),
    revenueGrowth: z
      .object({
        min: z.number().positive(),
        max: z.number().positive(),
        step: z.number().positive(),
      })
      .optional(),
  })
  .optional()
  .describe('Configuración de análisis de sensibilidad');

/**
 * Schema para metadata de reportes
 */
const ReportMetadataSchema = z
  .object({
    includeGitInfo: z.boolean().default(true),
    includeConfigHash: z.boolean().default(true),
    includeTimestamp: z.boolean().default(true),
    includeToolVersion: z.boolean().default(true),
    formats: z
      .array(z.enum(['markdown', 'excel', 'pdf', 'json', 'html']))
      .default(['markdown', 'excel']),
  })
  .optional()
  .describe('Configuración de metadata en reportes');

/**
 * Schema para features experimentales
 */
const ExperimentalSchema = z
  .object({
    enableDebtPrediction: z.boolean().default(false),
    cartaIntegration: z
      .object({
        enabled: z.boolean().default(false),
        apiKey: z.string().optional(),
      })
      .optional(),
    enableDeltaAnalysis: z.boolean().default(true),
  })
  .optional()
  .describe('Features experimentales u opcionales');

/**
 * Schema para datos del mercado
 * Benchmarks y múltiplos SaaS
 */
const DatosDelMercadoSchema = z
  .object({
    líneasLatAmSeed: z
      .object({
        bajo: z.number().positive('Línea baja debe ser positiva').default(1000000),
        medio: z.number().positive('Línea media debe ser positiva').default(2500000),
        alto: z.number().positive('Línea alta debe ser positiva').default(5000000),
      })
      .describe('Líneas base de valoración para SaaS seed en LatAm (USD)'),

    múltiplosDeSaaS: z
      .object({
        bajo: z.number().min(0.5, 'Múltiplo bajo debe ser >= 0.5').default(1),
        medio: z.number().min(0.5, 'Múltiplo medio debe ser >= 0.5').default(5),
        alto: z.number().min(0.5, 'Múltiplo alto debe ser >= 0.5').default(15),
      })
      .describe('Múltiplos de valoración SaaS (ARR × múltiplo)'),

    descuentoLatAm: z
      .object({
        bajo: z
          .number()
          .min(0.0, 'Descuento bajo debe ser >= 0.0')
          .max(0.3, 'Descuento bajo debe ser <= 0.30')
          .default(0.2),
        medio: z
          .number()
          .min(0.0, 'Descuento medio debe ser >= 0.0')
          .max(0.4, 'Descuento medio debe ser <= 0.40')
          .default(0.3),
        alto: z
          .number()
          .min(0.0, 'Descuento alto debe ser >= 0.0')
          .max(0.5, 'Descuento alto debe ser <= 0.50')
          .default(0.4),
      })
      .describe('Descuentos aplicados a valoraciones por ubicación en LatAm (20-40%)'),
  })
  .describe('Parámetros de mercado e industry benchmarks');

/**
 * Schema para atribución manual (Tarea 4.4)
 * Permite sobrescribir estimaciones automáticas de atribución
 */
const SobrescrituraDeAtribuciónSchema = z
  .object({
    archivo: z.string().min(1, 'Archivo debe tener ruta válida'),
    códigoDeFundador: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
    códigoAsistidoPorIA: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
    códigoDeScaffolding: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
  })
  .refine(
    (data) => data.códigoDeFundador + data.códigoAsistidoPorIA + data.códigoDeScaffolding === 100,
    { message: 'Los porcentajes deben sumar exactamente 100' }
  )
  .describe('Sobrescritura manual de atribución para archivo específico');

const ConfiguraciónDeAtribuciónSchema = z
  .object({
    manual: z.array(SobrescrituraDeAtribuciónSchema).optional().default([]),
  })
  .optional()
  .describe('Configuración de atribuciones manuales');

/**
 * Schema para supuestos de negocio (inputs cualitativos de metodologías VC)
 *
 * Reemplaza los valores hardcodeados del orchestrator: Berkus, Scorecard,
 * escenarios de adquirentes y ARR de comparables. Sin esta sección el motor
 * usa los defaults (perfil ByeBut seed-stage LatAm).
 */
const BerkusFactorSchema = z.enum([
  'Idea sólida / reducción de riesgo de concepto',
  'Prototipo funcional / reducción de riesgo tecnológico',
  'Equipo de management de calidad',
  'Relaciones estratégicas / canales de distribución',
  'Lanzamiento / ventas reales',
]);

const BerkusEntradaSchema = z.object({
  factor: BerkusFactorSchema,
  valor: z.number().min(0).max(500_000),
  justificación: z.string().default(''),
});

const ScorecardEntradaSchema = z.object({
  factor: z.string().min(1),
  puntaje: z.number().min(0).max(2),
  justificación: z.string().default(''),
  peso: z.number().min(0).max(1).optional(),
});

const AdquirenteSchema = z.object({
  perfil: z.string().min(1),
  tipoAdquirente: z.enum(['EdTech', 'ParentalControl', 'OEM', 'Telco', 'Other']),
  primaEstrategica: z.number().min(0).max(5),
  valorSinergia: z.number().min(0),
  justificación: z.string().default(''),
});

const BusinessAssumptionsSchema = z
  .object({
    berkus: z.array(BerkusEntradaSchema).default([
      {
        factor: 'Idea sólida / reducción de riesgo de concepto',
        valor: 400_000,
        justificación: 'Mercado validado, app funcional',
      },
      {
        factor: 'Prototipo funcional / reducción de riesgo tecnológico',
        valor: 450_000,
        justificación: 'Prototipo en producción real',
      },
      {
        factor: 'Equipo de management de calidad',
        valor: 300_000,
        justificación: 'Equipo técnico fundador',
      },
      {
        factor: 'Relaciones estratégicas / canales de distribución',
        valor: 200_000,
        justificación: 'Early partnerships',
      },
      {
        factor: 'Lanzamiento / ventas reales',
        valor: 150_000,
        justificación: 'Pre-ventas en curso',
      },
    ]),
    scorecard: z
      .object({
        lineasBase: z
          .object({
            latAm: z.number().positive().default(2_500_000),
            us: z.number().positive().default(4_000_000),
            eu: z.number().positive().default(3_000_000),
          })
          .default({ latAm: 2_500_000, us: 4_000_000, eu: 3_000_000 }),
        entradas: z.array(ScorecardEntradaSchema).default([
          { factor: 'Equipo y liderazgo', puntaje: 1.2, justificación: 'Fundador técnico' },
          {
            factor: 'Tamaño de mercado y timing',
            puntaje: 1.4,
            justificación: 'TAM $5B+',
          },
          {
            factor: 'Tecnología y diferenciación',
            puntaje: 1.3,
            justificación: 'Stack moderno',
          },
          {
            factor: 'Entorno competitivo',
            puntaje: 1.0,
            justificación: 'Mercado fragmentado',
          },
          { factor: 'Tracción y ventas', puntaje: 0.8, justificación: 'Etapa seed' },
          {
            factor: 'Necesidad de financiamiento',
            puntaje: 1.1,
            justificación: 'Ronda semilla',
          },
          {
            factor: 'Otros factores',
            puntaje: 1.0,
            justificación: 'Sin datos adicionales',
          },
        ]),
      })
      .default({
        lineasBase: { latAm: 2_500_000, us: 4_000_000, eu: 3_000_000 },
        entradas: [
          { factor: 'Equipo y liderazgo', puntaje: 1.2, justificación: 'Fundador técnico' },
          { factor: 'Tamaño de mercado y timing', puntaje: 1.4, justificación: 'TAM $5B+' },
          {
            factor: 'Tecnología y diferenciación',
            puntaje: 1.3,
            justificación: 'Stack moderno',
          },
          {
            factor: 'Entorno competitivo',
            puntaje: 1.0,
            justificación: 'Mercado fragmentado',
          },
          { factor: 'Tracción y ventas', puntaje: 0.8, justificación: 'Etapa seed' },
          {
            factor: 'Necesidad de financiamiento',
            puntaje: 1.1,
            justificación: 'Ronda semilla',
          },
          { factor: 'Otros factores', puntaje: 1.0, justificación: 'Sin datos adicionales' },
        ],
      }),
    adquirentes: z.array(AdquirenteSchema).default([
      {
        perfil: 'EdTech Global',
        tipoAdquirente: 'EdTech',
        primaEstrategica: 0.5,
        valorSinergia: 500_000,
        justificación: 'Expansión LatAm',
      },
      {
        perfil: 'Telco LatAm',
        tipoAdquirente: 'Telco',
        primaEstrategica: 0.3,
        valorSinergia: 200_000,
        justificación: 'Bundle familiar',
      },
      {
        perfil: 'OEM Device',
        tipoAdquirente: 'OEM',
        primaEstrategica: 0.25,
        valorSinergia: 150_000,
        justificación: 'Pre-install deal',
      },
    ]),
    comparables: z
      .object({
        /** ARR actual del proyecto en USD. Si se omite, usa datosDelMercado.líneasLatAmSeed.medio */
        arr: z.number().min(0).optional(),
        descuentoLatAm: z.number().min(0).max(1).default(0.3),
      })
      .default({ descuentoLatAm: 0.3 }),
  })
  .describe(
    'Supuestos de negocio para metodologías VC (Berkus, Scorecard, adquirentes, comparables)'
  );

/**
 * Schema principal de ConfigDEValoración
 * Agregado completo de todos los parámetros
 *
 * Los campos principales son opcionales con defaults, para permitir
 * carga de configuración parcial con aplicación automática de valores por defecto.
 */
export const ConfigDEValoraciónSchema = z
  .object({
    tasasDEDesarrollador: TasasDeDesarrolladorSchema.optional()
      .default({
        latAm: { bajo: 45, medio: 60, alto: 75 },
        us: { bajo: 120, medio: 150, alto: 200 },
        eu: { bajo: 110, medio: 145, alto: 190 },
      })
      .describe('Tasas horarias de desarrollo por región'),

    factoresDEaceleraciónDEIA: FactoresDEaceleraciónDEIASchema.optional()
      .default({
        ui: { bajo: 3, medio: 4.5, alto: 6 },
        backend: { bajo: 2, medio: 3, alto: 4 },
        sistemas: { bajo: 1.2, medio: 1.6, alto: 2 },
        baseDatos: { bajo: 2, medio: 2.5, alto: 3 },
      })
      .describe('Multiplicadores de aceleración por IA'),

    parámetrosDECOCOMO: ParámetrosDECOCOMOSchema.optional()
      .default({
        a: 2.94,
        b: 1.08,
      })
      .describe('Constantes COCOMO II'),

    cocomoScaleFactors: COCOMOScaleFactorsSchema.optional()
      .default({
        PREC: 4.0,
        FLEX: 3.0,
        RESL: 3.5,
        TEAM: 2.0,
        PMAT: 4.5,
      })
      .describe('Scale Factors de COCOMO II'),

    cocomoDrivers: COCOMODriversSchema.optional()
      .default({
        RELY: 1.1,
        DATA: 1.0,
        CPLX: 1.15,
        RUSE: 1.0,
        DOCU: 1.0,
        TIME: 1.0,
        STOR: 1.0,
        PVOL: 1.0,
        ACAP: 0.85,
        PCAP: 0.88,
        PCON: 1.0,
        APEX: 0.9,
        PLEX: 0.95,
        LTEX: 0.92,
        TOOL: 0.9,
        SITE: 0.93,
        SCED: 1.0,
      })
      .describe('Cost Drivers de COCOMO II'),

    rangoDeWACC: RangoDeWACCSchema.optional()
      .default({
        latAm: { bajo: 0.35, medio: 0.45, alto: 0.55 },
        us: { bajo: 0.15, medio: 0.2, alto: 0.25 },
        eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
      })
      .describe('WACC por región y escenario'),

    tasasDEObsolescencia: TasasDEObsolescenciaSchema.optional()
      .default({
        bajo: 0.1,
        medio: 0.2,
        alto: 0.3,
      })
      .describe('Tasas de depreciation por antigüedad'),

    technicalDebtRates: TechnicalDebtRatesSchema.optional()
      .default({
        horasPorKLOC: { bajo: 1.6, medio: 1.85, alto: 2.1 },
        severityWeights: { critica: 1.5, alta: 1.0, media: 0.5, baja: 0.2 },
      })
      .describe('Tasas de deuda técnica'),

    dcfAssumptions: DCFAssumptionsSchema.optional()
      .default({
        opexInicial: 300000,
        capexRatio: 0.05,
        crecimientoDEOpex: [0.15, 0.12, 0.1, 0.08, 0.07],
        crecimientoDERevenue: [2.0, 1.8, 1.5, 1.3, 1.2],
        arrInicial: 0,
        arrObjetivo12Meses: 120000,
      })
      .describe('Supuestos DCF'),

    horasDEPersonMes: z
      .number()
      .positive('Horas por persona-mes debe ser positivo')
      .optional()
      .default(152)
      .describe('Horas efectivas de trabajo por persona-mes'),

    datosDelMercado: DatosDelMercadoSchema.optional()
      .default({
        líneasLatAmSeed: { bajo: 1000000, medio: 2500000, alto: 5000000 },
        múltiplosDeSaaS: { bajo: 1, medio: 5, alto: 15 },
        descuentoLatAm: { bajo: 0.2, medio: 0.3, alto: 0.4 },
      })
      .describe('Benchmarks de mercado e industry'),

    rendering: RenderingSchema.optional().describe('Parámetros de visualización'),

    methodologyWeights: MethodologyWeightsSchema.optional().describe(
      'Pesos para valoración blended'
    ),

    sensitivityAnalysis: SensitivityAnalysisSchema.optional().describe(
      'Configuración de análisis de sensibilidad'
    ),

    reportMetadata: ReportMetadataSchema.optional().describe(
      'Configuración de metadata en reportes'
    ),

    experimental: ExperimentalSchema.optional().describe('Features experimentales'),

    attributions: ConfiguraciónDeAtribuciónSchema.optional().describe(
      'Configuración de atribuciones manuales (Tarea 4.4)'
    ),

    businessAssumptions: BusinessAssumptionsSchema.optional()
      .default({
        berkus: [
          {
            factor: 'Idea sólida / reducción de riesgo de concepto',
            valor: 400_000,
            justificación: 'Mercado validado, app funcional',
          },
          {
            factor: 'Prototipo funcional / reducción de riesgo tecnológico',
            valor: 450_000,
            justificación: 'Prototipo en producción real',
          },
          {
            factor: 'Equipo de management de calidad',
            valor: 300_000,
            justificación: 'Equipo técnico fundador',
          },
          {
            factor: 'Relaciones estratégicas / canales de distribución',
            valor: 200_000,
            justificación: 'Early partnerships',
          },
          {
            factor: 'Lanzamiento / ventas reales',
            valor: 150_000,
            justificación: 'Pre-ventas en curso',
          },
        ],
        scorecard: {
          lineasBase: { latAm: 2_500_000, us: 4_000_000, eu: 3_000_000 },
          entradas: [
            { factor: 'Equipo y liderazgo', puntaje: 1.2, justificación: 'Fundador técnico' },
            { factor: 'Tamaño de mercado y timing', puntaje: 1.4, justificación: 'TAM $5B+' },
            {
              factor: 'Tecnología y diferenciación',
              puntaje: 1.3,
              justificación: 'Stack moderno',
            },
            {
              factor: 'Entorno competitivo',
              puntaje: 1.0,
              justificación: 'Mercado fragmentado',
            },
            { factor: 'Tracción y ventas', puntaje: 0.8, justificación: 'Etapa seed' },
            {
              factor: 'Necesidad de financiamiento',
              puntaje: 1.1,
              justificación: 'Ronda semilla',
            },
            { factor: 'Otros factores', puntaje: 1.0, justificación: 'Sin datos adicionales' },
          ],
        },
        adquirentes: [
          {
            perfil: 'EdTech Global',
            tipoAdquirente: 'EdTech',
            primaEstrategica: 0.5,
            valorSinergia: 500_000,
            justificación: 'Expansión LatAm',
          },
          {
            perfil: 'Telco LatAm',
            tipoAdquirente: 'Telco',
            primaEstrategica: 0.3,
            valorSinergia: 200_000,
            justificación: 'Bundle familiar',
          },
          {
            perfil: 'OEM Device',
            tipoAdquirente: 'OEM',
            primaEstrategica: 0.25,
            valorSinergia: 150_000,
            justificación: 'Pre-install deal',
          },
        ],
        comparables: { descuentoLatAm: 0.3 },
      })
      .describe('Supuestos de negocio para metodologías VC'),
  })
  .strict()
  .describe('Configuración completa del sistema de valoración');

/**
 * Tipo TypeScript inferido del esquema Zod
 * Usa este tipo para variables de configuración
 */
export type ConfigDEValoración = z.infer<typeof ConfigDEValoraciónSchema>;

/**
 * Función para validar configuración (con excepciones)
 * Lanza error si la validación falla
 */
export function validarConfigDEValoración(data: unknown): ConfigDEValoración {
  return ConfigDEValoraciónSchema.parse(data);
}

/**
 * Función para validar configuración (segura)
 * Retorna objeto con éxito o errores, sin lanzar excepciones
 */
export function validarConfigDEValoraciónSegura(data: unknown): {
  éxito: boolean;
  datos?: ConfigDEValoración;
  errores?: z.ZodError;
} {
  const resultado = ConfigDEValoraciónSchema.safeParse(data);

  if (resultado.success) {
    return {
      éxito: true,
      datos: resultado.data,
    };
  } else {
    return {
      éxito: false,
      errores: resultado.error,
    };
  }
}

/**
 * Función para obtener configuración predeterminada completa
 * Valores por defecto para desarrollo/testing
 */
export function obtenerConfigPredeterminada(): ConfigDEValoración {
  return {
    tasasDEDesarrollador: {
      latAm: { bajo: 45, medio: 60, alto: 75 },
      us: { bajo: 120, medio: 150, alto: 200 },
      eu: { bajo: 110, medio: 145, alto: 190 },
    },
    factoresDEaceleraciónDEIA: {
      ui: { bajo: 3, medio: 4.5, alto: 6 },
      backend: { bajo: 2, medio: 3, alto: 4 },
      sistemas: { bajo: 1.2, medio: 1.6, alto: 2 },
      baseDatos: { bajo: 2, medio: 2.5, alto: 3 },
    },
    parámetrosDECOCOMO: {
      a: 2.94,
      b: 1.08,
    },
    cocomoScaleFactors: {
      PREC: 4.0,
      FLEX: 3.0,
      RESL: 3.5,
      TEAM: 2.0,
      PMAT: 4.5,
    },
    cocomoDrivers: {
      RELY: 1.1,
      DATA: 1.0,
      CPLX: 1.15,
      RUSE: 1.0,
      DOCU: 1.0,
      TIME: 1.0,
      STOR: 1.0,
      PVOL: 1.0,
      ACAP: 0.85,
      PCAP: 0.88,
      PCON: 1.0,
      APEX: 0.9,
      PLEX: 0.95,
      LTEX: 0.92,
      TOOL: 0.9,
      SITE: 0.93,
      SCED: 1.0,
    },
    rangoDeWACC: {
      latAm: { bajo: 0.35, medio: 0.45, alto: 0.55 },
      us: { bajo: 0.15, medio: 0.2, alto: 0.25 },
      eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
    },
    tasasDEObsolescencia: {
      bajo: 0.1,
      medio: 0.2,
      alto: 0.3,
    },
    technicalDebtRates: {
      horasPorKLOC: { bajo: 1.6, medio: 1.85, alto: 2.1 },
      severityWeights: { critica: 1.5, alta: 1.0, media: 0.5, baja: 0.2 },
    },
    dcfAssumptions: {
      opexInicial: 300000,
      capexRatio: 0.05,
      crecimientoDEOpex: [0.15, 0.12, 0.1, 0.08, 0.07],
      crecimientoDERevenue: [2.0, 1.8, 1.5, 1.3, 1.2],
      arrInicial: 0,
      arrObjetivo12Meses: 120000,
      margenEbitda: 0.15,
      tasaDeCrecimientoTerminal: 0.03,
      años: 5,
      múltiploSalida: 0,
    },
    horasDEPersonMes: 152,
    datosDelMercado: {
      líneasLatAmSeed: { bajo: 1000000, medio: 2500000, alto: 5000000 },
      múltiplosDeSaaS: { bajo: 1, medio: 5, alto: 15 },
      descuentoLatAm: { bajo: 0.2, medio: 0.3, alto: 0.4 },
    },
    businessAssumptions: BusinessAssumptionsSchema.parse({}),
  };
}

/**
 * Función para calcular hash SHA-256 de configuración
 * Útil para tracking de versiones y invalidación de reportes
 */
export function calcularHashDeConfig(config: ConfigDEValoración): string {
  const crypto = require('crypto');
  const configString = JSON.stringify(config, Object.keys(config).sort());
  return crypto.createHash('sha256').update(configString).digest('hex');
}

/**
 * Esquemas individuales exportados para uso modular
 */
export {
  TasasDeDesarrolladorSchema,
  FactoresDEaceleraciónDEIASchema,
  ParámetrosDECOCOMOSchema,
  COCOMOScaleFactorsSchema,
  COCOMODriversSchema,
  RangoDeWACCSchema,
  TasasDEObsolescenciaSchema,
  TechnicalDebtRatesSchema,
  DCFAssumptionsSchema,
  RenderingSchema,
  MethodologyWeightsSchema,
  SensitivityAnalysisSchema,
  ReportMetadataSchema,
  ExperimentalSchema,
  DatosDelMercadoSchema,
};
