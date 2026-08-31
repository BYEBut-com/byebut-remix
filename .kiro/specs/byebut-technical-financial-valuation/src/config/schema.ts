/**
 * TASK 8.2: Esquema de Validación Zod para Configuración de Valoración
 *
 * Define el esquema centralizado de validación para todos los parámetros
 * de configuración del sistema de valoración. Incluye validaciones de tipo,
 * restricciones de rango y mensajes de error personalizados.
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
  latAm: z.object({
    bajo: z.number().positive('Tarifa baja debe ser positiva').default(45),
    medio: z.number().positive('Tarifa media debe ser positiva').default(60),
    alto: z.number().positive('Tarifa alta debe ser positiva').default(75),
  }).describe('Tasas en LatAm (USD/hora)'),

  us: z.object({
    bajo: z.number().positive('Tarifa baja debe ser positiva').default(120),
    medio: z.number().positive('Tarifa media debe ser positiva').default(150),
    alto: z.number().positive('Tarifa alta debe ser positiva').default(200),
  }).describe('Tasas en US (USD/hora)'),

  eu: z.object({
    bajo: z.number().positive('Tarifa baja debe ser positiva').default(110),
    medio: z.number().positive('Tarifa media debe ser positiva').default(145),
    alto: z.number().positive('Tarifa alta debe ser positiva').default(190),
  }).describe('Tasas en EU (EUR/hora)'),
});

/**
 * Schema para factores de aceleración por tipo de módulo
 * Multiplicadores que representan la aceleración por IA
 */
const FactoresDEaceleraciónDEIASchema = z.object({
  ui: z.object({
    bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
    medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(4.5),
    alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(6),
  }).describe('Aceleración UI (Next.js, React)'),

  backend: z.object({
    bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
    medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
    alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(4),
  }).describe('Aceleración Backend (Express, APIs)'),

  sistemas: z.object({
    bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(1.2),
    medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(1.6),
    alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
  }).describe('Aceleración Sistemas (Rust, arquitectura)'),

  baseDatos: z.object({
    bajo: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2),
    medio: z.number().min(1.0, 'Factor debe ser >= 1.0').default(2.5),
    alto: z.number().min(1.0, 'Factor debe ser >= 1.0').default(3),
  }).describe('Aceleración Base de Datos (Supabase, SQL)'),
});

/**
 * Schema para parámetros COCOMO II
 * Constantes de la fórmula de estimación
 */
const ParámetrosDECOCOMOSchema = z.object({
  a: z.number().positive('Parámetro A debe ser positivo').default(2.94),
  b: z.number().min(0.9, 'Parámetro B debe ser >= 0.9').max(1.3, 'Parámetro B debe ser <= 1.3').default(1.08),
}).describe('Parámetros COCOMO II (fórmula PM = A × (SLOC/1000)^B × EAF)');

/**
 * Schema para tasas de WACC por región
 * Weighted Average Cost of Capital
 */
const RangoDeWACCSchema = z.object({
  latAm: z.object({
    bajo: z.number().min(0.25, 'WACC bajo debe ser >= 0.25 (25%)').max(0.55, 'WACC bajo debe ser <= 0.55 (55%)').default(0.35),
    medio: z.number().min(0.25, 'WACC medio debe ser >= 0.25 (25%)').max(0.55, 'WACC medio debe ser <= 0.55 (55%)').default(0.45),
    alto: z.number().min(0.25, 'WACC alto debe ser >= 0.25 (25%)').max(0.55, 'WACC alto debe ser <= 0.55 (55%)').default(0.55),
  }).describe('WACC LatAm (25-55%, premium por riesgo regional)'),

  us: z.object({
    bajo: z.number().min(0.10, 'WACC bajo debe ser >= 0.10 (10%)').max(0.25, 'WACC bajo debe ser <= 0.25 (25%)').default(0.15),
    medio: z.number().min(0.10, 'WACC medio debe ser >= 0.10 (10%)').max(0.25, 'WACC medio debe ser <= 0.25 (25%)').default(0.20),
    alto: z.number().min(0.10, 'WACC alto debe ser >= 0.10 (10%)').max(0.25, 'WACC alto debe ser <= 0.25 (25%)').default(0.25),
  }).describe('WACC US (10-25%, riesgo soberano bajo)'),

  eu: z.object({
    bajo: z.number().min(0.08, 'WACC bajo debe ser >= 0.08 (8%)').max(0.22, 'WACC bajo debe ser <= 0.22 (22%)').default(0.12),
    medio: z.number().min(0.08, 'WACC medio debe ser >= 0.08 (8%)').max(0.22, 'WACC medio debe ser <= 0.22 (22%)').default(0.17),
    alto: z.number().min(0.08, 'WACC alto debe ser >= 0.08 (8%)').max(0.22, 'WACC alto debe ser <= 0.22 (22%)').default(0.22),
  }).describe('WACC EU (8-22%, riesgo soberano bajo)'),
});

/**
 * Schema para tasas de obsolescencia
 * Depreciation por antigüedad y cambio tecnológico
 */
const TasasDEObsolescenciaSchema = z.object({
  bajo: z.number().min(0.10, 'Obsolescencia baja debe ser >= 0.10 (10%)').max(0.15, 'Obsolescencia baja debe ser <= 0.15 (15%)').default(0.10),
  medio: z.number().min(0.15, 'Obsolescencia media debe ser >= 0.15 (15%)').max(0.25, 'Obsolescencia media debe ser <= 0.25 (25%)').default(0.20),
  alto: z.number().min(0.25, 'Obsolescencia alta debe ser >= 0.25 (25%)').max(0.30, 'Obsolescencia alta debe ser <= 0.30 (30%)').default(0.30),
}).describe('Tasas de obsolescencia por tecnología (10-30%)');

/**
 * Schema para datos del mercado
 * Benchmarks y múltiplos SaaS
 */
const DatosDelMercadoSchema = z.object({
  líneasLatAmSeed: z.object({
    bajo: z.number().positive('Línea baja debe ser positiva').default(1000000),
    medio: z.number().positive('Línea media debe ser positiva').default(2500000),
    alto: z.number().positive('Línea alta debe ser positiva').default(5000000),
  }).describe('Líneas base de valoración para SaaS seed en LatAm (USD)'),

  múltiplosDeSaaS: z.object({
    bajo: z.number().min(0.5, 'Múltiplo bajo debe ser >= 0.5').default(1),
    medio: z.number().min(0.5, 'Múltiplo medio debe ser >= 0.5').default(5),
    alto: z.number().min(0.5, 'Múltiplo alto debe ser >= 0.5').default(15),
  }).describe('Múltiplos de valoración SaaS (ARR × múltiplo)'),

  descuentoLatAm: z.object({
    bajo: z.number().min(0.0, 'Descuento bajo debe ser >= 0.0').max(0.30, 'Descuento bajo debe ser <= 0.30').default(0.20),
    medio: z.number().min(0.0, 'Descuento medio debe ser >= 0.0').max(0.40, 'Descuento medio debe ser <= 0.40').default(0.30),
    alto: z.number().min(0.0, 'Descuento alto debe ser >= 0.0').max(0.50, 'Descuento alto debe ser <= 0.50').default(0.40),
  }).describe('Descuentos aplicados a valoraciones por ubicación en LatAm (20-40%)'),
}).describe('Parámetros de mercado e industry benchmarks');

/**
 * Schema para atribución manual (Tarea 4.4)
 * Permite sobrescribir estimaciones automáticas de atribución
 */
const SobrescrituraDeAtribuciónSchema = z.object({
  archivo: z.string().min(1, 'Archivo debe tener ruta válida'),
  códigoDeFundador: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
  códigoAsistidoPorIA: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
  códigoDeScaffolding: z.number().min(0).max(100).int('Porcentaje debe ser entero'),
}).refine(
  (data) => data.códigoDeFundador + data.códigoAsistidoPorIA + data.códigoDeScaffolding === 100,
  { message: 'Los porcentajes deben sumar exactamente 100' }
).describe('Sobrescritura manual de atribución para archivo específico');

const ConfiguraciónDeAtribuciónSchema = z.object({
  manual: z.array(SobrescrituraDeAtribuciónSchema).optional().default([]),
}).optional().describe('Configuración de atribuciones manuales');

/**
 * Schema principal de ConfigDEValoración
 * Agregado completo de todos los parámetros
 * 
 * Los campos principales son opcionales con defaults, para permitir
 * carga de configuración parcial con aplicación automática de valores por defecto.
 */
export const ConfigDEValoraciónSchema = z.object({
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
  
  rangoDeWACC: RangoDeWACCSchema.optional()
    .default({
      latAm: { bajo: 0.35, medio: 0.45, alto: 0.55 },
      us: { bajo: 0.15, medio: 0.20, alto: 0.25 },
      eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
    })
    .describe('WACC por región y escenario'),
  
  tasasDEObsolescencia: TasasDEObsolescenciaSchema.optional()
    .default({
      bajo: 0.10,
      medio: 0.20,
      alto: 0.30,
    })
    .describe('Tasas de depreciation por antigüedad'),
  
  horasDEPersonMes: z.number().positive('Horas por persona-mes debe ser positivo')
    .optional()
    .default(152)
    .describe('Horas efectivas de trabajo por persona-mes'),
  
  datosDelMercado: DatosDelMercadoSchema.optional()
    .default({
      líneasLatAmSeed: { bajo: 1000000, medio: 2500000, alto: 5000000 },
      múltiplosDeSaaS: { bajo: 1, medio: 5, alto: 15 },
      descuentoLatAm: { bajo: 0.20, medio: 0.30, alto: 0.40 },
    })
    .describe('Benchmarks de mercado e industry'),
  
  attributions: ConfiguraciónDeAtribuciónSchema.optional().describe('Configuración de atribuciones manuales (Tarea 4.4)'),
}).strict().describe('Configuración completa del sistema de valoración');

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
export function validarConfigDEValoraciónSegura(
  data: unknown
): {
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
    rangoDeWACC: {
      latAm: { bajo: 0.35, medio: 0.45, alto: 0.55 },
      us: { bajo: 0.15, medio: 0.20, alto: 0.25 },
      eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
    },
    tasasDEObsolescencia: {
      bajo: 0.10,
      medio: 0.20,
      alto: 0.30,
    },
    horasDEPersonMes: 152,
    datosDelMercado: {
      líneasLatAmSeed: { bajo: 1000000, medio: 2500000, alto: 5000000 },
      múltiplosDeSaaS: { bajo: 1, medio: 5, alto: 15 },
      descuentoLatAm: { bajo: 0.20, medio: 0.30, alto: 0.40 },
    },
  };
}

/**
 * Esquemas individuales exportados para uso modular
 */
export {
  TasasDeDesarrolladorSchema,
  FactoresDEaceleraciónDEIASchema,
  ParámetrosDECOCOMOSchema,
  RangoDeWACCSchema,
  TasasDEObsolescenciaSchema,
  DatosDelMercadoSchema,
};
