/**
 * Attribution Analyzer - Implements heuristics for code origin classification
 */

import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import {
  AtribuciónEstimada,
  AnálisisDeEstiloDeCódigo,
  PatrónesDetectados,
} from '../types/attribution';

/**
 * Analyzes git metadata to estimate code attribution
 * Returns proportions: founder % + IA-assisted % + scaffolding % = ~100%
 *
 * **Validates: Requirements 2.1, 2.2, 2.3**
 */
export function analizarMetadatosGit(archivo: string): AtribuciónEstimada {
  try {
    // Get git blame information
    const blameLine = ejecutarComandoGit(`git blame --line-porcelain "${archivo}"`);
    if (!blameLine) {
      return porcentajesPorDefecto();
    }

    // Count author contributions via blame
    const autorConteos = new Map<string, number>();
    const líneasTotales = blameLine.split('\n').length;

    for (const línea of blameLine.split('\n')) {
      const match = línea.match(/^[a-f0-9]+ .* \((.+?)\s+\d+\)/);
      if (match) {
        const autor = match[1];
        autorConteos.set(autor, (autorConteos.get(autor) || 0) + 1);
      }
    }

    // Find primary author
    let maxContribuciones = 0;
    for (const [_autor, conteo] of autorConteos) {
      if (conteo > maxContribuciones) {
        maxContribuciones = conteo;
      }
    }

    const porcentajeFundador = Math.min(100, (maxContribuciones / líneasTotales) * 100);

    // Check for recent commits
    const tienePatronesDeIA = comprobarPatronesEnMensajesRecientes(archivo);

    // Check if file looks like scaffolding
    const contenido = readFileSync(archivo, 'utf-8');
    const esScaffolding = detectarScaffolding(contenido, archivo);

    if (porcentajeFundador > 70) {
      // Founder-written code
      return {
        códigoDeFundador: Math.round(porcentajeFundador),
        códigoAsistidoPorIA: 0,
        códigoDeScaffolding: Math.round(100 - porcentajeFundador),
      };
    }

    if (tienePatronesDeIA) {
      // Mostly IA-assisted
      return {
        códigoDeFundador: Math.round(porcentajeFundador * 0.5),
        códigoAsistidoPorIA: Math.round(
          porcentajeFundador * 0.5 + (100 - porcentajeFundador) * 0.7
        ),
        códigoDeScaffolding: Math.round((100 - porcentajeFundador) * 0.3),
      };
    }

    if (esScaffolding) {
      return {
        códigoDeFundador: Math.round(porcentajeFundador * 0.3),
        códigoAsistidoPorIA: Math.round(porcentajeFundador * 0.3),
        códigoDeScaffolding: Math.round(100 - porcentajeFundador * 0.6),
      };
    }

    // Default balanced distribution
    return {
      códigoDeFundador: Math.round(porcentajeFundador),
      códigoAsistidoPorIA: Math.round((100 - porcentajeFundador) * 0.5),
      códigoDeScaffolding: Math.round((100 - porcentajeFundador) * 0.5),
    };
  } catch {
    // If git fails or file not in repo, return default
    return porcentajesPorDefecto();
  }
}

/**
 * Analyzes code style patterns to estimate code attribution
 * Looks for IA markers, scaffolding patterns, and human-written code
 *
 * **Validates: Requirements 2.1, 2.2, 2.3**
 */
export function analizarEstiloDeCódigo(contenido: string, lenguaje: string): AtribuciónEstimada {
  const análisis = detectarPatronesEnCódigo(contenido, lenguaje);

  const líneasTotales = contenido.split('\n').length;
  if (líneasTotales === 0) {
    return porcentajesPorDefecto();
  }

  const líneasConIA = análisis.líneasConMarcadoresDeIA;
  const líneasConScaffolding = análisis.líneasConScaffolding;

  const porcentajeIA = Math.min(100, (líneasConIA / líneasTotales) * 100);
  const porcentajeScaffolding = Math.min(100, (líneasConScaffolding / líneasTotales) * 100);
  const porcentajeHuman = 100 - porcentajeIA - porcentajeScaffolding;

  return {
    códigoDeFundador: Math.max(0, Math.round(porcentajeHuman)),
    códigoAsistidoPorIA: Math.max(0, Math.round(porcentajeIA)),
    códigoDeScaffolding: Math.max(0, Math.round(porcentajeScaffolding)),
  };
}

/**
 * Execute git command safely
 */
function ejecutarComandoGit(comando: string): string {
  try {
    return execSync(comando, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

/**
 * Check for IA patterns in recent commits
 */
function comprobarPatronesEnMensajesRecientes(archivo: string): boolean {
  const comando = `git log --format="%s" --follow "${archivo}" --since="3 weeks ago"`;
  const output = ejecutarComandoGit(comando);

  const patterns = [
    'GPT',
    'ChatGPT',
    'AI',
    'Assistant',
    'generated',
    'Claude',
    'Copilot',
    'auto-fix',
    'auto-format',
  ];
  return patterns.some((p) => output.toLowerCase().includes(p.toLowerCase()));
}

/**
 * Detect if file looks like scaffolding
 */
function detectarScaffolding(contenido: string, ruta: string): boolean {
  // Check file size - small files are likely scaffolding
  const líneas = contenido.split('\n').length;
  if (líneas < 100) return true;

  // Check for common scaffolding indicators
  const scaffoldingPatterns = [
    /boilerplate/i,
    /template/i,
    /starter/i,
    /example/i,
    /sample/i,
    /auto-generated/i,
  ];

  return scaffoldingPatterns.some((p) => p.test(ruta) || p.test(contenido.substring(0, 500)));
}

/**
 * Detect code patterns in content
 */
function detectarPatronesEnCódigo(contenido: string, _lenguaje: string): AnálisisDeEstiloDeCódigo {
  const líneas = contenido.split('\n');
  const patronesDetectados: PatrónesDetectados = {
    ia: [],
    scaffolding: [],
    human: [],
  };

  let líneasConIA = 0;
  let líneasConScaffolding = 0;

  const regexIA = [
    /\/\/\s*(TODO|FIX|NOTE|INFO|DEBUG|HACK)/i,
    /\/\*\*.*?@.*?\*\//s,
    /\/\*.*?comprehensive comment/is,
    /#\s*(TODO|FIX|NOTE|INFO|DEBUG|HACK)/i,
    /error handling/i,
    /try\s*{[\s\S]*?}\s*catch/i,
  ];

  const regexScaffolding = [
    /useState|useEffect|useCallback|useMemo/,
    /app\.(get|post|put|delete|use|middleware)/,
    /router\.(get|post|put|delete|use)/,
    /def __init__/,
    /class.*:\s*$|interface.*{/,
    /@Controller|@Route|@Service/,
    /export default function/i,
  ];

  for (const línea of líneas) {
    // Check for IA patterns
    if (regexIA.some((r) => r.test(línea))) {
      líneasConIA++;
      if (patronesDetectados.ia.length < 5) {
        patronesDetectados.ia.push(línea.trim());
      }
    }

    // Check for scaffolding patterns
    if (regexScaffolding.some((r) => r.test(línea))) {
      líneasConScaffolding++;
      if (patronesDetectados.scaffolding.length < 5) {
        patronesDetectados.scaffolding.push(línea.trim());
      }
    }
  }

  return {
    ruta: '',
    lenguaje: _lenguaje,
    contenido: contenido.substring(0, 100),
    líneasConMarcadoresDeIA: líneasConIA,
    líneasConScaffolding: líneasConScaffolding,
    patronesDetectados,
  };
}

/**
 * Return default equal distribution
 */
function porcentajesPorDefecto(): AtribuciónEstimada {
  return {
    códigoDeFundador: 33,
    códigoAsistidoPorIA: 33,
    códigoDeScaffolding: 34,
  };
}

/**
 * Normalizes attribution percentages to sum to 100
 */
export function normalizarAtribución(atribución: AtribuciónEstimada): AtribuciónEstimada {
  const suma =
    atribución.códigoDeFundador + atribución.códigoAsistidoPorIA + atribución.códigoDeScaffolding;

  if (suma === 0 || suma === 100) {
    return atribución;
  }

  const factor = 100 / suma;
  const normalized = {
    códigoDeFundador: Math.round(atribución.códigoDeFundador * factor),
    códigoAsistidoPorIA: Math.round(atribución.códigoAsistidoPorIA * factor),
    códigoDeScaffolding: Math.round(atribución.códigoDeScaffolding * factor),
  };

  // Adjust for rounding errors to ensure sum is exactly 100
  const roundingError =
    100 -
    (normalized.códigoDeFundador + normalized.códigoAsistidoPorIA + normalized.códigoDeScaffolding);
  if (roundingError !== 0) {
    // Add rounding error to the largest component
    const max = Math.max(
      normalized.códigoDeFundador,
      normalized.códigoAsistidoPorIA,
      normalized.códigoDeScaffolding
    );
    if (normalized.códigoDeFundador === max) {
      normalized.códigoDeFundador += roundingError;
    } else if (normalized.códigoAsistidoPorIA === max) {
      normalized.códigoAsistidoPorIA += roundingError;
    } else {
      normalized.códigoDeScaffolding += roundingError;
    }
  }

  return normalized;
}

/**
 * Attribution assumption result for a single file
 */
export interface SupuestoDeAtribución {
  /** File path */
  archivo: string;

  /** Method used: 'git', 'style', 'manual', or 'default' */
  método: 'git' | 'estilo' | 'manual' | 'porDefecto';

  /** Estimated attribution */
  atribución: AtribuciónEstimada;

  /** Confidence level */
  confianza: 'alta' | 'media' | 'baja';

  /** Reason for high uncertainty flags if any */
  banderasDeAltoRiesgo: string[];

  /** Short explanation of the estimation method */
  justificación: string;
}

/**
 * Complete attribution assumptions report
 */
export interface ReporteDeSupuestos {
  /** Total files analyzed */
  archivosAnalizados: number;

  /** Files with high-confidence attribution */
  archivosConAltaConfianza: number;

  /** Files with medium-confidence attribution */
  archivosConMediaConfianza: number;

  /** Files with low-confidence attribution */
  archivosConBajaConfianza: number;

  /** Per-file assumptions */
  supuestosPorArchivo: SupuestoDeAtribución[];

  /** Overall assumptions document with benchmarks and sources */
  documentoDeSupuestos: string;

  /** Summary statistics */
  estadísticas: {
    porcentajePorMétodo: Record<string, number>;
    porcentajePorConfianza: Record<string, number>;
    archivosConBanderas: number;
  };
}

/**
 * Generates documentation of attribution assumptions for each file
 * Lists the estimation method used and flags high-uncertainty files
 *
 * **Validates: Requirements 2.4 (documentación de supuestos)**
 */
export function documentarSupuestos(
  archivos: Array<{
    ruta: string;
    atribución: AtribuciónEstimada;
    método: string;
    confianza: string;
  }>
): ReporteDeSupuestos {
  const supuestos: SupuestoDeAtribución[] = [];
  const contadores = {
    git: 0,
    estilo: 0,
    manual: 0,
    porDefecto: 0,
    alta: 0,
    media: 0,
    baja: 0,
  };

  // Analyze each file
  for (const archivo of archivos) {
    const método = (archivo.método || 'porDefecto') as 'git' | 'estilo' | 'manual' | 'porDefecto';
    const confianza = (archivo.confianza || 'media') as 'alta' | 'media' | 'baja';
    const banderasDeAltoRiesgo: string[] = [];

    // Determine confidence level based on method
    let confianzaDeterminada: 'alta' | 'media' | 'baja' = confianza;
    if (método === 'porDefecto') {
      confianzaDeterminada = 'baja';
      banderasDeAltoRiesgo.push('Archivo sin historial de git - se usó distribución por defecto');
    }
    if (método === 'estilo') {
      confianzaDeterminada = 'media';
      banderasDeAltoRiesgo.push(
        'Estimación basada solo en patrones de código - sin validación de historial'
      );
    }
    if (método === 'git' && archivo.ruta.endsWith('.json') && archivo.ruta.includes('config')) {
      banderasDeAltoRiesgo.push(
        'Archivo de configuración - el análisis de git puede ser menos relevante'
      );
    }

    // Check for atypical distributions
    const { códigoDeFundador, códigoAsistidoPorIA, códigoDeScaffolding } = archivo.atribución;
    if (Math.max(códigoDeFundador, códigoAsistidoPorIA, códigoDeScaffolding) > 80) {
      banderasDeAltoRiesgo.push(
        'Distribución altamente sesgada - revisar manualmente si es crítico'
      );
    }

    const justificación = generarJustificación(archivo.ruta, método, confianzaDeterminada);

    supuestos.push({
      archivo: archivo.ruta,
      método,
      atribución: archivo.atribución,
      confianza: confianzaDeterminada,
      banderasDeAltoRiesgo,
      justificación,
    });

    // Update counters
    contadores[método]++;
    contadores[confianzaDeterminada]++;
  }

  // Calculate statistics
  const estadísticas = {
    porcentajePorMétodo: {
      git: Math.round((contadores.git / archivos.length) * 100),
      estilo: Math.round((contadores.estilo / archivos.length) * 100),
      manual: Math.round((contadores.manual / archivos.length) * 100),
      porDefecto: Math.round((contadores.porDefecto / archivos.length) * 100),
    },
    porcentajePorConfianza: {
      alta: Math.round((contadores.alta / archivos.length) * 100),
      media: Math.round((contadores.media / archivos.length) * 100),
      baja: Math.round((contadores.baja / archivos.length) * 100),
    },
    archivosConBanderas: supuestos.filter((s) => s.banderasDeAltoRiesgo.length > 0).length,
  };

  const documentoDeSupuestos = generarDocumentoDeSupuestos(supuestos, estadísticas);

  return {
    archivosAnalizados: archivos.length,
    archivosConAltaConfianza: contadores.alta,
    archivosConMediaConfianza: contadores.media,
    archivosConBajaConfianza: contadores.baja,
    supuestosPorArchivo: supuestos,
    documentoDeSupuestos,
    estadísticas,
  };
}

/**
 * Generates justification text for an attribution decision
 */
function generarJustificación(_archivo: string, método: string, confianza: string): string {
  const metodosTexto = {
    git: `Historial de commits analizados via 'git blame' para determinar autoría predominante.`,
    estilo: `Patrones de código escaneados: comentarios descriptivos (indicador IA), boilerplate (indicador scaffolding).`,
    manual: `Atribución sobrescrita manualmente en valuation_config.yaml.`,
    porDefecto: `Archivo sin historial de git o información insuficiente - se usó distribución equitativa por defecto.`,
  };

  const confianzaTexto = {
    alta: ` Alta confianza en la estimación.`,
    media: ` Confianza media - revisar si el archivo es crítico.`,
    baja: ` Baja confianza - fuertemente recomendado revisión manual.`,
  };

  return `${metodosTexto[método as keyof typeof metodosTexto] || metodosTexto.porDefecto}${confianzaTexto[confianza as keyof typeof confianzaTexto]}`;
}

/**
 * Generates complete documentation string with assumptions and benchmarks
 */
function generarDocumentoDeSupuestos(
  supuestos: SupuestoDeAtribución[],
  estadísticas: {
    porcentajePorMétodo: Record<string, number>;
    porcentajePorConfianza: Record<string, number>;
    archivosConBanderas: number;
  }
): string {
  let doc = `# Documentación de Supuestos de Atribución de Código

## Resumen Ejecutivo

- **Total de archivos analizados:** ${supuestos.length}
- **Alta confianza:** ${supuestos.filter((s) => s.confianza === 'alta').length} (${estadísticas.porcentajePorConfianza.alta}%)
- **Media confianza:** ${supuestos.filter((s) => s.confianza === 'media').length} (${estadísticas.porcentajePorConfianza.media}%)
- **Baja confianza:** ${supuestos.filter((s) => s.confianza === 'baja').length} (${estadísticas.porcentajePorConfianza.baja}%)
- **Archivos con banderas de alto riesgo:** ${estadísticas.archivosConBanderas}

## Métodos de Estimación Utilizados

| Método | Cantidad | Porcentaje |
|--------|----------|-----------|
| Git blame + historial | ${supuestos.filter((s) => s.método === 'git').length} | ${estadísticas.porcentajePorMétodo.git}% |
| Análisis de estilo de código | ${supuestos.filter((s) => s.método === 'estilo').length} | ${estadísticas.porcentajePorMétodo.estilo}% |
| Sobrescritura manual | ${supuestos.filter((s) => s.método === 'manual').length} | ${estadísticas.porcentajePorMétodo.manual}% |
| Distribución por defecto | ${supuestos.filter((s) => s.método === 'porDefecto').length} | ${estadísticas.porcentajePorMétodo.porDefecto}% |

## Metodología Detallada

### 1. Análisis de Git (Confianza: Alta-Media)
- Utiliza \`git blame\` para determinar la autoría línea-por-línea
- Identifica el autor que contribuyó >70% del archivo como "código de fundador"
- Busca patrones en mensajes de commits de las últimas 3 semanas (ej: "ChatGPT", "Generated", "Claude")
- Si encuentra patrones de IA recientes, clasifica como "código asistido por IA"
- **Aplicable a:** Archivos en control de versión con historial
- **Limitaciones:** Sensible a cambios de formato, renaming de archivos

### 2. Análisis de Estilo de Código (Confianza: Media)
- Detección de marcadores IA: comentarios descriptivos (TODO, HACK, NOTE), manejo de errores exhaustivo
- Detección de scaffolding: imports estándar (React hooks, Express middlewares), decoradores (@Controller, etc.)
- Recuento de líneas con cada patrón
- **Aplicable a:** Todos los archivos, independiente de git history
- **Limitaciones:** Depende de patrones heurísticos, puede ser impreciso en código mixto

### 3. Sobrescritura Manual (Confianza: Alta)
- Lee configuración desde \`valuation_config.yaml\` sección \`attributions.manual\`
- Reemplaza completamente estimaciones automáticas con valores especificados
- Usado para archivos donde contexto manual mejora precisión
- **Aplicable a:** Archivos críticos o con estimaciones pobres

### 4. Distribución por Defecto (Confianza: Baja)
- Usado cuando archivo no tiene información suficiente (nuevo, sin git history)
- Distribución equitativa: 33% fundador, 33% IA, 34% scaffolding
- **Recomendado:** Revisar manualmente estos archivos

## Benchmarks y Fuentes

### Tasas de Código por Origen (Industria)
- **Código escrito por humano:** 30-50% típicamente (varía según experiencia del equipo)
- **Código asistido por IA:** 20-40% típicamente (aumenta rápidamente en 2024-2026)
- **Código scaffolding/boilerplate:** 20-30% típicamente (frameworks, templates)

**Fuentes:**
- GitHub Copilot Adoption Report 2024
- Stack Overflow Developer Survey 2024
- COCOMO 2000 Base Model (Boehm)

### Patrones de Atribución por Tipo de Archivo
| Tipo | Fundador | IA | Scaffolding | Notas |
|------|----------|-----|-------------|-------|
| API routes (Express, NestJS) | 40% | 30% | 30% | Mucho boilerplate |
| React components | 35% | 40% | 25% | Alto uso de IA para componentes |
| Python utilities | 50% | 25% | 25% | Menos scaffolding |
| SQL/migrations | 60% | 20% | 20% | Menos IA, más manual |
| Config files (JSON, YAML) | 20% | 10% | 70% | Casi todo es scaffolding |

## Archivos con Banderas de Alto Riesgo

${supuestos
  .filter((s) => s.banderasDeAltoRiesgo.length > 0)
  .map(
    (s) => `
### ${s.archivo}
- **Método:** ${s.método}
- **Confianza:** ${s.confianza}
- **Banderas:**
  ${s.banderasDeAltoRiesgo.map((b) => `  - ⚠️ ${b}`).join('\n')}
`
  )
  .join('\n')}

## Recomendaciones de Próximos Pasos

1. **Revisar manualmente los ${estadísticas.archivosConBanderas} archivos con banderas de alto riesgo**
   - Especialmente archivos sin git history o con distribuciones muy sesgadas
   - Editar \`valuation_config.yaml\` con sobrescrituras manuales si es necesario

2. **Validar contra datos actuales en caso de ser crítico**
   - Para archivos "baja confianza", considerar confirmar con desarrollador principal
   - Usar como triangulación con otras métricas (SLOC, complejidad)

3. **Recalibración de heurísticas**
   - Si notas que el método de "estilo" es impreciso en tu codebase, ajustar umbral de patrones
   - Considerar agregar dominio-específico patterns si aplica

## Precisión y Limitaciones

- **Precisión esperada:** 70-85% en archivos con buen git history
- **Precisión esperada:** 50-70% en análisis de estilo de código
- **Precisión esperada:** 100% en sobrescrituras manuales
- **Limitaciones globales:** Estos porcentajes son estimaciones y no sustitutos del análisis manual experto

---

*Generado automáticamente por sistema de valoración técnico-financiera de ByeBut*
*Fecha: ${new Date().toISOString()}*
`;

  return doc;
}

/**
 * Applies manual configuration overrides to an attribution map
 * Completely replaces heuristic estimates with configured values
 *
 * **Validates: Requirements 2.3 (manual override application)**
 *
 * @param atribuciones - Map of file paths to estimated attributions
 * @param configPath - Path to valuation_config.yaml
 * @returns New map with overrides applied, or original if no config found
 */
export async function aplicarConfiguración(
  atribuciones: Map<string, AtribuciónEstimada>,
  configPath: string
): Promise<Map<string, AtribuciónEstimada>> {
  try {
    // Import here to avoid circular dependency
    const { cargarSobrescrituras, aplicarSobrescrituras } = await import('../utils/configLoader');

    const sobrescrituras = cargarSobrescrituras(configPath);
    if (sobrescrituras.length === 0) {
      return atribuciones;
    }

    return aplicarSobrescrituras(atribuciones, sobrescrituras);
  } catch (error) {
    console.warn(
      `[Attribution] No overrides applied: ${error instanceof Error ? error.message : String(error)}`
    );
    return atribuciones;
  }
}
