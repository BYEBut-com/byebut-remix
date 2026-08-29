/**
 * Prueba de validación de tipos TypeScript
 */

import { describe, it, expect } from "vitest";

// Importar todos los tipos
import type {
  InfoDelArchivo,
  ResumenPorTipo,
  InventarioDeArchivos,
  Módulo,
  MétricasDeComplejidad,
  SLOCPorLenguaje,
  GrafoDeDependencias,
  InventarioDeTecnologías,
  DatosDeAtribución,
  SobrescrituraDeAtribución,
  AtribuciónEstimada,
  EstimacionesDeEsfuerzo,
  EstimacionesDeCosto,
  AnálisisDeDeudaTécnica,
  CostosDeInfraestructura,
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
  FlujoDeCajaDescontado,
  ValoraciónDEBerkus,
  ValoraciónDeScorecard,
} from "../../src/types";

import { Lenguaje } from "../../src/types";

describe("Tipos TypeScript - Validación de definiciones", () => {
  it("Debe permitir instanciar InfoDelArchivo", () => {
    const archivo: InfoDelArchivo = {
      ruta: "/src/main.ts",
      extensión: ".ts",
      tamaño: 1024,
      lenguaje: "TypeScript",
    };
    expect(archivo.ruta).toBe("/src/main.ts");
  });

  it("Debe permitir instanciar InventarioDeArchivos", () => {
    const inventario: InventarioDeArchivos = {
      archivos: [],
      resumenPorTipo: [
        {
          lenguaje: "TypeScript",
          cantidad: 10,
          tamaño_total: 10240,
        },
      ],
    };
    expect(inventario.archivos).toHaveLength(0);
  });

  it("Debe permitir instanciar MétricasDeComplejidad", () => {
    const métricas: MétricasDeComplejidad = {
      ciclomática: 3.5,
      líneas: 5000,
      archivos: 25,
    };
    expect(métricas.ciclomática).toBe(3.5);
  });

  it("Debe permitir usar Lenguaje enum", () => {
    expect(Lenguaje.TypeScript).toBe("TypeScript");
    expect(Lenguaje.Python).toBe("Python");
    expect(Lenguaje.Rust).toBe("Rust");
  });

  it("Debe permitir instanciar DatosDeAtribución", () => {
    const atribución: DatosDeAtribución = {
      códigoDeFundador: 40,
      códigoAsistidoPorIA: 50,
      códigoDeScaffolding: 10,
    };
    expect(
      atribución.códigoDeFundador +
        atribución.códigoAsistidoPorIA +
        atribución.códigoDeScaffolding
    ).toBe(100);
  });

  it("Debe permitir instanciar EstimacionesDeCosto", () => {
    const costos: EstimacionesDeCosto = {
      bajo: 10000,
      medio: 50000,
      alto: 100000,
      moneda: "USD",
    };
    expect(costos.moneda).toBe("USD");
  });

  it("Debe permitir instanciar ValoraciónDeScorecard", () => {
    const valoración: ValoraciónDeScorecard = {
      baseline: 1000000,
      factores: [{ nombre: "Equipo", porcentaje: 25 }],
      ajuste: 250000,
      total: 1250000,
    };
    expect(valoración.total).toBe(1250000);
  });
});
