/**
 * TASK 8.3: Cargador de Configuración YAML
 *
 * Lee, parsea, valida y aplica valores por defecto a la configuración
 * de valoración desde un archivo YAML. Proporciona funciones para:
 * - Carga de archivo YAML
 * - Validación Zod
 * - Aplicación de valores por defecto
 * - Manejo de errores descriptivo
 *
 * Exporta:
 * - cargarConfiguración(rutaConfig): ConfigDEValoración
 * - aplicarValoresDefecto(config): ConfigDEValoración
 * - leerArchivoYAML(ruta): unknown
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { z } from 'zod';
import {
  ConfigDEValoración,
  validarConfigDEValoración,
  validarConfigDEValoraciónSegura,
  obtenerConfigPredeterminada,
} from './schema';

/**
 * Clase personalizada para errores de configuración
 * Proporciona mensajes descriptivos y contexto de depuración
 */
export class ErrorDeCargaDEConfiguración extends Error {
  constructor(
    mensaje: string,
    public rutaArchivoConfig: string,
    public detalles?: string
  ) {
    super(
      `Error al cargar configuración desde "${rutaArchivoConfig}": ${mensaje}` +
      (detalles ? `\n\nDetalles:\n${detalles}` : '')
    );
    this.name = 'ErrorDeCargaDEConfiguración';
  }
}

/**
 * Lee un archivo YAML desde la ruta especificada
 * Retorna el contenido parseado como objeto unknown
 *
 * @param ruta Ruta absoluta o relativa al archivo YAML
 * @returns Contenido parseado del YAML
 * @throws ErrorDeCargaDEConfiguración si el archivo no existe o no es YAML válido
 */
export function leerArchivoYAML(ruta: string): unknown {
  // Normalizar ruta
  const rutaAbsoluta = path.resolve(ruta);

  // Verificar que el archivo existe
  if (!fs.existsSync(rutaAbsoluta)) {
    throw new ErrorDeCargaDEConfiguración(
      `Archivo no encontrado`,
      rutaAbsoluta,
      `Se buscó en: ${rutaAbsoluta}`
    );
  }

  try {
    // Leer contenido del archivo
    const contenido = fs.readFileSync(rutaAbsoluta, 'utf-8');

    // Parsear YAML
    const datosParseados = yaml.load(contenido);

    return datosParseados;
  } catch (error) {
    if (error instanceof yaml.YAMLException) {
      throw new ErrorDeCargaDEConfiguración(
        `YAML no válido`,
        rutaAbsoluta,
        `${error.message}\nLínea: ${error.mark?.line ?? 'desconocida'}`
      );
    }

    if (error instanceof ErrorDeCargaDEConfiguración) {
      throw error;
    }

    throw new ErrorDeCargaDEConfiguración(
      `Error al leer archivo: ${(error as Error).message}`,
      rutaAbsoluta
    );
  }
}

/**
 * Aplica valores por defecto a la configuración
 * Completa campos opcionarios con sus defaults de schema.ts
 *
 * @param config Configuración parcial (puede tener campos faltantes)
 * @returns ConfigDEValoración completa con todos los valores
 *
 * Nota: Esta función primero aplica parse() de Zod, que
 * automáticamente rellena los campos con .default()
 */
export function aplicarValoresDefecto(
  config: Partial<ConfigDEValoración>
): ConfigDEValoración {
  try {
    // Zod aplicará automáticamente los valores por defecto
    // durante la validación gracias a .default() en el schema
    const configCompleta = validarConfigDEValoración(config);
    return configCompleta;
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ErrorDeCargaDEConfiguración(
        `Configuración inválida después de aplicar valores por defecto`,
        'memory',
        formatearErroresDeZod(error)
      );
    }
    throw error;
  }
}

/**
 * Formatea errores de validación Zod de manera legible
 * @param error Error de validación de Zod
 * @returns String formateado con los errores
 */
function formatearErroresDeZod(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const ruta = issue.path.join('.');
      return `- Campo "${ruta || 'raíz'}": ${issue.message}`;
    })
    .join('\n');
}

/**
 * Carga y valida configuración desde un archivo YAML
 * Aplica valores por defecto para campos faltantes
 * Lanza error descriptivo si hay problemas
 *
 * @param rutaConfig Ruta absoluta o relativa al archivo YAML de configuración
 * @returns ConfigDEValoración validada y completa
 * @throws ErrorDeCargaDEConfiguración si hay errores de carga, parseo o validación
 *
 * Ejemplo:
 * ```typescript
 * const config = cargarConfiguración('./config/valuation_config.yaml');
 * console.log(config.tasasDEDesarrollador.latAm.medio); // 60
 * ```
 */
export function cargarConfiguración(rutaConfig: string): ConfigDEValoración {
  // Paso 1: Leer y parsear YAML
  let datosYAML: unknown;
  try {
    datosYAML = leerArchivoYAML(rutaConfig);
  } catch (error) {
    // Re-lanzar error de lectura tal cual
    throw error;
  }

  // Paso 2: Validar contra schema Zod
  // Esto también aplicará valores por defecto automáticamente
  const resultadoValidación = validarConfigDEValoraciónSegura(datosYAML);

  if (!resultadoValidación.éxito) {
    throw new ErrorDeCargaDEConfiguración(
      `Validación fallida`,
      rutaConfig,
      formatearErroresDeZod(resultadoValidación.errores!)
    );
  }

  // Paso 3: Retornar configuración validada
  return resultadoValidación.datos!;
}

/**
 * Carga configuración con fallback a valores por defecto
 * Si la ruta especificada no existe o hay errores, usa configuración predeterminada
 *
 * @param rutaConfig Ruta al archivo YAML (opcional)
 * @param registrarAdvertencia Función para registrar advertencia (útil para logging)
 * @returns ConfigDEValoración (desde archivo o predeterminada)
 */
export function cargarConfiguracióConFallback(
  rutaConfig?: string,
  registrarAdvertencia?: (msg: string) => void
): ConfigDEValoración {
  if (!rutaConfig) {
    registrarAdvertencia?.(
      'No se especificó archivo de configuración. Usando valores por defecto.'
    );
    return obtenerConfigPredeterminada();
  }

  try {
    return cargarConfiguración(rutaConfig);
  } catch (error) {
    registrarAdvertencia?.(
      `Error al cargar configuración desde "${rutaConfig}". Usando valores por defecto.\nDetalle: ${(error as Error).message}`
    );
    return obtenerConfigPredeterminada();
  }
}

/**
 * Exporta funciones de bajo nivel para testing
 */
export const _private = {
  formatearErroresDeZod,
};
