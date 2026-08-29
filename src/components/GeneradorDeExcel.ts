/**
 * TASK 7.3: Generador de Excel (Workbook Multisolapa)
 *
 * Implementa exportación de resultados de valoración a formato Excel
 * con múltiples solapas (sheets) formateadas profesionalmente.
 *
 * Solapas incluidas:
 * 1. Resumen Ejecutivo
 * 2. Métricas de Código
 * 3. Costos de Módulo
 * 4. Deuda Técnica
 * 5. Infraestructura
 * 6. Activos de IP
 * 7. Comparables
 * 8. DCF
 * 9. Métodos VC (Berkus/Scorecard)
 * 10. Escenarios Estratégicos
 */

/**
 * Interface para resultados completos que se exportarán a Excel
 */
export interface ResultadosCompletos {
  /** Resumen ejecutivo de valoración */
  resumenEjecutivo?: {
    nombreEmpresa: string;
    fechaDeValoración: string;
    rangoDeValoración: {
      bajo: number;
      medio: number;
      alto: number;
    };
    supuetosClave: Array<{ nombre: string; valor: string }>;
    riesgosAIdentificar: string[];
  };

  /** Métricas de análisis de código */
  métricasDeCódigo?: {
    slocTotal: number;
    slocPorLenguaje: Record<string, number>;
    complejidadPromedia: number;
    archivosConAltaComplejidad: number;
    dependenciasDirectas: number;
    tecnologíasPrincipales: string[];
  };

  /** Costos por módulo */
  costosDeModulo?: Array<{
    módulo: string;
    sloc: number;
    esfuerzoBajo: number;
    esfuerzoMedio: number;
    esfuerzoAlto: number;
    costoBajo: number;
    costoMedio: number;
    costoAlto: number;
  }>;

  /** Análisis de deuda técnica */
  deudaTécnica?: {
    problemasAlCríticos: number;
    problemasAltos: number;
    problemasMedios: number;
    costoDeRemedición: {
      bajo: number;
      medio: number;
      alto: number;
    };
    díasEstimados: number;
  };

  /** Costos de infraestructura */
  infraestructura?: {
    costoMensualDev: number;
    costoMensualStaging: number;
    costoMensualProd: number;
    proyecciónUnAño: number;
    proyecciónDosAños: number;
    proyecciónCincoAños: number;
  };

  /** Activos de propiedad intelectual */
  activosDeIP?: {
    libreríasDesarrolladas: Array<{ nombre: string; valor: number }>;
    diseñosDEArquitectura: Array<{ nombre: string; valor: number }>;
    datosYAlgoritmos: Array<{ nombre: string; valor: number }>;
  };

  /** Comparables de mercado */
  comparables?: {
    pares: Array<{
      nombre: string;
      vertical: string;
      arr: number;
      valoración: number;
      múltiplo: number;
    }>;
    rangoDeValoración: {
      bajo: number;
      medio: number;
      alto: number;
    };
  };

  /** Análisis DCF */
  dcf?: {
    wacc: number;
    tasaCrecimientoTerminal: number;
    vpn: number;
    valorTerminal: number;
    rangoDeValoración: {
      bajo: number;
      medio: number;
      alto: number;
    };
    proyecciones?: Array<{
      año: number;
      ingresos: number;
      ebitda: number;
      fcl: number;
      valorPresente: number;
    }>;
  };

  /** Métodos de VC (Berkus y Scorecard) */
  metodosVC?: {
    berkus?: {
      ideaSólida: number;
      prototipo: number;
      equipo: number;
      relaciones: number;
      lanzamiento: number;
      total: number;
    };
    scorecard?: {
      línea: number;
      equipoDeGestión: number;
      tamañoDelMercado: number;
      tecnología: number;
      competencia: number;
      marketing: number;
      necesidadDeInversión: number;
      valoración: number;
    };
  };

  /** Escenarios estratégicos de compradores */
  escenarios?: Array<{
    tipoDeComprador: string;
    valoraciónBase: number;
    sinergias: number;
    prima: number;
    valoraciónEstratégica: number;
    justificación: string;
  }>;
}

/**
 * Estilos predefinidos para Excel
 */
const estilos = {
  encabezado: {
    fill: {
      type: 'pattern' as const,
      pattern: 'solid' as const,
      fgColor: { argb: 'FF1F4E78' }, // Azul oscuro
    },
    font: {
      color: { argb: 'FFFFFFFF' },
      bold: true,
      size: 11,
    },
    alignment: {
      horizontal: 'center' as const,
      vertical: 'center' as const,
      wrapText: true,
    },
    border: {
      top: { style: 'thin' as const },
      left: { style: 'thin' as const },
      bottom: { style: 'thin' as const },
      right: { style: 'thin' as const },
    },
  },
  título: {
    font: {
      bold: true,
      size: 14,
      color: { argb: 'FF1F4E78' },
    },
    alignment: {
      horizontal: 'left' as const,
      vertical: 'center' as const,
    },
  },
  moneda: {
    numFmt: '#,##0.00',
    alignment: {
      horizontal: 'right' as const,
    },
  },
  número: {
    numFmt: '#,##0',
    alignment: {
      horizontal: 'right' as const,
    },
  },
  porcentaje: {
    numFmt: '0.0%',
    alignment: {
      horizontal: 'center' as const,
    },
  },
};

/**
 * Formatea un número como moneda para Excel
 */
function formatearMonedaExcel(valor: number): string {
  return `$${valor.toLocaleString('es-ES', { maximumFractionDigits: 2 })}`;
}

/**
 * Formatea un número con miles
 */
function formatearNúmeroExcel(valor: number): number {
  return valor;
}

/**
 * T7.3: Genera libro Excel con múltiples solapas desde resultados de valoración
 *
 * Crea un workbook Excel profesional con 10 solapas de análisis:
 * - Resumen Ejecutivo
 * - Métricas de Código
 * - Costos de Módulo
 * - Deuda Técnica
 * - Infraestructura
 * - Activos de IP
 * - Comparables
 * - DCF
 * - Métodos VC
 * - Escenarios Estratégicos
 *
 * @param resultados - Datos completos de valoración
 * @returns Promise<Buffer> conteniendo el archivo .xlsx
 *
 * @throws Error si falta información crítica en los resultados
 *
 * @example
 * const buffer = await generarExcel(resultadosCompletos);
 * fs.writeFileSync('valuation.xlsx', buffer);
 */
export async function generarExcel(resultados: ResultadosCompletos): Promise<Buffer> {
  // Importar ExcelJS dinámicamente (asume que está instalado)
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();

  // Configurar propiedades del workbook
  workbook.creator = 'ByeBut Valuation System';
  workbook.lastModifiedBy = 'ByeBut Valuation System';
  workbook.created = new Date();
  workbook.modified = new Date();

  // SOLAPA 1: Resumen Ejecutivo
  if (resultados.resumenEjecutivo) {
    const wsResumen = workbook.addWorksheet('Resumen Ejecutivo');
    wsResumen.columns = [
      { header: 'Concepto', key: 'concepto', width: 30 },
      { header: 'Valor', key: 'valor', width: 20 },
    ];

    wsResumen.getRow(1).font = estilos.encabezado.font;
    wsResumen.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;
    wsResumen.getCell(`A${rowIndex}`).value = 'Empresa';
    wsResumen.getCell(`B${rowIndex}`).value = resultados.resumenEjecutivo.nombreEmpresa;

    rowIndex++;
    wsResumen.getCell(`A${rowIndex}`).value = 'Fecha de Valoración';
    wsResumen.getCell(`B${rowIndex}`).value = resultados.resumenEjecutivo.fechaDeValoración;

    rowIndex++;
    wsResumen.getCell(`A${rowIndex}`).value = 'Valoración Baja';
    wsResumen.getCell(`B${rowIndex}`).value = formatearMonedaExcel(
      resultados.resumenEjecutivo.rangoDeValoración.bajo
    );
    wsResumen.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsResumen.getCell(`A${rowIndex}`).value = 'Valoración Media';
    wsResumen.getCell(`B${rowIndex}`).value = formatearMonedaExcel(
      resultados.resumenEjecutivo.rangoDeValoración.medio
    );

    rowIndex++;
    wsResumen.getCell(`A${rowIndex}`).value = 'Valoración Alta';
    wsResumen.getCell(`B${rowIndex}`).value = formatearMonedaExcel(
      resultados.resumenEjecutivo.rangoDeValoración.alto
    );
  }

  // SOLAPA 2: Métricas de Código
  if (resultados.métricasDeCódigo) {
    const wsMétricas = workbook.addWorksheet('Métricas de Código');
    wsMétricas.columns = [
      { header: 'Métrica', key: 'métrica', width: 30 },
      { header: 'Valor', key: 'valor', width: 15 },
    ];

    wsMétricas.getRow(1).font = estilos.encabezado.font;
    wsMétricas.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;
    wsMétricas.getCell(`A${rowIndex}`).value = 'SLOC Total';
    wsMétricas.getCell(`B${rowIndex}`).value = formatearNúmeroExcel(resultados.métricasDeCódigo.slocTotal);
    wsMétricas.getCell(`B${rowIndex}`).numFmt = estilos.número.numFmt;

    rowIndex++;
    wsMétricas.getCell(`A${rowIndex}`).value = 'Complejidad Promedia';
    wsMétricas.getCell(`B${rowIndex}`).value = resultados.métricasDeCódigo.complejidadPromedia.toFixed(2);

    rowIndex++;
    wsMétricas.getCell(`A${rowIndex}`).value = 'Archivos con Alta Complejidad';
    wsMétricas.getCell(`B${rowIndex}`).value = resultados.métricasDeCódigo.archivosConAltaComplejidad;

    rowIndex++;
    wsMétricas.getCell(`A${rowIndex}`).value = 'Dependencias Directas';
    wsMétricas.getCell(`B${rowIndex}`).value = resultados.métricasDeCódigo.dependenciasDirectas;

    // SLOC por lenguaje
    rowIndex += 2;
    wsMétricas.getCell(`A${rowIndex}`).value = 'SLOC por Lenguaje';
    wsMétricas.getCell(`A${rowIndex}`).font = estilos.título.font;

    rowIndex++;
    Object.entries(resultados.métricasDeCódigo.slocPorLenguaje).forEach(([lenguaje, sloc]) => {
      wsMétricas.getCell(`A${rowIndex}`).value = lenguaje;
      wsMétricas.getCell(`B${rowIndex}`).value = sloc;
      wsMétricas.getCell(`B${rowIndex}`).numFmt = estilos.número.numFmt;
      rowIndex++;
    });
  }

  // SOLAPA 3: Costos de Módulo
  if (resultados.costosDeModulo && resultados.costosDeModulo.length > 0) {
    const wsCostos = workbook.addWorksheet('Costos de Módulo');
    wsCostos.columns = [
      { header: 'Módulo', key: 'módulo', width: 20 },
      { header: 'SLOC', key: 'sloc', width: 12 },
      { header: 'Esfuerzo Bajo (PM)', key: 'esfuerzoBajo', width: 15 },
      { header: 'Esfuerzo Medio (PM)', key: 'esfuerzoMedio', width: 15 },
      { header: 'Esfuerzo Alto (PM)', key: 'esfuerzoAlto', width: 15 },
      { header: 'Costo Bajo (USD)', key: 'costoBajo', width: 15 },
      { header: 'Costo Medio (USD)', key: 'costoMedio', width: 15 },
      { header: 'Costo Alto (USD)', key: 'costoAlto', width: 15 },
    ];

    wsCostos.getRow(1).font = estilos.encabezado.font;
    wsCostos.getRow(1).fill = estilos.encabezado.fill;

    resultados.costosDeModulo.forEach((modulo, index) => {
      const rowIndex = index + 2;
      const row = wsCostos.getRow(rowIndex);

      row.getCell(1).value = modulo.módulo;
      row.getCell(2).value = modulo.sloc;
      row.getCell(2).numFmt = estilos.número.numFmt;
      row.getCell(3).value = modulo.esfuerzoBajo;
      row.getCell(4).value = modulo.esfuerzoMedio;
      row.getCell(5).value = modulo.esfuerzoAlto;
      row.getCell(6).value = modulo.costoBajo;
      row.getCell(6).numFmt = estilos.moneda.numFmt;
      row.getCell(7).value = modulo.costoMedio;
      row.getCell(7).numFmt = estilos.moneda.numFmt;
      row.getCell(8).value = modulo.costoAlto;
      row.getCell(8).numFmt = estilos.moneda.numFmt;
    });
  }

  // SOLAPA 4: Deuda Técnica
  if (resultados.deudaTécnica) {
    const wsDeuda = workbook.addWorksheet('Deuda Técnica');
    wsDeuda.columns = [
      { header: 'Concepto', key: 'concepto', width: 30 },
      { header: 'Valor', key: 'valor', width: 15 },
    ];

    wsDeuda.getRow(1).font = estilos.encabezado.font;
    wsDeuda.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Problemas Críticos';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.problemasAlCríticos;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Problemas Altos';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.problemasAltos;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Problemas Medios';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.problemasMedios;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Costo Bajo';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.costoDeRemedición.bajo;
    wsDeuda.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Costo Medio';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.costoDeRemedición.medio;
    wsDeuda.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Costo Alto';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.costoDeRemedición.alto;
    wsDeuda.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDeuda.getCell(`A${rowIndex}`).value = 'Días Estimados';
    wsDeuda.getCell(`B${rowIndex}`).value = resultados.deudaTécnica.díasEstimados;
  }

  // SOLAPA 5: Infraestructura
  if (resultados.infraestructura) {
    const wsInfra = workbook.addWorksheet('Infraestructura');
    wsInfra.columns = [
      { header: 'Concepto', key: 'concepto', width: 30 },
      { header: 'Valor (USD/mes)', key: 'valor', width: 15 },
    ];

    wsInfra.getRow(1).font = estilos.encabezado.font;
    wsInfra.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;
    wsInfra.getCell(`A${rowIndex}`).value = 'Costo Dev';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.costoMensualDev;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsInfra.getCell(`A${rowIndex}`).value = 'Costo Staging';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.costoMensualStaging;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsInfra.getCell(`A${rowIndex}`).value = 'Costo Producción';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.costoMensualProd;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex += 2;
    wsInfra.getCell(`A${rowIndex}`).value = 'Proyecciones';
    wsInfra.getCell(`A${rowIndex}`).font = estilos.título.font;

    rowIndex++;
    wsInfra.getCell(`A${rowIndex}`).value = 'Proyección 1 Año';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.proyecciónUnAño;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsInfra.getCell(`A${rowIndex}`).value = 'Proyección 2 Años';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.proyecciónDosAños;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsInfra.getCell(`A${rowIndex}`).value = 'Proyección 5 Años';
    wsInfra.getCell(`B${rowIndex}`).value = resultados.infraestructura.proyecciónCincoAños;
    wsInfra.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;
  }

  // SOLAPA 6: Activos de IP
  if (resultados.activosDeIP) {
    const wsIP = workbook.addWorksheet('Activos de IP');
    wsIP.columns = [
      { header: 'Tipo', key: 'tipo', width: 25 },
      { header: 'Nombre', key: 'nombre', width: 35 },
      { header: 'Valor (USD)', key: 'valor', width: 15 },
    ];

    wsIP.getRow(1).font = estilos.encabezado.font;
    wsIP.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;

    // Librerías
    if (resultados.activosDeIP.libreríasDesarrolladas) {
      resultados.activosDeIP.libreríasDesarrolladas.forEach((lib) => {
        wsIP.getCell(`A${rowIndex}`).value = 'Librería';
        wsIP.getCell(`B${rowIndex}`).value = lib.nombre;
        wsIP.getCell(`C${rowIndex}`).value = lib.valor;
        wsIP.getCell(`C${rowIndex}`).numFmt = estilos.moneda.numFmt;
        rowIndex++;
      });
    }

    // Diseños
    if (resultados.activosDeIP.diseñosDEArquitectura) {
      resultados.activosDeIP.diseñosDEArquitectura.forEach((diseño) => {
        wsIP.getCell(`A${rowIndex}`).value = 'Arquitectura';
        wsIP.getCell(`B${rowIndex}`).value = diseño.nombre;
        wsIP.getCell(`C${rowIndex}`).value = diseño.valor;
        wsIP.getCell(`C${rowIndex}`).numFmt = estilos.moneda.numFmt;
        rowIndex++;
      });
    }

    // Datos
    if (resultados.activosDeIP.datosYAlgoritmos) {
      resultados.activosDeIP.datosYAlgoritmos.forEach((dato) => {
        wsIP.getCell(`A${rowIndex}`).value = 'Datos/Algoritmo';
        wsIP.getCell(`B${rowIndex}`).value = dato.nombre;
        wsIP.getCell(`C${rowIndex}`).value = dato.valor;
        wsIP.getCell(`C${rowIndex}`).numFmt = estilos.moneda.numFmt;
        rowIndex++;
      });
    }
  }

  // SOLAPA 7: Comparables
  if (resultados.comparables && resultados.comparables.pares.length > 0) {
    const wsComparables = workbook.addWorksheet('Comparables');
    wsComparables.columns = [
      { header: 'Empresa', key: 'nombre', width: 20 },
      { header: 'Vertical', key: 'vertical', width: 20 },
      { header: 'ARR (USD)', key: 'arr', width: 15 },
      { header: 'Valoración (USD)', key: 'valoración', width: 15 },
      { header: 'Múltiplo', key: 'múltiplo', width: 10 },
    ];

    wsComparables.getRow(1).font = estilos.encabezado.font;
    wsComparables.getRow(1).fill = estilos.encabezado.fill;

    resultados.comparables.pares.forEach((par, index) => {
      const rowIndex = index + 2;
      const row = wsComparables.getRow(rowIndex);

      row.getCell(1).value = par.nombre;
      row.getCell(2).value = par.vertical;
      row.getCell(3).value = par.arr;
      row.getCell(3).numFmt = estilos.moneda.numFmt;
      row.getCell(4).value = par.valoración;
      row.getCell(4).numFmt = estilos.moneda.numFmt;
      row.getCell(5).value = par.múltiplo.toFixed(2) + 'x';
    });

    // Resumen
    const rowIndex = resultados.comparables.pares.length + 3;
    wsComparables.getCell(`A${rowIndex}`).value = 'Rango de Valoración';
    wsComparables.getCell(`A${rowIndex}`).font = estilos.título.font;

    wsComparables.getCell(`A${rowIndex + 1}`).value = 'Bajo';
    wsComparables.getCell(`B${rowIndex + 1}`).value = resultados.comparables.rangoDeValoración.bajo;
    wsComparables.getCell(`B${rowIndex + 1}`).numFmt = estilos.moneda.numFmt;

    wsComparables.getCell(`A${rowIndex + 2}`).value = 'Medio';
    wsComparables.getCell(`B${rowIndex + 2}`).value = resultados.comparables.rangoDeValoración.medio;
    wsComparables.getCell(`B${rowIndex + 2}`).numFmt = estilos.moneda.numFmt;

    wsComparables.getCell(`A${rowIndex + 3}`).value = 'Alto';
    wsComparables.getCell(`B${rowIndex + 3}`).value = resultados.comparables.rangoDeValoración.alto;
    wsComparables.getCell(`B${rowIndex + 3}`).numFmt = estilos.moneda.numFmt;
  }

  // SOLAPA 8: DCF
  if (resultados.dcf) {
    const wsDCF = workbook.addWorksheet('DCF');
    wsDCF.columns = [
      { header: 'Concepto', key: 'concepto', width: 30 },
      { header: 'Valor', key: 'valor', width: 15 },
    ];

    wsDCF.getRow(1).font = estilos.encabezado.font;
    wsDCF.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;
    wsDCF.getCell(`A${rowIndex}`).value = 'WACC';
    wsDCF.getCell(`B${rowIndex}`).value = (resultados.dcf.wacc * 100).toFixed(1) + '%';

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'Tasa Crecimiento Terminal';
    wsDCF.getCell(`B${rowIndex}`).value = (resultados.dcf.tasaCrecimientoTerminal * 100).toFixed(1) + '%';

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'VPN';
    wsDCF.getCell(`B${rowIndex}`).value = resultados.dcf.vpn;
    wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'Valor Terminal';
    wsDCF.getCell(`B${rowIndex}`).value = resultados.dcf.valorTerminal;
    wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex += 2;
    wsDCF.getCell(`A${rowIndex}`).value = 'Rango de Valoración';
    wsDCF.getCell(`A${rowIndex}`).font = estilos.título.font;

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'Bajo';
    wsDCF.getCell(`B${rowIndex}`).value = resultados.dcf.rangoDeValoración.bajo;
    wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'Medio';
    wsDCF.getCell(`B${rowIndex}`).value = resultados.dcf.rangoDeValoración.medio;
    wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    rowIndex++;
    wsDCF.getCell(`A${rowIndex}`).value = 'Alto';
    wsDCF.getCell(`B${rowIndex}`).value = resultados.dcf.rangoDeValoración.alto;
    wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

    // Proyecciones
    if (resultados.dcf.proyecciones && resultados.dcf.proyecciones.length > 0) {
      rowIndex += 2;
      wsDCF.getCell(`A${rowIndex}`).value = 'Proyecciones (5 años)';
      wsDCF.getCell(`A${rowIndex}`).font = estilos.título.font;

      rowIndex++;
      const headerRow = wsDCF.getRow(rowIndex);
      headerRow.getCell(1).value = 'Año';
      headerRow.getCell(2).value = 'Ingresos (USD)';
      headerRow.getCell(3).value = 'EBITDA (USD)';
      headerRow.getCell(4).value = 'FCL (USD)';
      headerRow.getCell(5).value = 'VP (USD)';
      headerRow.font = estilos.encabezado.font;
      headerRow.fill = estilos.encabezado.fill;

      resultados.dcf.proyecciones.forEach((proy) => {
        rowIndex++;
        wsDCF.getCell(`A${rowIndex}`).value = proy.año;
        wsDCF.getCell(`B${rowIndex}`).value = proy.ingresos;
        wsDCF.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;
        wsDCF.getCell(`C${rowIndex}`).value = proy.ebitda;
        wsDCF.getCell(`C${rowIndex}`).numFmt = estilos.moneda.numFmt;
        wsDCF.getCell(`D${rowIndex}`).value = proy.fcl;
        wsDCF.getCell(`D${rowIndex}`).numFmt = estilos.moneda.numFmt;
        wsDCF.getCell(`E${rowIndex}`).value = proy.valorPresente;
        wsDCF.getCell(`E${rowIndex}`).numFmt = estilos.moneda.numFmt;
      });
    }
  }

  // SOLAPA 9: Métodos VC
  if (resultados.metodosVC) {
    const wsVC = workbook.addWorksheet('Métodos VC');
    wsVC.columns = [
      { header: 'Factor', key: 'factor', width: 30 },
      { header: 'Valor (USD)', key: 'valor', width: 15 },
    ];

    wsVC.getRow(1).font = estilos.encabezado.font;
    wsVC.getRow(1).fill = estilos.encabezado.fill;

    let rowIndex = 2;

    // Berkus
    if (resultados.metodosVC.berkus) {
      wsVC.getCell(`A${rowIndex}`).value = 'MÉTODO BERKUS';
      wsVC.getCell(`A${rowIndex}`).font = estilos.título.font;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Idea Sólida';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.ideaSólida;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Prototipo';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.prototipo;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Equipo';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.equipo;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Relaciones';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.relaciones;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Lanzamiento';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.lanzamiento;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Total Berkus';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.berkus.total;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;
      wsVC.getCell(`B${rowIndex}`).font = { bold: true };
    }

    // Scorecard
    if (resultados.metodosVC.scorecard) {
      rowIndex += 2;
      wsVC.getCell(`A${rowIndex}`).value = 'MÉTODO SCORECARD';
      wsVC.getCell(`A${rowIndex}`).font = estilos.título.font;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Línea Base';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.scorecard.línea;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Ajuste Equipo';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.scorecard.equipoDeGestión;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.porcentaje.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Ajuste Mercado';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.scorecard.tamañoDelMercado;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.porcentaje.numFmt;

      rowIndex++;
      wsVC.getCell(`A${rowIndex}`).value = 'Total Scorecard';
      wsVC.getCell(`B${rowIndex}`).value = resultados.metodosVC.scorecard.valoración;
      wsVC.getCell(`B${rowIndex}`).numFmt = estilos.moneda.numFmt;
      wsVC.getCell(`B${rowIndex}`).font = { bold: true };
    }
  }

  // SOLAPA 10: Escenarios Estratégicos
  if (resultados.escenarios && resultados.escenarios.length > 0) {
    const wsEscenarios = workbook.addWorksheet('Escenarios Estratégicos');
    wsEscenarios.columns = [
      { header: 'Tipo de Comprador', key: 'tipo', width: 25 },
      { header: 'Valoración Base (USD)', key: 'base', width: 15 },
      { header: 'Sinergias (USD)', key: 'sinergias', width: 15 },
      { header: 'Prima (%)', key: 'prima', width: 10 },
      { header: 'Valoración Estratégica (USD)', key: 'estratégica', width: 20 },
    ];

    wsEscenarios.getRow(1).font = estilos.encabezado.font;
    wsEscenarios.getRow(1).fill = estilos.encabezado.fill;

    resultados.escenarios.forEach((escenario, index) => {
      const rowIndex = index + 2;
      const row = wsEscenarios.getRow(rowIndex);

      row.getCell(1).value = escenario.tipoDeComprador;
      row.getCell(2).value = escenario.valoraciónBase;
      row.getCell(2).numFmt = estilos.moneda.numFmt;
      row.getCell(3).value = escenario.sinergias;
      row.getCell(3).numFmt = estilos.moneda.numFmt;
      row.getCell(4).value = escenario.prima * 100;
      row.getCell(4).numFmt = estilos.porcentaje.numFmt;
      row.getCell(5).value = escenario.valoraciónEstratégica;
      row.getCell(5).numFmt = estilos.moneda.numFmt;
    });
  }

  // Generar buffer
  return await workbook.xlsx.writeBuffer();
}

export {
  estilos,
  formatearMonedaExcel,
  formatearNúmeroExcel,
};
