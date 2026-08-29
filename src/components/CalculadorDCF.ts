/**
 * TASK 6.4: Calculador de DCF (Flujo de Caja Descontado)
 *
 * Implementa la metodología DCF que proyecta flujos de caja a 5 años,
 * aplica WACC como tasa de descuento y calcula el VPN (Valor Presente Neto).
 *
 * Fórmulas:
 * - FCL = EBITDA - Capex
 * - Factor descuento = 1 / (1 + WACC)^año
 * - VP = FCL × Factor descuento
 * - Valor terminal = FCL_año5 × (1 + g) / (WACC - g)
 * - VPN = suma de VPs + VP terminal
 */

/**
 * Supuestos de flujo de caja para proyecciones a 5 años
 */
export interface SupuestosDeFlujoDeCaja {
  /** Tasa de adquisición de clientes por año (nuevo neto) */
  tasaDeAdquisiciónDeClientes: number[];

  /** Ingreso promedio por usuario (ARPU) por año */
  arpu: number[];

  /** Tasa de retención/churn de clientes por año */
  tasaDEChurn: number[];

  /** Margen bruto (ganancia bruta / ingresos) por año */
  margenBruto: number[];

  /** Crecimiento de OPEX por año */
  crecimientoDEOpex: number[];

  /** WACC (Weighted Average Cost of Capital) - tasa de descuento */
  wacc: number;

  /** Tasa de crecimiento terminal (perpetuidad) */
  tasaDECrecimientoTerminal: number;

  /** Múltiplo de terminal (alternativo a perpetuidad) - ej: 5x ingresos */
  múltiploTerminal?: number;
}

/**
 * Proyección anual de flujo de caja
 */
export interface ProyecciónAnual {
  /** Año de proyección (1-5) */
  año: number;

  /** Número de clientes acumulados */
  clientes: number;

  /** Ingresos anuales */
  ingresos: number;

  /** Costo de bienes vendidos (COGS) */
  cogs: number;

  /** Ganancia bruta (ingresos - cogs) */
  gananciaBruta: number;

  /** Gastos operativos (OPEX) */
  opex: number;

  /** EBITDA (ganancia bruta - opex) */
  ebitda: number;

  /** Capital expenditure (Capex) */
  capex: number;

  /** Flujo de caja libre (EBITDA - Capex) */
  flujoDECajaLibre: number;

  /** Factor de descuento aplicado */
  factorDeDescuento: number;

  /** Valor presente del flujo */
  valorPresente: number;
}

/**
 * Resultado completo del análisis DCF
 */
export interface FlujoDeCajaDescontado {
  /** Supuestos utilizados en el cálculo */
  supuestos: SupuestosDeFlujoDeCaja;

  /** Proyecciones año a año */
  proyecciones: ProyecciónAnual[];

  /** Valor terminal descontado */
  valorTerminalDescontado: number;

  /** Valor Presente Neto (VPN) total */
  vpn: number;

  /** Rango de valoración (bajo/medio/alto) */
  rangoDeValoración: {
    bajo: number;
    medio: number;
    alto: number;
  };

  /** Justificación textual del cálculo */
  justificación: string;
}

/**
 * Configuración adicional para DCF
 */
export interface ConfigDEValoración {
  /** Variaciones para escenarios bajo/medio/alto */
  variacionesDeEscenario?: {
    bajo: number;    // multiplicador (ej: 0.7)
    medio: number;   // multiplicador (ej: 1.0)
    alto: number;    // multiplicador (ej: 1.3)
  };

  /** Capex como % de ingresos (default: 5%) */
  capexComoPorcentajeDeIngresos?: number;

  /** Opex inicial en año 1 (default: $300,000) */
  opexInicial?: number;
}

/**
 * Valida los supuestos de flujo de caja
 */
function validarSupuestos(supuestos: SupuestosDeFlujoDeCaja): void {
  if (!supuestos.tasaDeAdquisiciónDeClientes || supuestos.tasaDeAdquisiciónDeClientes.length !== 5) {
    throw new Error('tasaDeAdquisiciónDeClientes debe tener exactamente 5 años');
  }
  if (!supuestos.arpu || supuestos.arpu.length !== 5) {
    throw new Error('arpu debe tener exactamente 5 años');
  }
  if (!supuestos.tasaDEChurn || supuestos.tasaDEChurn.length !== 5) {
    throw new Error('tasaDEChurn debe tener exactamente 5 años');
  }
  if (!supuestos.margenBruto || supuestos.margenBruto.length !== 5) {
    throw new Error('margenBruto debe tener exactamente 5 años');
  }
  if (!supuestos.crecimientoDEOpex || supuestos.crecimientoDEOpex.length !== 5) {
    throw new Error('crecimientoDEOpex debe tener exactamente 5 años');
  }

  if (supuestos.wacc <= 0 || supuestos.wacc >= 1) {
    throw new Error('WACC debe estar entre 0 y 1 (ej: 0.45 para 45%)');
  }

  if (supuestos.tasaDECrecimientoTerminal >= supuestos.wacc) {
    throw new Error('Tasa de crecimiento terminal debe ser menor que WACC para evitar división infinita');
  }

  // Validar que ARPU sea positivo
  if (supuestos.arpu.some(a => a < 0)) {
    throw new Error('ARPU debe ser positivo');
  }
}

/**
 * T6.4: Calcula DCF a 5 años con análisis de sensibilidad integrado
 *
 * Proyecta flujos de caja libres (FCL = EBITDA - Capex) a 5 años,
 * descuenta usando WACC, calcula valor terminal y retorna VPN en
 * tres escenarios (bajo/medio/alto).
 *
 * @param supuestos - Parámetros de proyección
 * @param config - Configuración adicional (opcional)
 * @returns DCF completo con VPN y justificaciones
 */
export function calcularDCF(
  supuestos: SupuestosDeFlujoDeCaja,
  config: ConfigDEValoración = {}
): FlujoDeCajaDescontado {
  // Validar entrada
  validarSupuestos(supuestos);

  const capexPct = config.capexComoPorcentajeDeIngresos ?? 0.05;
  const opexInicial = config.opexInicial ?? 300000;
  const variaciones = config.variacionesDeEscenario ?? {
    bajo: 0.7,
    medio: 1.0,
    alto: 1.3,
  };

  // Proyectar 5 años
  const proyecciones: ProyecciónAnual[] = [];
  let clientesAcumulados = 0;

  for (let año = 1; año <= 5; año++) {
    // Adquisición neta y churn
    clientesAcumulados += supuestos.tasaDeAdquisiciónDeClientes[año - 1];
    clientesAcumulados = clientesAcumulados * (1 - supuestos.tasaDEChurn[año - 1]);

    // Asegurar que no sea negativo
    clientesAcumulados = Math.max(0, clientesAcumulados);

    // Ingresos y COGS
    const ingresos = clientesAcumulados * supuestos.arpu[año - 1];
    const cogs = ingresos * (1 - supuestos.margenBruto[año - 1]);
    const gananciaBruta = ingresos - cogs;

    // OPEX (crece según crecimientoDEOpex)
    const opex = año === 1
      ? opexInicial
      : proyecciones[año - 2].opex * (1 + supuestos.crecimientoDEOpex[año - 1]);

    // EBITDA y Capex
    const ebitda = gananciaBruta - opex;
    const capex = ingresos * capexPct;

    // Flujo de caja libre
    const flujoDECajaLibre = ebitda - capex;

    // Descuento
    const factorDeDescuento = 1 / Math.pow(1 + supuestos.wacc, año);
    const valorPresente = flujoDECajaLibre * factorDeDescuento;

    proyecciones.push({
      año,
      clientes: clientesAcumulados,
      ingresos,
      cogs,
      gananciaBruta,
      opex,
      ebitda,
      capex,
      flujoDECajaLibre,
      factorDeDescuento,
      valorPresente,
    });
  }

  // Valor terminal (usando crecimiento perpetuo)
  const fclAño5 = proyecciones[4].flujoDECajaLibre;
  const denominador = supuestos.wacc - supuestos.tasaDECrecimientoTerminal;
  const valorTerminal = (fclAño5 * (1 + supuestos.tasaDECrecimientoTerminal)) / denominador;
  const vpTerminal = valorTerminal / Math.pow(1 + supuestos.wacc, 5);

  // VPN base (escenario medio)
  const vpnMedio = proyecciones.reduce((sum, p) => sum + p.valorPresente, 0) + vpTerminal;

  // Escenarios (bajo/alto basados en variaciones)
  const vpnBajo = vpnMedio * variaciones.bajo;
  const vpnAlto = vpnMedio * variaciones.alto;

  // Justificación
  const justificación = `
DCF a 5 años con WACC de ${(supuestos.wacc * 100).toFixed(1)}%:

Proyecciones:
${proyecciones
  .map(
    (p) => `
  Año ${p.año}:
    Clientes: ${Math.round(p.clientes).toLocaleString('es-ES')}
    Ingresos: $${p.ingresos.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
    EBITDA: $${p.ebitda.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
    FCL: $${p.flujoDECajaLibre.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
    VP: $${p.valorPresente.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
`
  )
  .join('')}

Valor Terminal (perpetuidad): $${valorTerminal.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
VP Terminal: $${vpTerminal.toLocaleString('es-ES', { maximumFractionDigits: 0 })}

VPN por escenario:
  Bajo (70%): $${vpnBajo.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  Medio (100%): $${vpnMedio.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  Alto (130%): $${vpnAlto.toLocaleString('es-ES', { maximumFractionDigits: 0 })}

Tasa de crecimiento terminal: ${(supuestos.tasaDECrecimientoTerminal * 100).toFixed(1)}%
  `.trim();

  return {
    supuestos,
    proyecciones,
    valorTerminalDescontado: vpTerminal,
    vpn: vpnMedio,
    rangoDeValoración: {
      bajo: vpnBajo,
      medio: vpnMedio,
      alto: vpnAlto,
    },
    justificación,
  };
}

export {
  validarSupuestos,
};
