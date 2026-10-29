/**
 * Índice central de tipos TypeScript
 * Exporta todos los tipos definidos en los módulos especializados
 */
export type { InfoDelArchivo, ResumenDeEscaneo, InventarioDeArchivos, Módulo } from './scanner';
export { Lenguaje } from './scanner';
export type {
  DatosDeAtribución,
  SobrescrituraDeAtribución,
  AtribuciónEstimada,
} from './attribution';
export type {
  EstimacionesDeEsfuerzo,
  EstimacionesDeCosto,
  AnálisisDeDeudaTécnica,
  CostosDeInfraestructura,
} from './costs';
export type {
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
  FlujoDeCajaDescontado,
  ValoraciónDEBerkus,
  ValoraciónDeScorecard,
} from './valuation';
