/**
 * T6.3: Calculador de RCNLD (Costo de Reposición Nuevo Menos Depreciación)
 * 
 * Implementa la metodología RCNLD que aplica depreciación y obsolescencia
 * al costo de reposición nuevo, más el costo de remediación de deuda técnica.
 */

import {
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
  DatosDeObsolescencia,
} from '../types/valuation';
import { AnálisisDeDeudaTécnica } from '../types/costs';

/**
 * Tasas de obsolescencia predeterminadas por tipo de módulo
 * Rango: 10% (bajo cambio) a 30% (alto cambio)
 */
const TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS: Record<string, number> = {
  'frontend': 0.15,      // Next.js: estable, cambios frecuentes
  'backend': 0.20,       // Express: establecido
  'rust': 0.10,          // Bajo cambio esperado
  'python': 0.25,        // Dispositivo: volatilidad alta
  'database': 0.15,      // Supabase: estable
  'otro': 0.15,          // Default
};

/**
 * Valida que una tasa de obsolescencia esté dentro del rango permitido
 */
function validarTasaDeObsolescencia(tasa: number): boolean {
  return tasa >= 0.10 && tasa <= 0.30;
}

/**
 * Obtiene la tasa de obsolescencia apropiada para un tipo de módulo
 * Si se proporciona una tasa personalizada, la valida primero
 */
function obtenerTasaDeObsolescencia(
  tipoDeModulo?: string,
  tasaPersonalizada?: number
): number {
  // Si se proporciona una tasa personalizada, validarla y usarla
  if (tasaPersonalizada !== undefined) {
    if (!validarTasaDeObsolescencia(tasaPersonalizada)) {
      throw new Error(
        `Tasa de obsolescencia inválida: ${tasaPersonalizada}. ` +
        `Debe estar entre 0.10 (10%) y 0.30 (30%).`
      );
    }
    return tasaPersonalizada;
  }

  // Si se proporciona un tipo de módulo, usar la tasa predeterminada
  if (tipoDeModulo && tipoDeModulo in TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS) {
    return TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS[tipoDeModulo];
  }

  // Default
  return TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS['otro'];
}

/**
 * Calcula el costo de remediación de deuda técnica en unidades monetarias
 * Basado en el análisis de deuda técnica y estimaciones de esfuerzo
 */
function calcularCostoDeDeudaTécnica(
  deudaTécnica: AnálisisDeDeudaTécnica | undefined,
  tarifaDiariaPromedio: number = 500 // Default: $500 USD/día
): number {
  if (!deudaTécnica) {
    return 0;
  }

  // Si hay un costo directo disponible, usarlo
  if (deudaTécnica.costo && deudaTécnica.costo > 0) {
    return deudaTécnica.costo;
  }

  // Si no hay costo directo pero hay días, calcular basado en tarifa diaria
  if (deudaTécnica.días && deudaTécnica.días > 0) {
    return deudaTécnica.días * tarifaDiariaPromedio;
  }

  return 0;
}

/**
 * Calcula el monto de obsolescencia como porcentaje del RCN
 */
function calcularMontoDeObsolescencia(
  rcnBase: number,
  tasaDeObsolescencia: number
): number {
  return rcnBase * tasaDeObsolescencia;
}

/**
 * T6.3: Calcula RCNLD (RCN - Obsolescencia + Deuda Técnica)
 *
 * RCNLD representa el costo de reproducción después de aplicar:
 * 1. Descuento por obsolescencia (10-30% según tipo de software)
 * 2. Adición de costo para remediar deuda técnica identificada
 *
 * Fórmula:
 *   RCNLD = RCN × (1 - tasaDeObsolescencia) + costoDeudaTécnica
 *
 * @param rcn - Costo de Reposición Nuevo (base)
 * @param datosDeObsolescencia - Configuración de obsolescencia
 * @param deudaTécnica - Análisis de deuda técnica (opcional)
 * @returns Costo de Reposición Nuevo Menos Depreciación
 */
export function calcularRCNLD(
  rcn: CostoDeReposiciónNuevo,
  datosDeObsolescencia: DatosDeObsolescencia,
  deudaTécnica?: AnálisisDeDeudaTécnica
): CostoDeReposiciónNuevoMenosDepreciación {
  // Validación de entrada
  if (!rcn || rcn.total < 0) {
    throw new Error('RCN debe ser un número válido y no negativo');
  }

  if (!datosDeObsolescencia) {
    throw new Error('Datos de obsolescencia son requeridos');
  }

  // Obtener tasa de obsolescencia (preferir customizada, luego por tipo de módulo)
  const tasaDeObsolescencia = obtenerTasaDeObsolescencia(
    datosDeObsolescencia.tipoDeModulo,
    datosDeObsolescencia.tasaDeObsolescencia
  );

  // Calcular componentes
  const rcnBase = rcn.total;
  const montoDeObsolescencia = calcularMontoDeObsolescencia(
    rcnBase,
    tasaDeObsolescencia
  );
  const costoDEDeudaTécnica = calcularCostoDeDeudaTécnica(deudaTécnica);

  // Calcular RCNLD en tres escenarios
  // Bajo: RCN - Obsolescencia (sin añadir deuda técnica)
  const rcnldBajo = rcnBase - montoDeObsolescencia;

  // Medio: RCN - Obsolescencia + 50% de Deuda Técnica
  const rcnldMedio = rcnldBajo + costoDEDeudaTécnica * 0.5;

  // Alto: RCN - Obsolescencia + 100% de Deuda Técnica
  const rcnldAlto = rcnldBajo + costoDEDeudaTécnica;

  // Construir justificación
  const justificación = `
RCNLD calculado aplicando depreciación por obsolescencia y deuda técnica:

1. Base RCN: $${rcnBase.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
2. Tasa de obsolescencia: ${(tasaDeObsolescencia * 100).toFixed(1)}% (${datosDeObsolescencia.tipoDeModulo || 'personalizada'})
3. Monto de obsolescencia: $${montoDeObsolescencia.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
4. Costo de deuda técnica: $${costoDEDeudaTécnica.toLocaleString('es-ES', { maximumFractionDigits: 2 })}

Escenarios resultantes:
- Bajo (sin remediación):  $${rcnldBajo.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
- Medio (50% remediación): $${rcnldMedio.toLocaleString('es-ES', { maximumFractionDigits: 2 })}
- Alto (100% remediación): $${rcnldAlto.toLocaleString('es-ES', { maximumFractionDigits: 2 })}

Justificación de obsolescencia: ${datosDeObsolescencia.justificación}
  `.trim();

  return {
    rcn,
    costoDEDeudaTécnica,
    tasaDeObsolescencia,
    montoDeObsolescencia,
    rcnld: {
      bajo: rcnldBajo,
      medio: rcnldMedio,
      alto: rcnldAlto,
    },
    justificación,
  };
}

/**
 * Calcula RCNLD para múltiples módulos con tasas específicas
 * Retorna el RCNLD consolidado
 */
export function calcularRCNLDPorModulo(
  modulosCostos: Array<{
    nombre: string;
    rcn: CostoDeReposiciónNuevo;
    tipoDeModulo: string;
    deudaTécnica?: AnálisisDeDeudaTécnica;
  }>
): {
  rcnldPorModulo: Array<{
    nombre: string;
    rcnld: CostoDeReposiciónNuevoMenosDepreciación;
  }>;
  rcnldConsolidado: CostoDeReposiciónNuevoMenosDepreciación;
} {
  const rcnldPorModulo = modulosCostos.map((modulo) => {
    const tasaDeObsolescencia = obtenerTasaDeObsolescencia(modulo.tipoDeModulo);
    const datosDeObsolescencia: DatosDeObsolescencia = {
      tasaDeObsolescencia,
      tipoDeModulo: modulo.tipoDeModulo as any,
      justificación: `Obsolescencia para módulo tipo ${modulo.tipoDeModulo}`,
    };

    return {
      nombre: modulo.nombre,
      rcnld: calcularRCNLD(modulo.rcn, datosDeObsolescencia, modulo.deudaTécnica),
    };
  });

  // Consolidar: sumar todos los RCNLD
  const rcnConsolidado: CostoDeReposiciónNuevo = {
    total: modulosCostos.reduce((sum, m) => sum + m.rcn.total, 0),
    desglose: {
      desarrollo: modulosCostos.reduce((sum, m) => sum + m.rcn.desglose.desarrollo, 0),
      infraestructura: modulosCostos.reduce((sum, m) => sum + m.rcn.desglose.infraestructura, 0),
      testing: modulosCostos.reduce((sum, m) => sum + m.rcn.desglose.testing, 0),
      documentación: modulosCostos.reduce((sum, m) => sum + m.rcn.desglose.documentación, 0),
    },
  };

  const costoDEDeudaTécnicaConsolidado = rcnldPorModulo.reduce(
    (sum, m) => sum + m.rcnld.costoDEDeudaTécnica,
    0
  );

  const tasaPromedio =
    rcnldPorModulo.reduce((sum, m) => sum + m.rcnld.tasaDeObsolescencia, 0) /
    rcnldPorModulo.length;

  const rcnldConsolidado: CostoDeReposiciónNuevoMenosDepreciación = {
    rcn: rcnConsolidado,
    costoDEDeudaTécnica: costoDEDeudaTécnicaConsolidado,
    tasaDeObsolescencia: tasaPromedio,
    montoDeObsolescencia: rcnConsolidado.total * tasaPromedio,
    rcnld: {
      bajo: rcnldPorModulo.reduce((sum, m) => sum + m.rcnld.rcnld.bajo, 0),
      medio: rcnldPorModulo.reduce((sum, m) => sum + m.rcnld.rcnld.medio, 0),
      alto: rcnldPorModulo.reduce((sum, m) => sum + m.rcnld.rcnld.alto, 0),
    },
    justificación: `RCNLD consolidado de ${rcnldPorModulo.length} módulos con tasa promedio de obsolescencia ${(tasaPromedio * 100).toFixed(1)}%`,
  };

  return {
    rcnldPorModulo,
    rcnldConsolidado,
  };
}

export {
  TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS,
  validarTasaDeObsolescencia,
  obtenerTasaDeObsolescencia,
  calcularMontoDeObsolescencia,
  calcularCostoDeDeudaTécnica,
};
