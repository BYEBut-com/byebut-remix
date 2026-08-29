/**
 * Índice central de tipos TypeScript
 * Exporta todos los tipos definidos en los módulos especializados
 */

// Scanner types
export type { InfoDelArchivo, ResumenDeEscaneo, InventarioDeArchivos, Módulo } from "./scanner";
export { Lenguaje } from "./scanner";

// Attribution types
export type {
  DatosDeAtribución,
  SobrescrituraDeAtribución,
  AtribuciónEstimada,
} from "./attribution";

// Costs types
export type {
  EstimacionesDeEsfuerzo,
  EstimacionesDeCosto,
  AnálisisDeDeudaTécnica,
  CostosDeInfraestructura,
  ProblemaDeDeudaTécnica,
} from "./costs";

// Valuation types
export type {
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
  FlujoDeCajaDescontado,
  ValoraciónDEBerkus,
  ValoraciónDeScorecard,
} from "./valuation";
