import * as path from 'path';
import {
  InventarioDeArchivos,
  InfoDelArchivo,
  Módulo,
  Lenguaje,
  EstadísticasDelMódulo,
} from '../types/scanner';

/**
 * Mapeo de prefijos de ruta a nombres de módulo
 */
const PATRONES_DE_MÓDULOS: Record<
  "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro",
  RegExp
> = {
  'landing-next': /^landing-next\//i,
  'server': /^server\//i,
  'rust-sidecar': /^rust-sidecar\//i,
  'device-agent': /^device-agent\//i,
  'supabase': /^supabase\//i,
  '.kiro': /^\.kiro\//i,
};

/**
 * Obtiene el nombre del módulo basado en la ruta del archivo
 * @param ruta Ruta relativa del archivo normalizada
 * @returns Nombre del módulo correspondiente
 */
export function obtenerNombreDeModulo(
  ruta: string
): "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro" | "otros" {
  const rutaNormalizada = path.normalize(ruta).replace(/\\/g, '/');
  
  for (const [nombreMódulo, patrón] of Object.entries(PATRONES_DE_MÓDULOS)) {
    if (patrón.test(rutaNormalizada)) {
      return nombreMódulo as any;
    }
  }
  
  return 'otros';
}

/**
 * Calcula estadísticas de un conjunto de archivos
 * @param archivos Lista de archivos del módulo
 * @returns Estadísticas agregadas del módulo
 */
export function calcularEstadísticasDelMódulo(archivos: InfoDelArchivo[]): EstadísticasDelMódulo {
  const porLenguaje: Record<string, number> = {};
  let tamaño = 0;
  
  for (const archivo of archivos) {
    // Contar por lenguaje
    const lenguajeStr = archivo.lenguaje.toString();
    porLenguaje[lenguajeStr] = (porLenguaje[lenguajeStr] || 0) + 1;
    
    // Sumar tamaño
    tamaño += archivo.tamaño;
  }
  
  return {
    total: archivos.length,
    porLenguaje,
    tamaño,
  };
}

/**
 * Obtiene la raíz del módulo basada en su nombre
 * @param nombreMódulo Nombre del módulo
 * @returns Ruta raíz esperada del módulo
 */
export function obtenerRaízDelMódulo(
  nombreMódulo: "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro" | "otros"
): string {
  switch (nombreMódulo) {
    case 'landing-next':
      return 'landing-next';
    case 'server':
      return 'server';
    case 'rust-sidecar':
      return 'rust-sidecar';
    case 'device-agent':
      return 'device-agent';
    case 'supabase':
      return 'supabase';
    case '.kiro':
      return '.kiro';
    case 'otros':
      return 'otros';
    default:
      return 'otros';
  }
}

/**
 * Detecta módulos principales en el inventario de archivos
 * Agrupa archivos por módulo según sus rutas
 * 
 * @param inventario Inventario de archivos escaneado
 * @returns Array de módulos detectados con estadísticas
 * 
 * @example
 * const inventario = await escanearWorkspace('/ruta/workspace');
 * const módulos = detectarMódulos(inventario);
 * // módulos contiene arrays con landing-next, server, rust-sidecar, etc.
 */
export function detectarMódulos(inventario: InventarioDeArchivos): Módulo[] {
  // Map temporal para agrupar archivos por módulo
  const módulosMap = new Map<
    "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro" | "otros",
    InfoDelArchivo[]
  >();
  
  // Inicializar los módulos conocidos con arrays vacíos
  const módulosConocidos: Array<
    "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro"
  > = ['landing-next', 'server', 'rust-sidecar', 'device-agent', 'supabase', '.kiro'];
  
  for (const nombreMódulo of módulosConocidos) {
    módulosMap.set(nombreMódulo, []);
  }
  módulosMap.set('otros', []);
  
  // Agrupar archivos por módulo
  for (const archivo of inventario.archivos) {
    const nombreMódulo = obtenerNombreDeModulo(archivo.ruta);
    const archivosDelMódulo = módulosMap.get(nombreMódulo) || [];
    archivosDelMódulo.push(archivo);
    módulosMap.set(nombreMódulo, archivosDelMódulo);
  }
  
  // Construir array de módulos con estadísticas, solo incluir módulos con archivos
  const módulos: Módulo[] = [];
  
  for (const [nombreMódulo, archivos] of módulosMap.entries()) {
    // Incluir solo módulos que tienen archivos
    if (archivos.length > 0) {
      const raíz = obtenerRaízDelMódulo(nombreMódulo);
      const estadísticas = calcularEstadísticasDelMódulo(archivos);
      
      módulos.push({
        nombre: nombreMódulo,
        raíz,
        archivos,
        estadísticas,
      });
    }
  }
  
  return módulos;
}

export { PATRONES_DE_MÓDULOS };
