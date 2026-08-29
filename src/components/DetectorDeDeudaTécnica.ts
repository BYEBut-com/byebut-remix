/**
 * Detector de Deuda Técnica
 * Ejecuta herramientas de análisis estático (ESLint, Pylint) y categoriza problemas
 * Componente 5.7 del Sistema de Valoración de ByeBut
 */

import * as fs from 'fs-extra';
import * as path from 'path';
import { execSync } from 'child_process';
import { InventarioDeArchivos } from '../types/scanner';
import { ProblemaDeDeudaTécnica } from '../types/costs';

/**
 * Configuración para el detector de deuda técnica
 */
export interface ConfigDEDetector {
  eslintrcPath?: string;
  pylintrcPath?: string;
  incluirPatrones?: string[];
  excluirPatrones?: string[];
}

/**
 * Función principal: detectar problemas de deuda técnica
 * Ejecuta ESLint para TS/JS y Pylint para Python
 */
export function detectarProblemasDEDeudaTécnica(
  inventario: InventarioDeArchivos,
  config: ConfigDEDetector = {}
): ProblemaDeDeudaTécnica[] {
  const problemas: ProblemaDeDeudaTécnica[] = [];

  // Agrupar archivos por lenguaje
  const archivosTS_JS = inventario.archivos.filter(
    (f) => f.lenguaje === 'typescript' || f.lenguaje === 'javascript'
  );
  const archivosPython = inventario.archivos.filter((f) => f.lenguaje === 'python');

  // Ejecutar ESLint si hay archivos TS/JS
  if (archivosTS_JS.length > 0) {
    try {
      const problemasESLint = ejecutarESLint(
        archivosTS_JS.map((f) => f.ruta),
        config.eslintrcPath
      );
      problemas.push(...problemasESLint);
    } catch (error) {
      console.warn('ESLint execution failed:', error);
    }
  }

  // Ejecutar Pylint si hay archivos Python
  if (archivosPython.length > 0) {
    try {
      const problemasPylint = ejecutarPylint(archivosPython.map((f) => f.ruta));
      problemas.push(...problemasPylint);
    } catch (error) {
      console.warn('Pylint execution failed:', error);
    }
  }

  // Agrupar problemas duplicados y generar IDs únicos
  const problemasAgrupados = agruparProblemasDuplicados(problemas);

  return problemasAgrupados;
}

/**
 * Ejecutar ESLint contra archivos TypeScript/JavaScript
 * Parsea output JSON y mapea a estructura ProblemaDeDeudaTécnica
 */
export function ejecutarESLint(
  archivos: string[],
  configPath?: string
): ProblemaDeDeudaTécnica[] {
  if (archivos.length === 0) return [];

  try {
    // Buscar .eslintrc.json en el workspace si no se proporciona
    let eslintConfig = configPath;
    if (!eslintConfig) {
      const posibles = ['.eslintrc.json', '.eslintrc.js', '.eslintrc.yml'];
      for (const archivo of posibles) {
        if (fs.existsSync(archivo)) {
          eslintConfig = archivo;
          break;
        }
      }
    }

    // Construir comando eslint
    let comando = 'eslint --format json ';
    if (eslintConfig) {
      comando += `--config "${eslintConfig}" `;
    }
    comando += archivos.map((f) => `"${f}"`).join(' ');

    // Ejecutar eslint
    let output: string;
    try {
      output = execSync(comando, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e: any) {
      // ESLint retorna 1 si hay problemas, pero incluye el JSON en stdout
      output = e.stdout || '';
    }

    // Parsear JSON output
    let resultados: any[] = [];
    try {
      resultados = JSON.parse(output);
    } catch {
      // Si no puede parsear, retornar vacío
      return [];
    }

    // Mapear resultados a ProblemaDeDeudaTécnica
    const problemas: ProblemaDeDeudaTécnica[] = [];
    for (const resultado of resultados) {
      for (const mensaje of resultado.messages || []) {
        const severidad = categorizarSeveridad('eslint', mensaje.severity);
        problemas.push({
          archivo: resultado.filePath,
          línea: mensaje.line || 0,
          severidad,
          tipo: mensaje.ruleId || 'unknown',
          descripción: mensaje.message || '',
          herramienta: 'eslint',
        });
      }
    }

    return problemas;
  } catch (error) {
    console.warn('ESLint execution error:', error);
    return [];
  }
}

/**
 * Ejecutar Pylint contra archivos Python
 * Parsea salida y mapea a estructura ProblemaDeDeudaTécnica
 */
export function ejecutarPylint(archivos: string[]): ProblemaDeDeudaTécnica[] {
  if (archivos.length === 0) return [];

  try {
    // Construir comando pylint
    const comando = `pylint --output-format=json ${archivos.map((f) => `"${f}"`).join(' ')}`;

    // Ejecutar pylint
    let output: string;
    try {
      output = execSync(comando, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e: any) {
      // Pylint retorna 1+ si hay problemas
      output = e.stdout || '';
    }

    // Parsear JSON output
    let resultados: any[] = [];
    try {
      resultados = JSON.parse(output);
    } catch {
      return [];
    }

    // Mapear resultados a ProblemaDeDeudaTécnica
    const problemas: ProblemaDeDeudaTécnica[] = [];
    for (const mensaje of resultados) {
      const severidad = categorizarSeveridad('pylint', mensaje.type);
      problemas.push({
        archivo: mensaje.path,
        línea: mensaje.line || 0,
        severidad,
        tipo: mensaje.message || 'unknown',
        descripción: mensaje.message || '',
        herramienta: 'pylint',
      });
    }

    return problemas;
  } catch (error) {
    console.warn('Pylint execution error:', error);
    return [];
  }
}

/**
 * Categorizar severidad según herramienta y nivel
 * ESLint: error → crítica, warning → alta
 * Pylint: C → media, W → alta, E/F → crítica
 */
export function categorizarSeveridad(
  herramienta: string,
  nivel: string | number
): 'crítica' | 'alta' | 'media' | 'baja' {
  if (herramienta === 'eslint') {
    // ESLint usa 1 (warning) y 2 (error)
    const nivelNum = typeof nivel === 'string' ? parseInt(nivel) : nivel;
    if (nivelNum === 2 || nivel === 'error') {
      return 'crítica';
    } else if (nivelNum === 1 || nivel === 'warning') {
      return 'alta';
    }
  } else if (herramienta === 'pylint') {
    // Pylint usa C (convention), R (refactor), W (warning), E (error), F (fatal)
    const nivelStr = typeof nivel === 'string' ? nivel.toUpperCase() : String(nivel);
    if (nivelStr === 'C') {
      return 'media';
    } else if (nivelStr === 'R') {
      return 'media';
    } else if (nivelStr === 'W') {
      return 'alta';
    } else if (nivelStr === 'E' || nivelStr === 'F') {
      return 'crítica';
    }
  }

  return 'media'; // Default
}

/**
 * Generar ID único para un problema
 * Formato: debt-<hash>-<línea>-<tipo>
 */
export function generarIDProblema(archivo: string, línea: number, tipo: string): string {
  // Crear hash simple del archivo
  const hash = archivo
    .split('')
    .reduce((acc, char) => {
      return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
    }, 0)
    .toString(16)
    .substring(0, 8);

  // Normalizar tipo
  const tipoNormalizado = tipo.replace(/[^a-z0-9]/gi, '_').toLowerCase();

  return `debt-${hash}-${línea}-${tipoNormalizado}`;
}

/**
 * Agrupar y deduplicar problemas
 * Mantiene solo una instancia por problema único (ID)
 */
export function agruparProblemasDuplicados(
  problemas: ProblemaDeDeudaTécnica[]
): ProblemaDeDeudaTécnica[] {
  const mapa = new Map<string, ProblemaDeDeudaTécnica>();

  for (const problema of problemas) {
    // Generar ID para este problema
    const id = generarIDProblema(problema.archivo, problema.línea, problema.tipo);

    // Si no existe, agregar; si existe y tiene mayor severidad, actualizar
    if (!mapa.has(id)) {
      problema.id = id;
      mapa.set(id, problema);
    } else {
      // Mantener el problema con mayor severidad
      const existente = mapa.get(id)!;
      const severidadExistente = calcularNivelSeveridad(existente.severidad);
      const severidadNueva = calcularNivelSeveridad(problema.severidad);

      if (severidadNueva > severidadExistente) {
        problema.id = id;
        mapa.set(id, problema);
      }
    }
  }

  return Array.from(mapa.values());
}

/**
 * Helper: calcular nivel numérico de severidad para comparación
 */
function calcularNivelSeveridad(severidad: 'crítica' | 'alta' | 'media' | 'baja'): number {
  const niveles: Record<string, number> = {
    crítica: 4,
    alta: 3,
    media: 2,
    baja: 1,
  };
  return niveles[severidad] || 0;
}
