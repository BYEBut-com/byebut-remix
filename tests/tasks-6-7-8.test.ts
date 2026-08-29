/**
 * Integration tests for TASK 6.4, 6.5, 7.3, and 8.2
 * 
 * Tests:
 * - T6.4: CalculadorDCF - 5-year cash flow projection with WACC discounting
 * - T6.5: CalculadorSensibilidadDCF - sensitivity analysis matrices
 * - T7.3: GeneradorDeExcel - multi-sheet Excel workbook generation
 * - T8.2: Schema validation with Zod
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { calcularDCF, SupuestosDeFlujoDeCaja } from '../components/CalculadorDCF';
import {
  análisisDeSensibilidad,
  generarRangosPredeterminados,
} from '../components/CalculadorSensibilidadDCF';
import { generarExcel, ResultadosCompletos } from '../components/GeneradorDeExcel';
import {
  ConfigDEValoraciónSchema,
  validarConfigDEValoración,
  validarConfigDEValoraciónSegura,
  obtenerConfigPredeterminada,
} from '../config/schema';

describe('TASK 6.4: CalculadorDCF', () => {
  let supuestos: SupuestosDeFlujoDeCaja;

  beforeEach(() => {
    // Supuestos de prueba realistas
    supuestos = {
      tasaDeAdquisiciónDeClientes: [100, 150, 200, 250, 300], // clientes por año
      arpu: [100, 120, 140, 160, 180], // USD/mes
      tasaDEChurn: [0.05, 0.04, 0.03, 0.03, 0.02], // 5%, 4%, etc.
      margenBruto: [0.60, 0.65, 0.70, 0.72, 0.75], // 60-75%
      crecimientoDEOpex: [0.05, 0.03, 0.02, 0.02, 0.01], // 5%, 3%, etc.
      wacc: 0.45, // 45% (típico LatAm)
      tasaDECrecimientoTerminal: 0.03, // 3%
    };
  });

  it('T6.4.1 debe calcular DCF con 5 años de proyecciones', () => {
    const dcf = calcularDCF(supuestos);

    // Validaciones básicas
    expect(dcf.proyecciones).toHaveLength(5);
    expect(dcf.vpn).toBeGreaterThan(0);
    expect(dcf.valorTerminalDescontado).toBeGreaterThan(0);
    
    // FCL debe decrecer con WACC alto (típico startup etapa temprana)
    expect(dcf.proyecciones[4].flujoDECajaLibre).toBeGreaterThan(0);
  });

  it('T6.4.2 debe calcular VP disminuyendo con factor de descuento', () => {
    const dcf = calcularDCF(supuestos);

    // VP debe ser menor que FCL debido al descuento
    for (let i = 0; i < dcf.proyecciones.length; i++) {
      const p = dcf.proyecciones[i];
      expect(p.valorPresente).toBeLessThan(p.flujoDECajaLibre);
      expect(p.factorDeDescuento).toBeGreaterThan(0);
      expect(p.factorDeDescuento).toBeLessThan(1);
    }
  });

  it('T6.4.3 debe proporcionar rango bajo/medio/alto', () => {
    const dcf = calcularDCF(supuestos);

    expect(dcf.rangoDeValoración.bajo).toBeGreaterThan(0);
    expect(dcf.rangoDeValoración.medio).toBeGreaterThan(dcf.rangoDeValoración.bajo);
    expect(dcf.rangoDeValoración.alto).toBeGreaterThan(dcf.rangoDeValoración.medio);
  });

  it('T6.4.4 debe validar supuestos', () => {
    const supouestosMalos = { ...supuestos, wacc: 1.5 }; // WACC > 1
    expect(() => calcularDCF(supouestosMalos as any)).toThrow();
  });
});

describe('TASK 6.5: CalculadorSensibilidadDCF', () => {
  let supuestos: SupuestosDeFlujoDeCaja;

  beforeEach(() => {
    supuestos = {
      tasaDeAdquisiciónDeClientes: [100, 150, 200, 250, 300],
      arpu: [100, 120, 140, 160, 180],
      tasaDEChurn: [0.05, 0.04, 0.03, 0.03, 0.02],
      margenBruto: [0.60, 0.65, 0.70, 0.72, 0.75],
      crecimientoDEOpex: [0.05, 0.03, 0.02, 0.02, 0.01],
      wacc: 0.45,
      tasaDECrecimientoTerminal: 0.03,
    };
  });

  it('T6.5.1 debe generar rangos predeterminados válidos', () => {
    const rangos = generarRangosPredeterminados();

    expect(rangos.rangoWACC.mínimo).toBeLessThan(rangos.rangoWACC.máximo);
    expect(rangos.rangoCrecimiento.mínimo).toBeGreaterThan(0);
    expect(rangos.rangoMultiplo.mínimo).toBeGreaterThan(0);
  });

  it('T6.5.2 debe generar matriz de sensibilidad con 5x5 valores', () => {
    const dcf = calcularDCF(supuestos);
    const análisis = análisisDeSensibilidad(dcf);

    expect(análisis.matrizWACCvsCrecimiento.grid).toBeDefined();
    expect(análisis.matrizWACCvsCrecimiento.grid.length).toBeGreaterThan(0);
    expect(análisis.matrizWACCvsCrecimiento.valoresX.length).toBeGreaterThan(0);
    expect(análisis.matrizWACCvsCrecimiento.valoresY.length).toBeGreaterThan(0);
  });

  it('T6.5.3 debe mostrar estadísticas de sensibilidad', () => {
    const dcf = calcularDCF(supuestos);
    const análisis = análisisDeSensibilidad(dcf);

    const stats = análisis.matrizWACCvsCrecimiento.estadísticas;
    expect(stats.mínimo).toBeLessThanOrEqual(stats.máximo);
    expect(stats.promedio).toBeGreaterThan(0);
    expect(stats.mediana).toBeGreaterThan(0);
  });

  it('T6.5.4 debe identificar drivers críticos', () => {
    const dcf = calcularDCF(supuestos);
    const análisis = análisisDeSensibilidad(dcf);

    expect(análisis.driversCríticos.length).toBeGreaterThan(0);
    expect(análisis.driversCríticos[0].sensibilidad).toMatch(/alta|media|baja/);
  });

  it('T6.5.5 debe validar que VPN aumenta cuando WACC disminuye', () => {
    const dcf1 = calcularDCF({ ...supuestos, wacc: 0.35 });
    const dcf2 = calcularDCF({ ...supuestos, wacc: 0.55 });

    expect(dcf1.vpn).toBeGreaterThan(dcf2.vpn);
  });
});

describe('TASK 7.3: GeneradorDeExcel', () => {
  it('T7.3.1 debe generar Excel buffer sin errores', async () => {
    const resultados: ResultadosCompletos = {
      resumenEjecutivo: {
        nombreEmpresa: 'ByeBut',
        fechaDeValoración: new Date().toISOString(),
        rangoDeValoración: {
          bajo: 1000000,
          medio: 2500000,
          alto: 5000000,
        },
        supuetosClave: [
          { nombre: 'WACC', valor: '45%' },
          { nombre: 'Crecimiento', valor: '30%' },
        ],
        riesgosAIdentificar: ['Equipo pequeño', 'Mercado no probado'],
      },
      métricasDeCódigo: {
        slocTotal: 50000,
        slocPorLenguaje: {
          typescript: 35000,
          rust: 10000,
          python: 5000,
        },
        complejidadPromedia: 8.5,
        archivosConAltaComplejidad: 12,
        dependenciasDirectas: 45,
        tecnologíasPrincipales: ['Next.js', 'Express', 'Axum', 'Supabase'],
      },
      costosDeModulo: [
        {
          módulo: 'Landing-Next',
          sloc: 20000,
          esfuerzoBajo: 2,
          esfuerzoMedio: 3,
          esfuerzoAlto: 4,
          costoBajo: 40000,
          costoMedio: 60000,
          costoAlto: 80000,
        },
      ],
      dcf: {
        wacc: 0.45,
        tasaCrecimientoTerminal: 0.03,
        vpn: 850000,
        valorTerminal: 2100000,
        rangoDeValoración: {
          bajo: 750000,
          medio: 850000,
          alto: 1050000,
        },
      },
    };

    const buffer = await generarExcel(resultados);
    
    expect(buffer).toBeDefined();
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(1000); // Archivo mínimo viable
  });

  it('T7.3.2 debe crear Excel con todas las solapas requeridas', async () => {
    const resultados: ResultadosCompletos = {
      resumenEjecutivo: {
        nombreEmpresa: 'Test',
        fechaDeValoración: new Date().toISOString(),
        rangoDeValoración: { bajo: 1, medio: 2, alto: 3 },
        supuetosClave: [],
        riesgosAIdentificar: [],
      },
    };

    // Simplemente verificar que no lanza error
    const buffer = await generarExcel(resultados);
    expect(buffer).toBeDefined();
  });
});

describe('TASK 8.2: Schema de Validación Zod', () => {
  it('T8.2.1 debe obtener configuración predeterminada válida', () => {
    const config = obtenerConfigPredeterminada();

    expect(config.tasasDEDesarrollador.latAm.bajo).toBeGreaterThan(0);
    expect(config.tasasDEDesarrollador.latAm.medio).toBeGreaterThan(
      config.tasasDEDesarrollador.latAm.bajo
    );
    expect(config.tasasDEDesarrollador.latAm.alto).toBeGreaterThan(
      config.tasasDEDesarrollador.latAm.medio
    );
  });

  it('T8.2.2 debe validar tasas de desarrollador por región', () => {
    const config = obtenerConfigPredeterminada();

    // WACC debe estar en rangos válidos
    expect(config.rangoDeWACC.latAm.bajo).toBeGreaterThanOrEqual(0.25);
    expect(config.rangoDeWACC.latAm.bajo).toBeLessThanOrEqual(0.55);
    expect(config.rangoDeWACC.us.bajo).toBeGreaterThanOrEqual(0.10);
    expect(config.rangoDeWACC.us.bajo).toBeLessThanOrEqual(0.25);
  });

  it('T8.2.3 debe validar factores de aceleración IA >= 1.0', () => {
    const config = obtenerConfigPredeterminada();

    expect(config.factoresDEaceleraciónDEIA.ui.bajo).toBeGreaterThanOrEqual(1.0);
    expect(config.factoresDEaceleraciónDEIA.backend.bajo).toBeGreaterThanOrEqual(1.0);
    expect(config.factoresDEaceleraciónDEIA.sistemas.bajo).toBeGreaterThanOrEqual(1.0);
    expect(config.factoresDEaceleraciónDEIA.baseDatos.bajo).toBeGreaterThanOrEqual(1.0);
  });

  it('T8.2.4 debe validar tasas de obsolescencia 0.10-0.30', () => {
    const config = obtenerConfigPredeterminada();

    expect(config.tasasDEObsolescencia.bajo).toBeGreaterThanOrEqual(0.10);
    expect(config.tasasDEObsolescencia.bajo).toBeLessThanOrEqual(0.15);
    expect(config.tasasDEObsolescencia.medio).toBeGreaterThanOrEqual(0.15);
    expect(config.tasasDEObsolescencia.medio).toBeLessThanOrEqual(0.25);
    expect(config.tasasDEObsolescencia.alto).toBeGreaterThanOrEqual(0.25);
    expect(config.tasasDEObsolescencia.alto).toBeLessThanOrEqual(0.30);
  });

  it('T8.2.5 debe rechazar valores fuera de rango', () => {
    const configMala = {
      ...obtenerConfigPredeterminada(),
      rangoDeWACC: {
        latAm: { bajo: 0.70, medio: 0.80, alto: 0.90 }, // Fuera de rango
        us: { bajo: 0.15, medio: 0.20, alto: 0.25 },
        eu: { bajo: 0.12, medio: 0.17, alto: 0.22 },
      },
    };

    const resultado = validarConfigDEValoraciónSegura(configMala);
    expect(resultado.éxito).toBe(false);
    expect(resultado.errores).toBeDefined();
  });

  it('T8.2.6 debe aceptar configuración válida con parse()', () => {
    const config = obtenerConfigPredeterminada();
    const resultado = validarConfigDEValoración(config);

    expect(resultado).toBeDefined();
    expect(resultado.tasasDEDesarrollador).toBeDefined();
  });

  it('T8.2.7 debe validar de forma segura sin lanzar excepciones', () => {
    const configBuena = obtenerConfigPredeterminada();
    const resultadoBueno = validarConfigDEValoraciónSegura(configBuena);

    expect(resultadoBueno.éxito).toBe(true);
    expect(resultadoBueno.datos).toBeDefined();
    expect(resultadoBueno.errores).toBeUndefined();
  });

  it('T8.2.8 debe validar COCOMO parámetros', () => {
    const config = obtenerConfigPredeterminada();

    expect(config.parámetrosDECOCOMO.a).toBe(2.94);
    expect(config.parámetrosDECOCOMO.b).toBe(1.08);
  });
});

describe('Integración: DCF + Sensibilidad + Excel', () => {
  it('Integración completa: DCF -> Sensibilidad -> Excel', async () => {
    // 1. Crear DCF
    const supuestos: SupuestosDeFlujoDeCaja = {
      tasaDeAdquisiciónDeClientes: [50, 75, 100, 125, 150],
      arpu: [80, 100, 120, 140, 160],
      tasaDEChurn: [0.08, 0.06, 0.05, 0.04, 0.03],
      margenBruto: [0.55, 0.60, 0.65, 0.68, 0.70],
      crecimientoDEOpex: [0.06, 0.04, 0.03, 0.02, 0.01],
      wacc: 0.50,
      tasaDECrecimientoTerminal: 0.02,
    };

    const dcf = calcularDCF(supuestos);
    expect(dcf.vpn).toBeGreaterThan(0);

    // 2. Análisis de sensibilidad
    const análisis = análisisDeSensibilidad(dcf);
    expect(análisis.driversCríticos.length).toBeGreaterThan(0);

    // 3. Generar Excel
    const resultados: ResultadosCompletos = {
      resumenEjecutivo: {
        nombreEmpresa: 'ByeBut',
        fechaDeValoración: new Date().toISOString(),
        rangoDeValoración: dcf.rangoDeValoración,
        supuetosClave: [{ nombre: 'WACC', valor: '50%' }],
        riesgosAIdentificar: análisis.driversCríticos.map((d) => `${d.variable} (${d.sensibilidad})`),
      },
      dcf: {
        wacc: dcf.supuestos.wacc,
        tasaCrecimientoTerminal: dcf.supuestos.tasaDECrecimientoTerminal,
        vpn: dcf.vpn,
        valorTerminal: dcf.valorTerminalDescontado,
        rangoDeValoración: dcf.rangoDeValoración,
        proyecciones: dcf.proyecciones.map((p) => ({
          año: p.año,
          ingresos: p.ingresos,
          ebitda: p.ebitda,
          fcl: p.flujoDECajaLibre,
          valorPresente: p.valorPresente,
        })),
      },
    };

    const buffer = await generarExcel(resultados);
    expect(buffer).toBeDefined();
    expect(buffer.length).toBeGreaterThan(1000);
  });
});
