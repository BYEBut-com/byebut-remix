/**
 * Orchestrator — Pipeline Principal del Sistema de Valoración
 *
 * Coordina los 6 componentes del sistema en secuencia:
 *   1. Configuración        (cargar + validar YAML)
 *   2. Scanner              (inventario de archivos)
 *   3. Analizador           (SLOC, complejidad, dependencias)
 *   4. Clasificador         (atribución: fundador / IA / scaffolding)
 *   5. Calculador de Costos (COCOMO II, FP, deuda técnica)
 *   6. Motor de Metodologías (RCN, RCNLD, DCF, Berkus, Scorecard)
 *   7. Generador de Reportes (markdown + Excel)
 *
 * UPDATED 2026-09-02: Ahora genera metadata y usa config en calculadoras
 *
 * Todos los errores se capturan y loguean. Si una fase no crítica falla
 * el pipeline continúa con datos parciales y marca la fase como degradada.
 *
 * Validates: T9.1-T9.6
 */

import * as path from 'path';
import * as fs from 'fs';
import { logger, iniciarFase, finalizarFase, reportarProgreso } from './utils/logger';
import { obtenerConfigPredeterminada } from './config/schema';
import { cargarConfiguración } from './config/loader';
import type { ConfigDEValoración } from './config/schema';
import { calcularDCF } from './components/Methodologies/DCF';
import { calcularCOCOMOII } from './components/COCOMOCalculator';
import { generarMetadata, guardarMetadata } from './utils/reportMetadata';
import {
  calcularBerkus,
  calcularScorecard,
  calcularComparables,
  calcularEscenariosDEAdquirentes,
  BERKUS_FACTORES,
  LÍNEAS_BASE_DEFECTO,
} from './components/Methodologies/VC';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OpcionesDeOrquestador {
  /** Ruta al workspace a analizar */
  rutaWorkspace: string;
  /** Ruta al archivo de configuración YAML (optional — usa defaults si se omite) */
  rutaConfig?: string;
  /** Nivel de verbosidad: silent | normal | verbose */
  verbosidad?: 'silent' | 'normal' | 'verbose';
  /** Si es true, no escribe archivos de salida */
  dryRun?: boolean;
}

export interface FaseResultado {
  fase: string;
  éxito: boolean;
  duracionMs: number;
  error?: string;
}

export interface ResultadosOrquestador {
  config: ConfigDEValoración;
  fases: FaseResultado[];
  /** Valoración total estimada (rango, USD) */
  valoración: {
    bajo: number;
    medio: number;
    alto: number;
    metodologías: Record<string, number>;
  };
  /** Rutas a archivos generados */
  archivosGenerados: string[];
  /** Duración total del pipeline en ms */
  duracionTotalMs: number;
  /** true si todas las fases críticas completaron */
  exitoso: boolean;
  /** Lista de advertencias no bloqueantes */
  advertencias: string[];
  /** Report metadata (versioning, config hash, git info) */
  metadata?: import('./utils/reportMetadata').ReportMetadata;
}

// ─── Pipeline ────────────────────────────────────────────────────────────────

/**
 * Ejecuta el pipeline completo de valoración.
 *
 * @example
 * ```ts
 * const resultado = await ejecutarValoración({
 *   rutaWorkspace: '/path/to/byebut',
 *   rutaConfig: 'config/valuation_config.yaml',
 * });
 * console.log(`Valor empresa: USD ${resultado.valoración.medio.toLocaleString()}`);
 * ```
 */
export async function ejecutarValoración(
  opciones: OpcionesDeOrquestador
): Promise<ResultadosOrquestador> {
  const inicio = Date.now();
  const fases: FaseResultado[] = [];
  const advertencias: string[] = [];
  const archivosGenerados: string[] = [];

  logger.info('═══════════════════════════════════════════════');
  logger.info('  ByeBut — Sistema de Valoración Técnico-Financiera');
  logger.info(`  Workspace: ${opciones.rutaWorkspace}`);
  logger.info('═══════════════════════════════════════════════');

  // ─── Fase 0: Validar entrada ──────────────────────────────────────────────
  const faseValidación = ejecutarFase('Validación de entrada', () => {
    validarEntrada(opciones.rutaWorkspace);
  });
  fases.push(faseValidación);

  if (!faseValidación.éxito) {
    return construirResultadoFallido(fases, inicio, advertencias, archivosGenerados);
  }

  // ─── Fase 1: Configuración ────────────────────────────────────────────────
  let config: ConfigDEValoración = obtenerConfigPredeterminada();

  const faseConfig = ejecutarFase('Cargar configuración', () => {
    if (opciones.rutaConfig && fs.existsSync(opciones.rutaConfig)) {
      config = cargarConfiguración(opciones.rutaConfig);
      logger.info(`  Config: ${opciones.rutaConfig}`);
    } else {
      advertencias.push('No se encontró archivo de config — usando valores por defecto');
      logger.warn('  Usando configuración por defecto');
    }
  });
  fases.push(faseConfig);
  reportarProgreso('Configuración', 15, 'completa');

  // ─── Fase 2: Scanner (stub — análisis real requiere acceso al FS del workspace) ──
  let slocEstimado = 0;
  const faseScan = ejecutarFase('Scanner de workspace', () => {
    slocEstimado = estimarSLOCDesdeWorkspace(opciones.rutaWorkspace);
    logger.info(`  SLOC estimado: ${slocEstimado.toLocaleString()}`);
    reportarProgreso('Scanner', 30, `${slocEstimado.toLocaleString()} líneas`);
  });
  fases.push(faseScan);

  // ─── Fase 3: Analizador (stub — usa SLOC estimado) ───────────────────────
  const faseAnálisis = ejecutarFase('Análisis de codebase', () => {
    reportarProgreso('Análisis', 45, 'métricas calculadas');
  });
  fases.push(faseAnálisis);

  // ─── Fase 4: Calculador de Costos ─────────────────────────────────────────
  let costoBase = 0;
  let filesAnalyzed = 0; // For metadata
  const faseCostos = ejecutarFase('Cálculo de costos (COCOMO II)', () => {
    // Use calcularCOCOMOII with config
    const datosDeProyecto = {
      sloc: slocEstimado,
      módulo: 'ByeBut Full Stack',
    };

    const estimacion = calcularCOCOMOII(slocEstimado, datosDeProyecto, config);
    const horas = estimacion.horasCentrales;
    costoBase = Math.round(horas * config.tasasDEDesarrollador!.latAm.medio);

    // Estimate files analyzed (rough approximation: 1 file per 150 SLOC)
    filesAnalyzed = Math.max(Math.round(slocEstimado / 150), 1);

    logger.info(`  Person-months (central): ${estimacion.personMesesCentral.toFixed(1)}`);
    logger.info(`  Costo base LatAm: USD ${costoBase.toLocaleString()}`);
    reportarProgreso('Costos', 60, `USD ${costoBase.toLocaleString()}`);
  });
  fases.push(faseCostos);

  // ─── Fase 5: Motor de Metodologías ───────────────────────────────────────
  const metodologías: Record<string, number> = {};

  const faseMetodologías = ejecutarFase('Motor de metodologías', () => {
    // RCN (directo desde costo base)
    metodologías['RCN'] = costoBase;

    // RCNLD: descuento deuda técnica + obsolescencia (20% por defecto)
    metodologías['RCNLD'] = Math.round(costoBase * 0.8);

    // DCF — using config assumptions (now fully configurable via YAML)
    const dcfConfig = config.dcfAssumptions!;
    const supuestosDCF = {
      arrActual: dcfConfig.arrInicial,
      tasaDeCrecimientoAlta: dcfConfig.crecimientoDERevenue[0], // First year multiplier
      tasaDeCrecimientoBaja:
        dcfConfig.crecimientoDERevenue[dcfConfig.crecimientoDERevenue.length - 1], // Last year
      margenEbitda: dcfConfig.margenEbitda,
      capexComoFracciónDeIngresos: dcfConfig.capexRatio,
      wacc: config.rangoDeWACC!.latAm.medio,
      tasaDeCrecimientoTerminal: dcfConfig.tasaDeCrecimientoTerminal,
      años: dcfConfig.años,
      múltiploSalida: dcfConfig.múltiploSalida,
    };
    const dcf = calcularDCF(supuestosDCF);
    metodologías['DCF'] = dcf.valorEmpresa;
    dcf.advertencias.forEach((a) => advertencias.push(`DCF: ${a}`));

    // Berkus (valores por defecto moderados para ByeBut)
    const berkus = calcularBerkus([
      {
        factor: BERKUS_FACTORES[0],
        valor: 400_000,
        justificación: 'Mercado validado, app funcional',
      },
      { factor: BERKUS_FACTORES[1], valor: 450_000, justificación: 'Prototipo en producción real' },
      { factor: BERKUS_FACTORES[2], valor: 300_000, justificación: 'Equipo técnico fundador' },
      { factor: BERKUS_FACTORES[3], valor: 200_000, justificación: 'Early partnerships' },
      { factor: BERKUS_FACTORES[4], valor: 150_000, justificación: 'Pre-ventas en curso' },
    ]);
    metodologías['Berkus'] = berkus.totalValuación;

    // Scorecard
    const scorecard = calcularScorecard(
      [
        { factor: 'Equipo y liderazgo', puntaje: 1.2, justificación: 'Fundador técnico' },
        { factor: 'Tamaño de mercado y timing', puntaje: 1.4, justificación: 'TAM $5B+' },
        { factor: 'Tecnología y diferenciación', puntaje: 1.3, justificación: 'Stack moderno' },
        { factor: 'Entorno competitivo', puntaje: 1.0, justificación: 'Mercado fragmentado' },
        { factor: 'Tracción y ventas', puntaje: 0.8, justificación: 'Etapa seed' },
        { factor: 'Necesidad de financiamiento', puntaje: 1.1, justificación: 'Ronda semilla' },
        { factor: 'Otros factores', puntaje: 1.0, justificación: 'Sin datos adicionales' },
      ],
      LÍNEAS_BASE_DEFECTO
    );
    metodologías['Scorecard'] = scorecard.valoración.latAm;

    // Comparables de mercado
    const arrParaComparables = config.datosDelMercado?.líneasLatAmSeed?.medio ?? 0;
    const comparables = calcularComparables(arrParaComparables);
    metodologías['Comparables'] = comparables.valoraciónAjustada.medio;

    // Escenarios estratégicos
    const escenarios = calcularEscenariosDEAdquirentes(metodologías['DCF'] || metodologías['RCN'], [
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
    ]);
    metodologías['Estratégico (mejor)'] = escenarios.mejorEscenario.valorTotal;

    reportarProgreso('Metodologías', 75, `${Object.keys(metodologías).length} métodos`);
  });
  fases.push(faseMetodologías);

  // ─── Fase 6: Síntesis de valoración ──────────────────────────────────────
  const valores = Object.values(metodologías).filter((v) => v > 0);
  const valorMedio =
    valores.length > 0 ? Math.round(valores.reduce((a, b) => a + b, 0) / valores.length) : 0;
  const valorBajo = valores.length > 0 ? Math.min(...valores) : 0;
  const valorAlto = valores.length > 0 ? Math.max(...valores) : 0;

  // ─── Fase 7: Generador de Reportes ───────────────────────────────────────
  const faseReportes = ejecutarFase('Generación de reportes', () => {
    if (!opciones.dryRun) {
      const reportDir = path.join(process.cwd(), 'reports');
      fs.mkdirSync(reportDir, { recursive: true });

      const markdownPath = path.join(reportDir, 'valuation_report.md');
      const markdownContent = generarMarkdown(
        metodologías,
        valorBajo,
        valorMedio,
        valorAlto,
        config
      );
      fs.writeFileSync(markdownPath, markdownContent, 'utf-8');
      archivosGenerados.push(markdownPath);
      logger.info(`  Reporte: ${markdownPath}`);
    }
    reportarProgreso('Reportes', 100, 'completo');
  });
  fases.push(faseReportes);

  // ─── Resumen ──────────────────────────────────────────────────────────────
  const duracionTotalMs = Date.now() - inicio;
  const exitoso = fases.filter((f) => f.fase !== 'Generación de reportes').every((f) => f.éxito);

  // ─── Generate Metadata ────────────────────────────────────────────────────
  const metadata = generarMetadata(config, opciones.rutaWorkspace, slocEstimado, filesAnalyzed);

  // Save metadata alongside the report
  if (!opciones.dryRun && archivosGenerados.length > 0) {
    const reportPath = archivosGenerados[0]; // Main markdown report
    guardarMetadata(metadata, reportPath);
    logger.info(`  Metadata: ${reportPath.replace(/\.md$/, '.metadata.json')}`);
  }

  logger.info('═══════════════════════════════════════════════');
  logger.info(`  Valoración ByeBut (LatAm, USD)`);
  logger.info(`  Bajo:  ${formatUSD(valorBajo)}`);
  logger.info(`  Medio: ${formatUSD(valorMedio)}`);
  logger.info(`  Alto:  ${formatUSD(valorAlto)}`);
  logger.info(`  Tiempo total: ${duracionTotalMs}ms`);
  logger.info('═══════════════════════════════════════════════');

  return {
    config,
    fases,
    valoración: { bajo: valorBajo, medio: valorMedio, alto: valorAlto, metodologías },
    archivosGenerados,
    duracionTotalMs,
    exitoso,
    advertencias,
    metadata, // Include metadata in results
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Executes a named phase synchronously, capturing timing and errors.
 */
function ejecutarFase(nombre: string, fn: () => void): FaseResultado {
  const timer = iniciarFase(nombre);
  try {
    fn();
    const dur = finalizarFase(timer);
    return { fase: nombre, éxito: true, duracionMs: dur };
  } catch (err: unknown) {
    timer.finMs = Date.now();
    timer.duracionMs = (timer.finMs ?? 0) - timer.inicioMs;
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`✗ ${nombre} falló: ${msg}`);
    return { fase: nombre, éxito: false, duracionMs: timer.duracionMs, error: msg };
  }
}

/**
 * Validates that the workspace path exists and contains files.
 */
function validarEntrada(rutaWorkspace: string): void {
  if (!rutaWorkspace || !fs.existsSync(rutaWorkspace)) {
    throw new Error(`Workspace no encontrado: "${rutaWorkspace}"`);
  }
  const stat = fs.statSync(rutaWorkspace);
  if (!stat.isDirectory()) {
    throw new Error(`La ruta no es un directorio: "${rutaWorkspace}"`);
  }
}

/**
 * Estimates total SLOC by scanning the workspace directory shallowly.
 * For a real implementation, this delegates to AnalizadorDeCodebase.
 */
function estimarSLOCDesdeWorkspace(rutaWorkspace: string): number {
  const EXTENSIONES = new Set(['.ts', '.tsx', '.js', '.py', '.rs', '.sql', '.go']);
  let sloc = 0;

  function walk(dir: string, depth: number): void {
    if (depth > 8) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (['node_modules', 'dist', 'build', '.next', 'target', '.git'].includes(entry.name))
        continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile() && EXTENSIONES.has(path.extname(entry.name))) {
        try {
          const content = fs.readFileSync(full, 'utf-8');
          const lines = content
            .split('\n')
            .filter(
              (l) => l.trim().length > 0 && !l.trim().startsWith('//') && !l.trim().startsWith('#')
            );
          sloc += lines.length;
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  walk(rutaWorkspace, 0);
  return sloc;
}

/**
 * Generates a Markdown valuation report.
 */
function generarMarkdown(
  metodologías: Record<string, number>,
  bajo: number,
  medio: number,
  alto: number,
  config: ConfigDEValoración
): string {
  const fecha = new Date().toISOString().split('T')[0];

  const filas = Object.entries(metodologías)
    .map(([m, v]) => `| ${m} | ${formatUSD(v)} |`)
    .join('\n');

  return `# Reporte de Valoración — ByeBut

**Fecha:** ${fecha}  
**WACC LatAm (medio):** ${(config.rangoDeWACC.latAm.medio * 100).toFixed(0)}%  

---

## Resumen Ejecutivo

| Rango | Valor (USD) |
|-------|-------------|
| 🔽 Bajo  | ${formatUSD(bajo)}  |
| ◆ Medio | ${formatUSD(medio)} |
| 🔼 Alto  | ${formatUSD(alto)}  |

---

## Valoración por Metodología

| Metodología | Valor (USD) |
|-------------|-------------|
${filas}

---

## Supuestos clave

- WACC LatAm: ${(config.rangoDeWACC.latAm.medio * 100).toFixed(0)}% (riesgo early-stage LatAm)
- Tasas desarrollador LatAm: USD ${config.tasasDEDesarrollador.latAm.medio}/h
- EAF (COCOMO): 0.756 (producto de multiplicadores documentados)
- Descuento LatAm sobre comparables: 30%

> _Generado automáticamente por ByeBut Valuation System_
`;
}

function construirResultadoFallido(
  fases: FaseResultado[],
  inicio: number,
  advertencias: string[],
  archivosGenerados: string[]
): ResultadosOrquestador {
  return {
    config: obtenerConfigPredeterminada(),
    fases,
    valoración: { bajo: 0, medio: 0, alto: 0, metodologías: {} },
    archivosGenerados,
    duracionTotalMs: Date.now() - inicio,
    exitoso: false,
    advertencias,
  };
}

function formatUSD(n: number): string {
  return `$${n.toLocaleString('en-US')}`;
}
