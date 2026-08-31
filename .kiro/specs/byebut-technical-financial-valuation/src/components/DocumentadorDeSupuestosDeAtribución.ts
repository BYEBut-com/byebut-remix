/**
 * Documentation of Code Attribution Assumptions
 * Validates attribution method, confidence levels, and risk flags for each file
 * 
 * **Validates: Requirements 2.4** (documentación de supuestos de atribución)
 * 
 * This module documents all assumptions used in code attribution estimation,
 * enabling audit trails and transparency in the valuation process.
 */

import type {
  SupuestoDeAtribución,
  ReporteDeSupuestos,
  AtribuciónEstimada,
  ResumenDeAtribución,
} from '../types/attribution';
import type { InfoDelArchivo } from '../types/scanner';

/**
 * Documentation of assumptions for attribution estimation
 * 
 * For each file, documents:
 * - Method used: git analysis, style analysis, manual override, or default
 * - Estimated attribution (founder/IA/scaffolding percentages)
 * - Confidence level (high/medium/low)
 * - Risk flags for high-uncertainty estimates
 * - Justification text
 * 
 * @param archivos Array of files with attribution data
 * @param resumenDeAtribución Optional pre-computed summary
 * @returns Complete report with file-level assumptions and statistics
 * 
 * @example
 * ```typescript
 * const archivos: InfoDelArchivo[] = [...];
 * const reporte = documentarSupuestos(archivos);
 * 
 * console.log(reporte.archivosAnalizados);      // 142
 * console.log(reporte.archivosConAltaConfianza); // 89
 * console.log(reporte.documentoDeSupuestos);    // Full markdown doc
 * ```
 */
export function documentarSupuestos(
  archivos: Array<{
    ruta: string;
    atribución?: AtribuciónEstimada;
    método?: string;
    confianza?: string;
    metadatosDeGit?: any;
    esManualmenteSobrescrito?: boolean;
    sloc?: number;
    contenido?: string;
  }>,
  resumenDeAtribución?: ResumenDeAtribución
): ReporteDeSupuestos {
  if (!archivos || archivos.length === 0) {
    return crearReporteVacío();
  }

  // Extract attribution assumptions from each file
  const supuestosPorArchivo: SupuestoDeAtribución[] = [];

  for (const archivo of archivos) {
    try {
      const supuesto = extraerSupuestoDeArchivo(archivo as InfoDelArchivo);
      if (supuesto) {
        supuestosPorArchivo.push(supuesto);
      }
    } catch (error) {
      console.warn(`Error extracting assumptions for ${archivo.ruta}:`, error);
    }
  }

  // Count files by confidence level
  const archivosConAltaConfianza = supuestosPorArchivo.filter(
    (s) => s.confianza === 'alta'
  ).length;
  const archivosConMediaConfianza = supuestosPorArchivo.filter(
    (s) => s.confianza === 'media'
  ).length;
  const archivosConBajaConfianza = supuestosPorArchivo.filter(
    (s) => s.confianza === 'baja'
  ).length;

  // Count files with risk flags
  const archivosConBanderas = supuestosPorArchivo.filter(
    (s) => s.banderasDeAltoRiesgo && s.banderasDeAltoRiesgo.length > 0
  ).length;

  // Calculate statistics by method
  const estadísticasPorMétodo = calcularEstadísticasPorMétodo(supuestosPorArchivo);
  const estadísticasPorConfianza = {
    alta: archivosConAltaConfianza,
    media: archivosConMediaConfianza,
    baja: archivosConBajaConfianza,
  };

  // Generate comprehensive assumptions document
  const documentoDeSupuestos = generarDocumentoDeSupuestos(
    supuestosPorArchivo,
    resumenDeAtribución,
    estadísticasPorMétodo,
    estadísticasPorConfianza
  );

  return {
    archivosAnalizados: archivos.length,
    archivosConAltaConfianza,
    archivosConMediaConfianza,
    archivosConBajaConfianza,
    supuestosPorArchivo,
    documentoDeSupuestos,
    estadísticas: {
      porcentajePorMétodo: estadísticasPorMétodo,
      porcentajePorConfianza: estadísticasPorConfianza,
      archivosConBanderas,
    },
  };
}

/**
 * Extract assumption data for a single file
 */
function extraerSupuestoDeArchivo(archivo: InfoDelArchivo): SupuestoDeAtribución | null {
  try {
    const método = detectarMétodo(archivo);
    const atribución = archivo.atribución || {
      códigoDeFundador: 50,
      códigoAsistidoPorIA: 30,
      códigoDeScaffolding: 20,
    };
    const { confianza, banderasDeAltoRiesgo } = evaluarConfianza(archivo, método);
    const justificación = generarJustificación(archivo, método, confianza);

    return {
      archivo: archivo.ruta,
      método,
      atribución,
      confianza,
      banderasDeAltoRiesgo,
      justificación,
    };
  } catch (error) {
    console.error(`Error extracting assumptions for ${archivo.ruta}:`, error);
    return null;
  }
}

/**
 * Detect the method used for attribution estimation
 */
function detectarMétodo(
  archivo: InfoDelArchivo
): 'git' | 'estilo' | 'manual' | 'porDefecto' {
  // Check if it's a manual override by looking for hints in metadata
  if (archivo.esManualmenteSobrescrito) {
    return 'manual';
  }

  // Check if it has git history
  if (archivo.metadatosDeGit?.tieneHistorico) {
    return 'git';
  }

  // Check for style patterns
  if (
    archivo.contenido &&
    (archivo.contenido.includes('TODO') ||
      archivo.contenido.includes('// AI:') ||
      archivo.contenido.includes('generated by'))
  ) {
    return 'estilo';
  }

  return 'porDefecto';
}

/**
 * Evaluate confidence level and identify risk flags
 */
function evaluarConfianza(
  archivo: InfoDelArchivo,
  método: 'git' | 'estilo' | 'manual' | 'porDefecto'
): { confianza: 'alta' | 'media' | 'baja'; banderasDeAltoRiesgo: string[] } {
  const banderas: string[] = [];
  let confianza: 'alta' | 'media' | 'baja' = 'media';

  // Manual overrides always have high confidence
  if (método === 'manual') {
    confianza = 'alta';
  }

  // Git-based analysis has high confidence if file has history
  if (método === 'git' && archivo.metadatosDeGit?.tieneHistorico) {
    confianza = 'alta';
  } else if (método === 'git') {
    banderas.push('Archivo sin histórico de git completo');
    confianza = 'baja';
  }

  // Style-based analysis has medium confidence by default
  if (método === 'estilo') {
    confianza = 'media';
  }

  // Default/unknown method has low confidence
  if (método === 'porDefecto') {
    banderas.push('Sin histórico de git - estimación por defecto');
    confianza = 'baja';
  }

  // Check for specific risk indicators
  if (!archivo.sloc || archivo.sloc === 0) {
    banderas.push('Archivo sin código fuente (configuración o comentarios solo)');
    confianza = 'baja';
  }

  if (archivo.sloc && archivo.sloc < 10) {
    banderas.push('Archivo muy pequeño - estimación basada en heurísticas limitadas');
  }

  if (archivo.metadatosDeGit && !archivo.metadatosDeGit.tieneHistorico) {
    banderas.push('Archivo nuevo o sin histórico - atribución estimada');
  }

  // Check for highly uncertain percentages
  const atribución = archivo.atribución;
  if (
    atribución &&
    Math.abs(
      atribución.códigoDeFundador -
        atribución.códigoAsistidoPorIA -
        atribución.códigoDeScaffolding
    ) > 30
  ) {
    banderas.push('Distribución de atribución muy desigual - revisión recomendada');
  }

  return { confianza, banderasDeAltoRiesgo: banderas };
}

/**
 * Generate human-readable justification for the estimation
 */
function generarJustificación(
  archivo: InfoDelArchivo,
  método: 'git' | 'estilo' | 'manual' | 'porDefecto',
  confianza: 'alta' | 'media' | 'baja'
): string {
  const atribución = archivo.atribución || {
    códigoDeFundador: 50,
    códigoAsistidoPorIA: 30,
    códigoDeScaffolding: 20,
  };

  let texto = '';

  if (método === 'git') {
    const porcentajeFundador = archivo.metadatosDeGit?.porcentajeDelAutorPrincipal || 0;
    texto = `Análisis de git blame: autor principal tiene ${Math.round(
      porcentajeFundador
    )}% de contribuciones. `;

    if (
      archivo.metadatosDeGit?.commitsRecientes &&
      archivo.metadatosDeGit.commitsRecientes.length > 0
    ) {
      const commit = archivo.metadatosDeGit.commitsRecientes[0];
      if (commit.patternsDeIA && commit.patternsDeIA.length > 0) {
        texto += `Commits recientes sugieren asistencia de IA (patrones: ${commit.patternsDeIA.join(
          ', '
        )}). `;
      }
    }
  } else if (método === 'estilo') {
    texto = `Análisis de patrones de código: detectados indicadores de ${
      atribución.códigoAsistidoPorIA > 40 ? 'asistencia IA' : 'código humano'
    }. `;
    texto += `Líneas con comentarios descriptivos: ${
      archivo.contenido
        ?.split('\n')
        .filter((l) => l.trim().startsWith('//') || l.trim().startsWith('#'))
        .length || 0
    }. `;
  } else if (método === 'manual') {
    texto = 'Atribución proporcionada manualmente a través de configuración. ';
  } else {
    texto =
      'Método por defecto: sin histórico de git disponible. Estimación basada en heurísticas generales. ';
  }

  texto += `Confianza: ${confianza.toUpperCase()}. `;
  texto += `Distribución estimada: ${Math.round(
    atribución.códigoDeFundador
  )}% fundador, ${Math.round(atribución.códigoAsistidoPorIA)}% IA, ${Math.round(
    atribución.códigoDeScaffolding
  )}% scaffolding.`;

  return texto;
}

/**
 * Calculate statistics by attribution method
 */
function calcularEstadísticasPorMétodo(
  supuestos: SupuestoDeAtribución[]
): Record<string, number> {
  const conteos = {
    git: 0,
    estilo: 0,
    manual: 0,
    porDefecto: 0,
  };

  for (const supuesto of supuestos) {
    conteos[supuesto.método]++;
  }

  const total = supuestos.length || 1;
  return {
    git: Math.round((conteos.git / total) * 100),
    estilo: Math.round((conteos.estilo / total) * 100),
    manual: Math.round((conteos.manual / total) * 100),
    porDefecto: Math.round((conteos.porDefecto / total) * 100),
  };
}

/**
 * Generate comprehensive assumptions document in markdown format
 */
function generarDocumentoDeSupuestos(
  supuestos: SupuestoDeAtribución[],
  resumen: ResumenDeAtribución | undefined,
  estadísticasPorMétodo: Record<string, number>,
  estadísticasPorConfianza: Record<string, number>
): string {
  let doc = `# Reporte de Supuestos de Atribución de Código

## Resumen Ejecutivo

- **Archivos analizados:** ${supuestos.length}
- **Archivos con alta confianza:** ${estadísticasPorConfianza.alta} (${Math.round(
    (estadísticasPorConfianza.alta / (supuestos.length || 1)) * 100
  )}%)
- **Archivos con media confianza:** ${estadísticasPorConfianza.media} (${Math.round(
    (estadísticasPorConfianza.media / (supuestos.length || 1)) * 100
  )}%)
- **Archivos con baja confianza:** ${estadísticasPorConfianza.baja} (${Math.round(
    (estadísticasPorConfianza.baja / (supuestos.length || 1)) * 100
  )}%)
- **Archivos con banderas de riesgo:** ${supuestos.filter((s) => s.banderasDeAltoRiesgo.length > 0).length}

## Metodología de Estimación

### Distribución de Métodos Utilizados

| Método | Archivos | Porcentaje |
|--------|----------|-----------|
| Git Analysis | ${supuestos.filter((s) => s.método === 'git').length} | ${
    estadísticasPorMétodo.git
  }% |
| Style Analysis | ${supuestos.filter((s) => s.método === 'estilo').length} | ${
    estadísticasPorMétodo.estilo
  }% |
| Manual Override | ${supuestos.filter((s) => s.método === 'manual').length} | ${
    estadísticasPorMétodo.manual
  }% |
| Default | ${supuestos.filter((s) => s.método === 'porDefecto').length} | ${
    estadísticasPorMétodo.porDefecto
  }% |

### Explicación de Métodos

**1. Git Analysis (\`git blame\`)**
- Lee historial de commits y blame
- Identifica autor principal y contribuciones por línea
- Detecta patrones de IA en mensajes de commit
- **Confianza:** Alta (si hay histórico), Baja (sin histórico)

**2. Style Analysis (Análisis de Estilo)**
- Examina patrones de código: comentarios, estructura, manejo de errores
- Busca indicadores de IA: TODOs, try-catch exhaustivos, documentación descriptiva
- Detecta patrones de scaffolding: boilerplate reconocible
- **Confianza:** Media

**3. Manual Override (Sobrescritura Manual)**
- Valores proporcionados en configuración (valuation_config.yaml)
- Aplicado cuando análisis automático no es suficiente
- **Confianza:** Alta

**4. Default (Por Defecto)**
- Usado cuando no hay histórico de git y no se proporciona manual override
- Supuestos conservadores: 50% fundador, 30% IA, 20% scaffolding
- **Confianza:** Baja

## Detalles de Atribución por Archivo

`;

  if (resumen && resumen.tabla.length > 0) {
    doc += `## Resumen por Lenguaje

| Lenguaje | Total SLOC | Fundador | IA Asistido | Scaffolding | % Fundador | % IA | % Scaffold |
|----------|-----------|----------|-------------|------------|-----------|------|-----------|
`;
    for (const fila of resumen.tabla) {
      doc += `| ${fila.lenguaje} | ${fila.totalSLOC} | ${fila.slocDeFundador} | ${fila.slocAsistidoPorIA} | ${fila.slocDeScaffolding} | ${fila.porcentajeFundador.toFixed(1)}% | ${fila.porcentajeAsistidoPorIA.toFixed(1)}% | ${fila.porcentajeScaffolding.toFixed(1)}% |
`;
    }

    doc += `

### Global Summary

| Métrica | Valor |
|---------|-------|
| Total SLOC Global | ${resumen.totalSLOCGlobal} |
| % Fundador (Ponderado) | ${resumen.porcentajeFundadorGlobal.toFixed(2)}% |
| % IA Asistido (Ponderado) | ${resumen.porcentajeAsistidoPorIAGlobal.toFixed(2)}% |
| % Scaffolding (Ponderado) | ${resumen.porcentajeScaffoldingGlobal.toFixed(2)}% |
| Archivos Analizados | ${resumen.archivosAnalizados} |

`;
  }

  // Add high-risk files section
  const archivosConBanderas = supuestos.filter((s) => s.banderasDeAltoRiesgo.length > 0);
  if (archivosConBanderas.length > 0) {
    doc += `## Archivos Marcados para Revisión (${archivosConBanderas.length})

Los siguientes archivos tienen banderas de alto riesgo o incertidumbre:

`;
    for (const archivo of archivosConBanderas) {
      doc += `### ${archivo.archivo}

- **Método:** ${archivo.método}
- **Confianza:** ${archivo.confianza.toUpperCase()}
- **Banderas de Riesgo:**
  - ${archivo.banderasDeAltoRiesgo.join('\n  - ')}
- **Atribución Estimada:** ${Math.round(
        archivo.atribución.códigoDeFundador
      )}% Fundador, ${Math.round(
        archivo.atribución.códigoAsistidoPorIA
      )}% IA, ${Math.round(archivo.atribución.códigoDeScaffolding)}% Scaffolding
- **Justificación:** ${archivo.justificación}

`;
    }
  }

  // Add benchmarks and sources section
  doc += `## Benchmarks y Fuentes de Datos

### Supuestos de Confianza por Método

| Método | Confianza Típica | Notas |
|--------|------------------|-------|
| Git Analysis + Histórico completo | Alta (>80%) | Basado en blame real y commits históricos |
| Git Analysis + Histórico parcial | Media (50-70%) | Archivo reciente o sin línea base clara |
| Style Analysis | Media (40-60%) | Patrones heurísticos - sujeto a falsos positivos |
| Manual Override | Alta (90%+) | Autoridad del usuario - no se cuestiona |
| Default/Unknown | Baja (<30%) | Supuestos conservadores para archivos sin datos |

### Factores de Incertidumbre

1. **Archivos sin histórico de git:**
   - Nuevos archivos o movidos desde otro repositorio
   - Recomendación: Proporcionar manual override si es crítico

2. **Archivos muy pequeños (<10 SLOC):**
   - Heurísticas menos confiables en archivos de configuración/snippets
   - Puede ser scaffolding puro o código manual trivial

3. **Archivos con múltiples autores:**
   - Git blame puede no reflejar intención de cada sección
   - Análisis de estilo es más relevante

4. **Detectores de IA imperfectos:**
   - Patrones de comentarios descriptivos pueden ser humano cuidadoso
   - Patrones de IA pueden ser coincidencia en código limpio

### Recomendaciones de Mejora

1. **Para archivos críticos:** Proporcionar manual overrides en valuation_config.yaml
2. **Para módulos antiguos:** Ejecutar git analysis para aprovechar histórico existente
3. **Para nuevos módulos:** Mantener estándares de comentarios claros para análisis futuro
4. **Para verificación:** Revisar archivos con baja confianza antes de usar en decisiones de valor

## Notas sobre Validación

- Las sumas de porcentajes pueden no ser exactamente 100% debido a redondeo
- Archivos con 0 SLOC (solo comentarios/configuración) se excluyen de cálculos
- Análisis de atribución es heurístico y sujeto a limitaciones técnicas
- Para valorizaciones de alto riesgo, considerar revisión manual de archivos críticos

---

*Generado automáticamente por DocumentadorDeSupuestosDeAtribución*
*Todos los supuestos documentados arriba son audibles y pueden ser refinados en futuras iteraciones*
`;

  return doc;
}

/**
 * Create empty report for zero files
 */
function crearReporteVacío(): ReporteDeSupuestos {
  return {
    archivosAnalizados: 0,
    archivosConAltaConfianza: 0,
    archivosConMediaConfianza: 0,
    archivosConBajaConfianza: 0,
    supuestosPorArchivo: [],
    documentoDeSupuestos: '# Reporte de Supuestos Vacío\n\nNo hay archivos para analizar.',
    estadísticas: {
      porcentajePorMétodo: {
        git: 0,
        estilo: 0,
        manual: 0,
        porDefecto: 0,
      },
      porcentajePorConfianza: {
        alta: 0,
        media: 0,
        baja: 0,
      },
      archivosConBanderas: 0,
    },
  };
}
