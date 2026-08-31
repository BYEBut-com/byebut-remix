/**
 * Types for Scanner component
 */
import type { AtribuciónEstimada, MetadatosDeGit } from './attribution';

export type Lenguaje = 'typescript' | 'javascript' | 'rust' | 'python' | 'sql' | 'config' | 'otro';

export interface InfoDelArchivo {
  ruta: string;
  extensión: string;
  tamaño: number;
  lenguaje: string;
  sloc?: number;
  complejidad?: number;
  complejidadCiclomática?: number;
  atribución?: AtribuciónEstimada;
  metadatosDeGit?: MetadatosDeGit;
  esManualmenteSobrescrito?: boolean;
  contenido?: string;
}

export interface ResultadosDelScanner {
  archivos: InfoDelArchivo[];
  totalArchivos: number;
  totalSLOC: number;
  tiempoDeEscaneoMs: number;
}
