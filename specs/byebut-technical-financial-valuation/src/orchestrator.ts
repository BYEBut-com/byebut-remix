/**
 * Orchestrator — Pipeline Principal del Sistema de Valoración
 *
 * Coordina los componentes del sistema en secuencia:
 *   1. Configuración        (cargar + validar YAML)
 *   2. Scanner              (WorkspaceScanner: SLOC, conteos funcionales, deuda)
 *   3. Analizador           (Function Points IFPUG + atribución de código)
 *   4. Calculador de Costos (COCOMO II + RCN + CostConverter + deuda CAST)
 *   5. Motor de Metodologías (RCN, RCNLD, DCF, Berkus, Scorecard, Comparables, Adquirentes)
 *   6. Generador de Reportes (GeneradorDeReportes markdown + supuestos de atribución)
 *
 * Todos los errores se capturan y loguean. Si una fase no crítica falla
 * el pipeline continúa con datos parciales y marca la fase como degradada.
 */

import * as path from 'path';
import * as fs from 'fs';
import { logger, iniciarFase, finalizarFase, reportarProgreso } from './utils/logger';
import { obtenerConfigPredeterminada } from './config/schema';
import { cargarConfiguración } from './config/loader';
import type { ConfigDEValoración } from './config/schema';
import { escanearWorkspace, type ResultadosDelWorkspace } from './components/WorkspaceScanner';
import { calcularDCF } from './components/Methodologies/DCF';
import { calcularCOCOMOII } from './components/COCOMOCalculator';
import { calcularRCN } from './components/RCNCalculator';
import { convertirEsfuerzoACosto } from './components/CostConverter';
import {
  estimarFunctionPointsDesdeAnalisis,
  fpACosto,
  validarConsistenciaFunctionPoints,
} from './components/FunctionPointsCalculator';
import { cuantificarDeudaTécnica } from './components/CuantificadorDeDeudaTécnica';
import {
  analizarEstiloDeCódigo,
  analizarMetadatosGit,
  normalizarAtribución,
} from './components/AttributionAnalyzer';
import { agregarAtribuciónPorMódulo } from './components/AggregatorDeAtribución';
import { documentarSupuestos } from './components/DocumentadorDeSupuestosDeAtribución';
import {
  generarReporteMarkdown,
  type ResultadosValuación,
  type SupuestoDocumentado,
} from './components/GeneradorDeReportes';
import type { ReporteDeValidación } from './types/valuation';
import type { InfoDelArchivo } from './types/scanner';
import type { AtribuciónEstimada } from './types/attribution';
import { generarMetadata, guardarMetadata } from './utils/reportMetadata';
import {
  calcularBerkus,
  calcularScorecard,
  calcularComparables,
  calcularEscenariosDEAdquirentes,
  type BerkusFactor,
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
  /** Máximo de archivos para git-blame en atribución (default 25) */
  maxGitBlame?: number;
}

export interface FaseResultado {
  fase: string;
  éxito: boolean;
  duracionMs: number;
  error?: string;
}

/** Métricas del análisis de código (disponibles en JSON para consumidores) */
export interface AnalisisDelWorkspace {
  totalSLOC: number;
  totalArchivos: number;
  slocPorLenguaje: Record<string, number>;
  slocPorModulo: Record<string, number>;
  conteosFuncionales: ResultadosDelWorkspace['conteos'];
  functionPoints: {
    fpSinAjustar: number;
    horasImplementación: { bajo: number; medio: number; alto: number };
    advertencias: string[];
  } | null;
  deudaTecnica: {
    problemas: number;
    costoUsd: number;
    días: number;
    porSeveridad: Record<string, number>;
  } | null;
  atribución: {
    porcentajeFundador: number;
    porcentajeIA: number;
    porcentajeScaffolding: number;
    archivosAnalizados: number;
    confianzaAlta: number;
    confianzaBaja: number;
  } | null;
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
  /** Métricas detalladas del análisis (SLOC, FP, deuda, atribución) */
  analisis?: AnalisisDelWorkspace;
  /** Detalle de costos por región */
  costos?: {
    rcn: { bajo: number; medio: number; alto: number };
    rcnld: { bajo: number; medio: number; alto: number };
    regiones: Record<string, { bajo: number; medio: number; alto: number }>;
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

export async function ejecutarValoración(
  opciones: OpcionesDeOrquestador
): Promise<ResultadosOrquestador> {
  const inicio = Date.now();
  const fases: FaseResultado[] = [];
  const advertencias: string[] = [];
  const archivosGenerados: string[] = [];
  let analisis: AnalisisDelWorkspace | undefined;
  let costosDetalle: ResultadosOrquestador['costos'];

  logger.info('═══════════════════════════════════════════════');
  logger.info('  Sistema de Valoración Técnico-Financiera');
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
  reportarProgreso('Configuración', 10, 'completa');

  // ─── Fase 2: Scanner real ─────────────────────────────────────────────────
  let scan: ResultadosDelWorkspace | null = null;
  const faseScan = ejecutarFase('Scanner de workspace', () => {
    scan = escanearWorkspace(opciones.rutaWorkspace);
    logger.info(`  Archivos: ${scan.totalArchivos} · SLOC: ${scan.totalSLOC.toLocaleString()}`);
    logger.info(
      `  Módulos: ${Object.keys(scan.slocPorModulo).length} · Endpoints: ${scan.conteos.endpointsTotal} · Tablas: ${scan.conteos.tablasBaseDatos}`
    );
    reportarProgreso('Scanner', 30, `${scan.totalSLOC.toLocaleString()} líneas`);
  });
  fases.push(faseScan);

  if (!scan) {
    advertencias.push('Scanner falló — análisis sin métricas de código');
  }
  const scanFinal = scan as ResultadosDelWorkspace | null;
  const slocTotal = scanFinal?.totalSLOC ?? 0;
  const filesAnalyzed = scanFinal?.totalArchivos ?? 0;

  // ─── Fase 3: Análisis (Function Points + atribución + deuda) ──────────────
  let fpResult: ReturnType<typeof estimarFunctionPointsDesdeAnalisis> | null = null;
  let fpCostoLatAm: { bajo: number; medio: number; alto: number } | null = null;
  let deudaAnalisis: ReturnType<typeof cuantificarDeudaTécnica> | null = null;
  let atribuciónResumen: ReturnType<typeof agregarAtribuciónPorMódulo> | null = null;
  let supuestosReporte: ReturnType<typeof documentarSupuestos> | null = null;

  const faseAnálisis = ejecutarFase('Análisis de codebase', () => {
    if (!scan) return;

    // Function Points IFPUG desde conteos reales
    try {
      fpResult = estimarFunctionPointsDesdeAnalisis({
        endpointsPost: scan.conteos.endpointsPost + scan.conteos.endpointsPatch,
        endpointsPut: scan.conteos.endpointsPut,
        endpointsDelete: scan.conteos.endpointsDelete,
        endpointsGet: scan.conteos.endpointsGet,
        tablasBaseDatos: scan.conteos.tablasBaseDatos,
        serviciosExternos: scan.conteos.serviciosExternos,
        pantallasInputComplejas: scan.conteos.pantallasInput,
        reportesExportacion: scan.conteos.reportesExportacion,
      });
      const consistencia = validarConsistenciaFunctionPoints(fpResult.fpSinAjustar, slocTotal);
      consistencia.advertencias.forEach((a) => advertencias.push(`FP: ${a}`));
      const tasas = {
        latAmPorHora: config.tasasDEDesarrollador.latAm.medio,
        usPorHora: config.tasasDEDesarrollador.us.medio,
        euPorHora: config.tasasDEDesarrollador.eu.medio,
      };
      fpCostoLatAm = fpACosto(fpResult, tasas).costoLatAm;
      logger.info(`  Function Points: ${fpResult.fpSinAjustar} UFP`);
    } catch (err) {
      advertencias.push(`Function Points falló: ${err instanceof Error ? err.message : err}`);
    }

    // Deuda técnica (metodología CAST)
    if (scan.problemasDeuda.length > 0) {
      try {
        deudaAnalisis = cuantificarDeudaTécnica(scan.problemasDeuda, slocTotal, config, 'latAm');
        logger.info(
          `  Deuda técnica: ${deudaAnalisis.problemas.length} problemas · USD ${Math.round(deudaAnalisis.costo).toLocaleString()}`
        );
      } catch (err) {
        advertencias.push(`Deuda técnica falló: ${err instanceof Error ? err.message : err}`);
      }
    }

    // Atribución de código (muestra estratificada)
    try {
      const { resumen, lote } = analizarAtribución(
        scan,
        opciones.rutaWorkspace,
        config,
        opciones.maxGitBlame ?? 25
      );
      atribuciónResumen = resumen;
      if (resumen.totalSLOCGlobal > 0) {
        logger.info(
          `  Atribución: ${resumen.porcentajeFundadorGlobal.toFixed(0)}% fundador · ${resumen.porcentajeAsistidoPorIAGlobal.toFixed(0)}% IA · ${resumen.porcentajeScaffoldingGlobal.toFixed(0)}% scaffolding`
        );
      }
      supuestosReporte = documentarSupuestos(lote);
    } catch (err) {
      advertencias.push(`Atribución falló: ${err instanceof Error ? err.message : err}`);
    }

    reportarProgreso('Análisis', 50, 'métricas calculadas');
  });
  fases.push(faseAnálisis);

  // ─── Fase 4: Calculador de Costos (COCOMO II + RCN + CostConverter) ────────
  let costoBase = 0;
  let estimacionCOCOMO: ReturnType<typeof calcularCOCOMOII> | null = null;
  let rcn: ReturnType<typeof calcularRCN> | null = null;
  let costosRegiones: Record<string, { bajo: number; medio: number; alto: number }> = {};

  const faseCostos = ejecutarFase('Cálculo de costos (COCOMO II + RCN)', () => {
    const nombreProyecto = detectarNombreProyecto(opciones.rutaWorkspace);
    estimacionCOCOMO = calcularCOCOMOII(
      slocTotal,
      { sloc: slocTotal, módulo: nombreProyecto },
      config
    );

    // CostConverter: person-months → costos por región (rango completo)
    const esfuerzo = {
      bajo: estimacionCOCOMO.personMesesBajo,
      medio: estimacionCOCOMO.personMesesCentral,
      alto: estimacionCOCOMO.personMesesAlto,
    };
    const tasasRegiones = {
      latAmPorHora: config.tasasDEDesarrollador.latAm.medio,
      usPorHora: config.tasasDEDesarrollador.us.medio,
      euPorHora: config.tasasDEDesarrollador.eu.medio,
      eurAUsd: 1.1,
    };
    const rangosTasas = {
      latAm: config.tasasDEDesarrollador.latAm,
      us: config.tasasDEDesarrollador.us,
      eu: config.tasasDEDesarrollador.eu,
    };
    const estimacionesCosto = convertirEsfuerzoACosto(esfuerzo, tasasRegiones, rangosTasas);
    costoBase = Math.round(estimacionesCosto.costoLatAm.medio);
    costosRegiones = {
      latAm: estimacionesCosto.costoLatAm,
      us: estimacionesCosto.costoUS,
      eu: estimacionesCosto.costoEU,
    };

    // RCN: rangos completos por región desde la misma estimación COCOMO
    rcn = calcularRCN(estimacionCOCOMO, tasasRegiones, slocTotal);

    logger.info(`  Person-months (central): ${estimacionCOCOMO.personMesesCentral.toFixed(1)}`);
    logger.info(
      `  Costo base LatAm: USD ${costoBase.toLocaleString()} · RCN rango: USD ${rcn.costoLatAm.bajo.toLocaleString()}–${rcn.costoLatAm.alto.toLocaleString()}`
    );
    reportarProgreso('Costos', 65, `USD ${costoBase.toLocaleString()}`);
  });
  fases.push(faseCostos);

  // ─── Fase 5: Motor de Metodologías ───────────────────────────────────────
  const metodologías: Record<string, number> = {};
  let dcfResult: ReturnType<typeof calcularDCF> | null = null;
  let berkusResult: ReturnType<typeof calcularBerkus> | null = null;
  let scorecardResult: ReturnType<typeof calcularScorecard> | null = null;
  let comparablesResult: ReturnType<typeof calcularComparables> | null = null;
  let escenariosResult: ReturnType<typeof calcularEscenariosDEAdquirentes> | null = null;

  const faseMetodologías = ejecutarFase('Motor de metodologías', () => {
    const negocio =
      config.businessAssumptions ?? obtenerConfigPredeterminada().businessAssumptions!;

    // RCN — costo de reposición nuevo (rango por región)
    if (rcn) {
      metodologías['RCN'] = rcn.costoLatAm.medio;
    } else {
      metodologías['RCN'] = costoBase;
    }

    // RCNLD — RCN menos deuda técnica medida y obsolescencia
    const tasaObsolescencia = config.tasasDEObsolescencia?.medio ?? 0.2;
    const costoDeuda = deudaAnalisis?.costo ?? 0;
    const rcnBase = rcn?.costoLatAm ?? {
      bajo: costoBase * 0.75,
      medio: costoBase,
      alto: costoBase * 1.33,
    };
    const rcnldRango = {
      bajo: Math.max(0, rcnBase.bajo - costoDeuda - rcnBase.bajo * tasaObsolescencia),
      medio: Math.max(0, rcnBase.medio - costoDeuda - rcnBase.medio * tasaObsolescencia),
      alto: Math.max(0, rcnBase.alto - costoDeuda - rcnBase.alto * tasaObsolescencia),
    };
    metodologías['RCNLD'] = Math.round(rcnldRango.medio);
    costosDetalle = {
      rcn: { bajo: rcnBase.bajo, medio: rcnBase.medio, alto: rcnBase.alto },
      rcnld: rcnldRango,
      regiones: costosRegiones,
    };

    // DCF — crecimientoDERevenue son multiplicadores anuales; el motor espera tasas
    if (config.dcfAssumptions && config.rangoDeWACC) {
      const dcfConfig = config.dcfAssumptions;
      const mitad = Math.ceil(dcfConfig.años / 2);
      const tasas = dcfConfig.crecimientoDERevenue.map((m) => m - 1);
      const prom = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
      const supuestosDCF = {
        arrActual: dcfConfig.arrInicial,
        tasaDeCrecimientoAlta: prom(tasas.slice(0, mitad)),
        tasaDeCrecimientoBaja: prom(tasas.slice(mitad)),
        margenEbitda: dcfConfig.margenEbitda,
        capexComoFracciónDeIngresos: dcfConfig.capexRatio,
        wacc: config.rangoDeWACC.latAm.medio,
        tasaDeCrecimientoTerminal: dcfConfig.tasaDeCrecimientoTerminal,
        años: dcfConfig.años,
        múltiploSalida: dcfConfig.múltiploSalida,
      };
      dcfResult = calcularDCF(supuestosDCF);
      metodologías['DCF'] = dcfResult.valorEmpresa;
      dcfResult.advertencias.forEach((a) => advertencias.push(`DCF: ${a}`));
    } else {
      advertencias.push('DCF omitido: falta dcfAssumptions o rangoDeWACC en config');
    }

    // Berkus — inputs desde config.businessAssumptions
    berkusResult = calcularBerkus(
      negocio.berkus.map((e) => ({
        factor: e.factor as BerkusFactor,
        valor: e.valor,
        justificación: e.justificación,
      }))
    );
    metodologías['Berkus'] = berkusResult.totalValuación;

    // Scorecard — inputs desde config.businessAssumptions
    scorecardResult = calcularScorecard(negocio.scorecard.entradas, negocio.scorecard.lineasBase);
    metodologías['Scorecard'] = scorecardResult.valoración.latAm;

    // Comparables — ARR real si está configurado; si no, línea base seed
    const arrComparables =
      negocio.comparables.arr ?? config.datosDelMercado?.líneasLatAmSeed?.medio ?? 0;
    if (arrComparables > 0) {
      comparablesResult = calcularComparables(
        arrComparables,
        undefined,
        negocio.comparables.descuentoLatAm
      );
      metodologías['Comparables'] = comparablesResult.valoraciónAjustada.medio;
    } else {
      advertencias.push(
        'Comparables omitido: ARR = 0 (configurar businessAssumptions.comparables.arr)'
      );
    }

    // Function Points como metodología cruzada de esfuerzo→costo
    if (fpCostoLatAm) {
      metodologías['FunctionPoints'] = Math.round(fpCostoLatAm.medio);
    }

    // Escenarios de adquirentes — sobre el DCF si existe; si no, sobre RCN
    const baseAdquirentes = metodologías['DCF'] || metodologías['RCN'];
    if (negocio.adquirentes.length > 0 && baseAdquirentes > 0) {
      escenariosResult = calcularEscenariosDEAdquirentes(baseAdquirentes, negocio.adquirentes);
      metodologías['Estratégico (mejor)'] = escenariosResult.mejorEscenario.valorTotal;
    }

    reportarProgreso('Metodologías', 80, `${Object.keys(metodologías).length} métodos`);
  });
  fases.push(faseMetodologías);

  // ─── Validación cruzada de metodologías ──────────────────────────────────
  const validación = construirValidación(metodologías);

  // ─── Fase 6: Síntesis de valoración ──────────────────────────────────────
  const valores = Object.values(metodologías).filter((v) => v > 0);
  const valorMedio =
    valores.length > 0 ? Math.round(valores.reduce((a, b) => a + b, 0) / valores.length) : 0;
  const valorBajo = valores.length > 0 ? Math.min(...valores) : 0;
  const valorAlto = valores.length > 0 ? Math.max(...valores) : 0;

  // ─── Métricas de análisis para el resultado (antes de reportes, que las serializa) ──
  analisis = construirAnalisis(
    scan,
    slocTotal,
    filesAnalyzed,
    fpResult,
    deudaAnalisis,
    atribuciónResumen,
    supuestosReporte
  );

  // ─── Fase 7: Generador de Reportes ───────────────────────────────────────
  const faseReportes = ejecutarFase('Generación de reportes', () => {
    if (!opciones.dryRun && !(rcn && dcfResult && berkusResult && scorecardResult)) {
      advertencias.push('Reportes omitidos: faltan resultados de RCN, DCF, Berkus o Scorecard');
    }
    if (!opciones.dryRun && rcn && dcfResult && berkusResult && scorecardResult) {
      const reportDir = path.join(process.cwd(), 'reports');
      fs.mkdirSync(reportDir, { recursive: true });

      const supuestos = construirSupuestos(config, scan);
      const resultados: ResultadosValuación = {
        rcn,
        rcnld: {
          rcn,
          costoDEDeudaTécnica: deudaAnalisis?.costo ?? 0,
          tasaDeObsolescencia: config.tasasDEObsolescencia?.medio ?? 0.2,
          montoDeObsolescencia: rcn.costoLatAm.medio * (config.tasasDEObsolescencia?.medio ?? 0.2),
          rcnld: costosDetalle?.rcnld ?? { bajo: 0, medio: 0, alto: 0 },
        },
        dcf: dcfResult!,
        berkus: berkusResult!,
        scorecard: scorecardResult!,
        comparables: comparablesResult ?? {
          arrActual: 0,
          comparables: [],
          múltiploMediano: 0,
          múltiploP25: 0,
          múltiploP75: 0,
          valoraciónMediana: 0,
          valoraciónRango: { bajo: 0, medio: 0, alto: 0 },
          descuentoLatAm: 0,
          valoraciónAjustada: { bajo: 0, medio: 0, alto: 0 },
        },
        adquirentes: escenariosResult ?? {
          valorBase: 0,
          escenarios: [],
          mejorEscenario: {
            perfil: '',
            tipoAdquirente: 'Other',
            primaEstrategica: 0,
            valorSinergia: 0,
            valorTotal: 0,
            justificación: '',
          },
          peorEscenario: {
            perfil: '',
            tipoAdquirente: 'Other',
            primaEstrategica: 0,
            valorSinergia: 0,
            valorTotal: 0,
            justificación: '',
          },
          rangoDeValor: { bajo: 0, medio: 0, alto: 0 },
        },
        validación,
        fechaGeneración: new Date(),
      };

      const markdown = generarReporteMarkdown(resultados, supuestos, {
        moneda: 'USD',
        idioma: 'es',
        incluirGráficos: false,
        precisión: 0,
      });
      const markdownPath = path.join(reportDir, 'valuation_report.md');
      fs.writeFileSync(markdownPath, markdown, 'utf-8');
      archivosGenerados.push(markdownPath);
      logger.info(`  Reporte: ${markdownPath}`);

      // Documento de supuestos de atribución (si hubo análisis)
      if (supuestosReporte && supuestosReporte.archivosAnalizados > 0) {
        const attrPath = path.join(reportDir, 'attribution_assumptions.md');
        fs.writeFileSync(attrPath, supuestosReporte.documentoDeSupuestos, 'utf-8');
        archivosGenerados.push(attrPath);
      }

      // Resumen JSON machine-readable
      const jsonPath = path.join(reportDir, 'valuation_detail.json');
      fs.writeFileSync(
        jsonPath,
        JSON.stringify(
          {
            generadoEn: new Date().toISOString(),
            workspace: opciones.rutaWorkspace,
            analisis,
            costos: costosDetalle,
            metodologías,
            validación,
            archivosGenerados: archivosGenerados.map((f) => path.basename(f)),
          },
          null,
          2
        ),
        'utf-8'
      );
      archivosGenerados.push(jsonPath);
    }
    reportarProgreso('Reportes', 100, 'completo');
  });
  fases.push(faseReportes);

  // ─── Resumen ──────────────────────────────────────────────────────────────
  const duracionTotalMs = Date.now() - inicio;
  const exitoso = fases.filter((f) => f.fase !== 'Generación de reportes').every((f) => f.éxito);

  const metadata = generarMetadata(config, opciones.rutaWorkspace, slocTotal, filesAnalyzed);

  if (!opciones.dryRun && archivosGenerados.length > 0) {
    const reportPath = archivosGenerados[0];
    guardarMetadata(metadata, reportPath);
    logger.info(`  Metadata: ${reportPath.replace(/\.md$/, '.metadata.json')}`);
  }

  logger.info('═══════════════════════════════════════════════');
  logger.info('  Valoración (USD)');
  logger.info(`  Bajo:  ${formatUSD(valorBajo)}`);
  logger.info(`  Medio: ${formatUSD(valorMedio)}`);
  logger.info(`  Alto:  ${formatUSD(valorAlto)}`);
  logger.info(`  Tiempo total: ${duracionTotalMs}ms`);
  logger.info('═══════════════════════════════════════════════');

  return {
    config,
    fases,
    valoración: { bajo: valorBajo, medio: valorMedio, alto: valorAlto, metodologías },
    analisis,
    costos: costosDetalle,
    archivosGenerados,
    duracionTotalMs,
    exitoso,
    advertencias,
    metadata,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

function validarEntrada(rutaWorkspace: string): void {
  if (!rutaWorkspace || !fs.existsSync(rutaWorkspace)) {
    throw new Error(`Workspace no encontrado: "${rutaWorkspace}"`);
  }
  const stat = fs.statSync(rutaWorkspace);
  if (!stat.isDirectory()) {
    throw new Error(`La ruta no es un directorio: "${rutaWorkspace}"`);
  }
}

function detectarNombreProyecto(rutaWorkspace: string): string {
  try {
    const pkgPath = path.join(rutaWorkspace, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      if (pkg.name) return String(pkg.name);
    }
  } catch {
    // ignore
  }
  return path.basename(rutaWorkspace) || 'Proyecto';
}

/**
 * Análisis de atribución sobre la muestra estratificada del scanner.
 * Prioridad: override manual (config) > git blame (si repo git, top N) > estilo.
 */
function analizarAtribución(
  scan: ResultadosDelWorkspace,
  workspaceRoot: string,
  config: ConfigDEValoración,
  maxGitBlame: number
): { resumen: ReturnType<typeof agregarAtribuciónPorMódulo>; lote: InfoDelArchivo[] } {
  const manual = new Map<string, AtribuciónEstimada>();
  for (const m of config.attributions?.manual ?? []) {
    manual.set(m.archivo.replace(/\\/g, '/'), {
      códigoDeFundador: m.códigoDeFundador,
      códigoAsistidoPorIA: m.códigoAsistidoPorIA,
      códigoDeScaffolding: m.códigoDeScaffolding,
    });
  }

  const archivosConAtribución: InfoDelArchivo[] = [];
  const ordenados = [...scan.muestraAtribución].sort((a, b) => (b.sloc ?? 0) - (a.sloc ?? 0));

  ordenados.forEach((archivo, idx) => {
    const rutaNorm = archivo.ruta.replace(/\\/g, '/');
    let atribución: AtribuciónEstimada | undefined;

    // 1. Override manual (match exacto o por sufijo)
    for (const [patrón, atr] of manual) {
      if (rutaNorm === patrón || rutaNorm.endsWith(patrón) || patrón.endsWith(rutaNorm)) {
        atribución = atr;
        break;
      }
    }

    // 2. Git blame (solo top N archivos, es costoso)
    if (!atribución && scan.tieneGit && idx < maxGitBlame) {
      try {
        atribución = normalizarAtribución(analizarMetadatosGit(path.join(workspaceRoot, rutaNorm)));
      } catch {
        atribución = undefined;
      }
    }

    // 3. Estilo de código
    if (!atribución && archivo.contenido) {
      try {
        atribución = normalizarAtribución(
          analizarEstiloDeCódigo(archivo.contenido, archivo.lenguaje)
        );
      } catch {
        atribución = undefined;
      }
    }

    // 4. Default equilibrado
    atribución ??= { códigoDeFundador: 40, códigoAsistidoPorIA: 35, códigoDeScaffolding: 25 };

    archivosConAtribución.push({ ...archivo, atribución });
  });

  return {
    resumen: agregarAtribuciónPorMódulo(archivosConAtribución),
    lote: archivosConAtribución,
  };
}

function construirAnalisis(
  scan: ResultadosDelWorkspace | null,
  slocTotal: number,
  filesAnalyzed: number,
  fpResult: ReturnType<typeof estimarFunctionPointsDesdeAnalisis> | null,
  deudaAnalisis: ReturnType<typeof cuantificarDeudaTécnica> | null,
  atribuciónResumen: ReturnType<typeof agregarAtribuciónPorMódulo> | null,
  supuestosReporte: ReturnType<typeof documentarSupuestos> | null
): AnalisisDelWorkspace {
  return {
    totalSLOC: slocTotal,
    totalArchivos: filesAnalyzed,
    slocPorLenguaje: scan?.slocPorLenguaje ?? {},
    slocPorModulo: scan?.slocPorModulo ?? {},
    conteosFuncionales: scan?.conteos ?? {
      endpointsGet: 0,
      endpointsPost: 0,
      endpointsPut: 0,
      endpointsDelete: 0,
      endpointsPatch: 0,
      endpointsTotal: 0,
      tablasBaseDatos: 0,
      serviciosExternos: 0,
      pantallasInput: 0,
      reportesExportacion: 0,
    },
    functionPoints: fpResult
      ? {
          fpSinAjustar: fpResult.fpSinAjustar,
          horasImplementación: fpResult.horasImplementación,
          advertencias: validarConsistenciaFunctionPoints(fpResult.fpSinAjustar, slocTotal)
            .advertencias,
        }
      : null,
    deudaTecnica: deudaAnalisis
      ? {
          problemas: deudaAnalisis.problemas.length,
          costoUsd: Math.round(deudaAnalisis.costo),
          días: Math.round(deudaAnalisis.días * 10) / 10,
          porSeveridad: deudaAnalisis.estadísticas,
        }
      : null,
    atribución: atribuciónResumen
      ? {
          porcentajeFundador: atribuciónResumen.porcentajeFundadorGlobal,
          porcentajeIA: atribuciónResumen.porcentajeAsistidoPorIAGlobal,
          porcentajeScaffolding: atribuciónResumen.porcentajeScaffoldingGlobal,
          archivosAnalizados: atribuciónResumen.archivosAnalizados,
          confianzaAlta: supuestosReporte?.archivosConAltaConfianza ?? 0,
          confianzaBaja: supuestosReporte?.archivosConBajaConfianza ?? 0,
        }
      : null,
  };
}

function construirValidación(metodologías: Record<string, number>): ReporteDeValidación {
  const entradas = Object.entries(metodologías).filter(([, v]) => v > 0);
  if (entradas.length === 0) {
    return {
      consistente: false,
      alertas: [],
      mediana: 0,
      rango: { bajo: 0, medio: 0, alto: 0 },
      outliers: [],
    };
  }
  const valores = entradas.map(([, v]) => v).sort((a, b) => a - b);
  const mediana = valores[Math.floor(valores.length / 2)];
  const alertas: ReporteDeValidación['alertas'] = [];
  const outliers: string[] = [];

  for (const [nombre, valor] of entradas) {
    if (mediana > 0 && (valor > mediana * 3 || valor < mediana / 3)) {
      outliers.push(nombre);
      alertas.push({
        severidad: 'advertencia',
        metodología: nombre,
        mensaje: `Valor ${formatUSD(valor)} difiere >3x de la mediana ${formatUSD(mediana)}`,
      });
    }
  }
  if (outliers.length > 0) {
    alertas.push({
      severidad: 'info',
      metodología: 'global',
      mensaje: `${outliers.length} metodologías fuera de rango — revisar supuestos`,
    });
  }

  return {
    consistente: outliers.length === 0,
    alertas,
    mediana,
    rango: { bajo: valores[0], medio: mediana, alto: valores[valores.length - 1] },
    outliers,
  };
}

function construirSupuestos(
  config: ConfigDEValoración,
  scan: ResultadosDelWorkspace | null
): SupuestoDocumentado[] {
  const supuestos: SupuestoDocumentado[] = [
    {
      parámetro: 'WACC LatAm (medio)',
      valor:
        config.rangoDeWACC != null
          ? `${(config.rangoDeWACC.latAm.medio * 100).toFixed(0)}%`
          : 'n/d',
      fuente: 'config/valuation_config.yaml',
      confianza: 'media',
      descripción: 'Costo promedio ponderado del capital para SaaS early-stage LatAm',
    },
    {
      parámetro: 'Tasa desarrollador LatAm',
      valor: `USD ${config.tasasDEDesarrollador.latAm.medio}/h`,
      fuente: 'config/valuation_config.yaml',
      confianza: 'alta',
      descripción: 'Tarifa cargada para desarrollo con asistencia IA',
    },
    {
      parámetro: 'EAF (COCOMO)',
      valor: '0.756',
      fuente: 'COCOMO II drivers',
      confianza: 'media',
      descripción: 'Factor de ajuste de esfuerzo final',
    },
    {
      parámetro: 'SLOC total medido',
      valor: scan?.totalSLOC ?? 'n/d',
      fuente: 'WorkspaceScanner (disco)',
      confianza: 'alta',
      descripción: 'Líneas de código fuente no comentadas',
    },
    {
      parámetro: 'Endpoints detectados',
      valor: scan?.conteos.endpointsTotal ?? 'n/d',
      fuente: 'WorkspaceScanner (regex router/app)',
      confianza: 'media',
      descripción: 'Rutas HTTP estimadas en código',
    },
    {
      parámetro: 'Tablas de base de datos',
      valor: scan?.conteos.tablasBaseDatos ?? 'n/d',
      fuente: 'WorkspaceScanner (CREATE TABLE en SQL)',
      confianza: 'alta',
      descripción: 'Tablas definidas en migraciones/schema',
    },
    {
      parámetro: 'Problemas de deuda técnica',
      valor: scan?.problemasDeuda.length ?? 'n/d',
      fuente: 'WorkspaceScanner (heurísticas TODO/deprecated/seguridad)',
      confianza: 'media',
      descripción: 'Marcadores automáticos — subestima deuda real',
    },
    {
      parámetro: 'ARR para comparables',
      valor:
        config.businessAssumptions?.comparables?.arr ??
        config.datosDelMercado?.líneasLatAmSeed?.medio ??
        0,
      fuente: 'businessAssumptions.comparables.arr o datosDelMercado',
      confianza: 'baja',
      descripción: 'ARR usado en múltiplos SaaS — verificar con datos reales',
    },
  ];
  return supuestos;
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
