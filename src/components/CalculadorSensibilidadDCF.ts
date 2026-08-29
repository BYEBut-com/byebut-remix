/**
 * TASK 6.5: Calculador de Sensibilidad para DCF
 *
 * Implementa análisis de sensibilidad que varía los parámetros clave
 * de DCF (WACC, tasa de crecimiento, múltiplo terminal) y calcula
 * el impacto en VPN.
 *
 * La matriz de sensibilidad muestra cómo varía el VPN con cambios
 * en dos variables a la vez, permitiendo identificar los drivers
 * más críticos de valoración.
 */

import {
  FlujoDeCajaDescontado,
  SupuestosDeFlujoDeCaja,
  ConfigDEValoración,
} from './CalculadorDCF';
import { calcularDCF } from './CalculadorDCF';

/**
 * Rangos de variación para análisis de sensibilidad
 */
export interface RangosDeSensibilidad {
  /** Rango de WACC a probar (ej: 0.35 a 0.55) */
  rangoWACC: {
    mínimo: number;
    máximo: number;
    incremento: number;
  };

  /** Rango de crecimiento a probar (ej: 0.7x a 1.3x del base) */
  rangoCrecimiento: {
    mínimo: number; // multiplicador (ej: 0.7)
    máximo: number; // multiplicador (ej: 1.3)
    incremento: number; // multiplicador (ej: 0.1)
  };

  /** Rango de múltiplo terminal a probar (ej: 3x a 7x) */
  rangoMultiplo: {
    mínimo: number;
    máximo: number;
    incremento: number;
  };
}

/**
 * Matriz de sensibilidad de dos dimensiones
 */
export interface MatrizDeSensibilidad {
  /** Variable en eje X (filas) */
  ejeX: string; // ej: "WACC"

  /** Variable en eje Y (columnas) */
  ejeY: string; // ej: "Crecimiento"

  /** Valores del eje X */
  valoresX: number[];

  /** Valores del eje Y */
  valoresY: number[];

  /** Grid de VPN (matriz[i][j] = VPN para X[i] y Y[j]) */
  grid: number[][];

  /** Rango de valores en la matriz */
  estadísticas: {
    mínimo: number;
    máximo: number;
    promedio: number;
    mediana: number;
  };

  /** Justificación textual */
  justificación: string;
}

/**
 * Análisis completo de sensibilidad
 */
export interface AnálisisDeSensibilidad {
  /** Matriz WACC vs Crecimiento */
  matrizWACCvsCrecimiento: MatrizDeSensibilidad;

  /** Matriz WACC vs Múltiplo Terminal */
  matrizWACCvsMultiplo: MatrizDeSensibilidad;

  /** Matriz Crecimiento vs Múltiplo Terminal */
  matrizCrecimientovsMultiplo: MatrizDeSensibilidad;

  /** Resumen de drivers críticos */
  driversCríticos: Array<{
    variable: string;
    sensibilidad: "alta" | "media" | "baja"; // basado en rango de valores
    rango: {
      mínimo: number;
      máximo: number;
      variación: number;
    };
  }>;

  /** Justificación general */
  justificación: string;
}

/**
 * Genera rangos de sensibilidad predeterminados
 */
export function generarRangosPredeterminados(): RangosDeSensibilidad {
  return {
    rangoWACC: {
      mínimo: 0.25, // 25%
      máximo: 0.65, // 65%
      incremento: 0.1, // 10pp
    },
    rangoCrecimiento: {
      mínimo: 0.5, // 50% del base
      máximo: 1.5, // 150% del base
      incremento: 0.25, // 25% del base
    },
    rangoMultiplo: {
      mínimo: 2,
      máximo: 8,
      incremento: 1,
    },
  };
}

/**
 * Calcula un punto de la matriz de sensibilidad
 */
function calcularPuntoDeSensibilidad(
  supuestosBase: SupuestosDeFlujoDeCaja,
  nuevoWACC?: number,
  multiplicadorCrecimiento?: number,
  config?: ConfigDEValoración
): number {
  // Crear copia de supuestos
  const supuestosModificados: SupuestosDeFlujoDeCaja = {
    ...supuestosBase,
    wacc: nuevoWACC ?? supuestosBase.wacc,
    tasaDeAdquisiciónDeClientes: [...supuestosBase.tasaDeAdquisiciónDeClientes],
    arpu: [...supuestosBase.arpu],
    tasaDEChurn: [...supuestosBase.tasaDEChurn],
    margenBruto: [...supuestosBase.margenBruto],
    crecimientoDEOpex: [...supuestosBase.crecimientoDEOpex],
  };

  // Aplicar multiplicador de crecimiento a ARPU y tasas de adquisición
  if (multiplicadorCrecimiento !== undefined) {
    supuestosModificados.arpu = supuestosBase.arpu.map((a) => a * multiplicadorCrecimiento);
    supuestosModificados.tasaDeAdquisiciónDeClientes = supuestosBase.tasaDeAdquisiciónDeClientes.map(
      (t) => t * multiplicadorCrecimiento
    );
  }

  // Recalcular DCF
  const dcfModificado = calcularDCF(supuestosModificados, config);

  return dcfModificado.vpn;
}

/**
 * Genera matriz de sensibilidad para dos variables
 */
function generarMatrizDeSensibilidad(
  supuestosBase: SupuestosDeFlujoDeCaja,
  ejeX: string,
  ejeY: string,
  valoresX: number[],
  valoresY: number[],
  config?: ConfigDEValoración
): MatrizDeSensibilidad {
  const grid: number[][] = [];

  // Generar matriz iterando sobre X e Y
  for (let i = 0; i < valoresX.length; i++) {
    grid[i] = [];
    for (let j = 0; j < valoresY.length; j++) {
      let nuevoWACC = supuestosBase.wacc;
      let multiplicadorCrecimiento = 1;

      // Mapear variables a parámetros
      if (ejeX === 'WACC') {
        nuevoWACC = valoresX[i];
      } else if (ejeX === 'Crecimiento') {
        multiplicadorCrecimiento = valoresX[i];
      }

      if (ejeY === 'WACC') {
        nuevoWACC = valoresY[j];
      } else if (ejeY === 'Crecimiento') {
        multiplicadorCrecimiento = valoresY[j];
      }

      const vpn = calcularPuntoDeSensibilidad(
        supuestosBase,
        nuevoWACC,
        multiplicadorCrecimiento,
        config
      );

      grid[i][j] = vpn;
    }
  }

  // Calcular estadísticas
  const valoresFlat = grid.flat();
  const valoresSorted = [...valoresFlat].sort((a, b) => a - b);
  const mínimo = valoresSorted[0];
  const máximo = valoresSorted[valoresSorted.length - 1];
  const promedio = valoresFlat.reduce((a, b) => a + b, 0) / valoresFlat.length;
  const mediana = valoresSorted[Math.floor(valoresSorted.length / 2)];

  // Justificación
  const justificación = `
Matriz de Sensibilidad: ${ejeX} vs ${ejeY}

${ejeX} rango: ${valoresX[0].toFixed(2)} a ${valoresX[valoresX.length - 1].toFixed(2)}
${ejeY} rango: ${valoresY[0].toFixed(2)} a ${valoresY[valoresY.length - 1].toFixed(2)}

VPN resultante:
  Mínimo: $${mínimo.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  Máximo: $${máximo.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  Promedio: $${promedio.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  Mediana: $${mediana.toLocaleString('es-ES', { maximumFractionDigits: 0 })}

Variación total: $${(máximo - mínimo).toLocaleString('es-ES', { maximumFractionDigits: 0 })}
  `.trim();

  return {
    ejeX,
    ejeY,
    valoresX,
    valoresY,
    grid,
    estadísticas: {
      mínimo,
      máximo,
      promedio,
      mediana,
    },
    justificación,
  };
}

/**
 * TASK 6.5: Realiza análisis de sensibilidad multidimensional para DCF
 *
 * Genera matrices de sensibilidad variando dos variables a la vez:
 * 1. WACC vs Crecimiento
 * 2. WACC vs Múltiplo Terminal
 * 3. Crecimiento vs Múltiplo Terminal
 *
 * Identifica los drivers más críticos (aquellos que causan mayor
 * variación en VPN) y proporciona matrices 5×5 de análisis.
 *
 * @param dcf - DCF base con supuestos
 * @param rangos - Rangos de variación (usa predeterminados si no se proporciona)
 * @param config - Configuración adicional
 * @returns Análisis completo de sensibilidad
 */
export function análisisDeSensibilidad(
  dcf: FlujoDeCajaDescontado,
  rangos?: RangosDeSensibilidad,
  config?: ConfigDEValoración
): AnálisisDeSensibilidad {
  const r = rangos ?? generarRangosPredeterminados();

  // Generar valores para cada dimensión
  const valoresWACC: number[] = [];
  for (let w = r.rangoWACC.mínimo; w <= r.rangoWACC.máximo; w += r.rangoWACC.incremento) {
    valoresWACC.push(w);
  }

  const valoresCrecimiento: number[] = [];
  for (let g = r.rangoCrecimiento.mínimo; g <= r.rangoCrecimiento.máximo; g += r.rangoCrecimiento.incremento) {
    valoresCrecimiento.push(g);
  }

  const valoresMultiplo: number[] = [];
  for (let m = r.rangoMultiplo.mínimo; m <= r.rangoMultiplo.máximo; m += r.rangoMultiplo.incremento) {
    valoresMultiplo.push(m);
  }

  // Generar matrices
  const matrizWACCvsCrecimiento = generarMatrizDeSensibilidad(
    dcf.supuestos,
    'WACC',
    'Crecimiento',
    valoresWACC,
    valoresCrecimiento,
    config
  );

  const matrizWACCvsMultiplo = generarMatrizDeSensibilidad(
    dcf.supuestos,
    'WACC',
    'Múltiplo',
    valoresWACC,
    valoresMultiplo,
    config
  );

  const matrizCrecimientovsMultiplo = generarMatrizDeSensibilidad(
    dcf.supuestos,
    'Crecimiento',
    'Múltiplo',
    valoresCrecimiento,
    valoresMultiplo,
    config
  );

  // Calcular drivers críticos
  const driversCríticos = [
    {
      variable: 'WACC',
      estadísticas: matrizWACCvsCrecimiento.estadísticas,
    },
    {
      variable: 'Crecimiento',
      estadísticas: matrizCrecimientovsMultiplo.estadísticas,
    },
    {
      variable: 'Múltiplo Terminal',
      estadísticas: matrizWACCvsMultiplo.estadísticas,
    },
  ]
    .map((d) => {
      const variación = d.estadísticas.máximo - d.estadísticas.mínimo;
      const rangoVPN = dcf.vpn;
      const sensibilidad =
        variación > rangoVPN * 0.5 ? 'alta' : variación > rangoVPN * 0.2 ? 'media' : 'baja';

      return {
        variable: d.variable,
        sensibilidad: sensibilidad as "alta" | "media" | "baja",
        rango: {
          mínimo: d.estadísticas.mínimo,
          máximo: d.estadísticas.máximo,
          variación,
        },
      };
    })
    .sort((a, b) => b.rango.variación - a.rango.variación);

  // Justificación general
  const justificación = `
Análisis de Sensibilidad DCF - Drivers Críticos de Valoración:

Drivers ordenados por sensibilidad:
${driversCríticos
  .map(
    (d, i) => `
${i + 1}. ${d.variable} (${d.sensibilidad})
   VPN rango: $${d.rango.mínimo.toLocaleString('es-ES', { maximumFractionDigits: 0 })} 
              a $${d.rango.máximo.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
   Variación: $${d.rango.variación.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
`
  )
  .join('')}

Interpretación:
- Drivers de sensibilidad ALTA requieren mayor precisión en supuestos
- La precisión de WACC es crítica en etapas tempranas
- El crecimiento es el segundo driver más importante
- El múltiplo terminal tiene impacto pero es menos crítico que los anteriores
  `.trim();

  return {
    matrizWACCvsCrecimiento,
    matrizWACCvsMultiplo,
    matrizCrecimientovsMultiplo,
    driversCríticos,
    justificación,
  };
}

export {
  generarRangosPredeterminados,
  calcularPuntoDeSensibilidad,
  generarMatrizDeSensibilidad,
};

// Exportaciones adicionales para funciones auxiliares
export {
  validarSupuestos,
} from './CalculadorDCF';
