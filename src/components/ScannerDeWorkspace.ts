import * as fs from 'fs-extra';
import * as path from 'path';
import { InfoDelArchivo, InventarioDeArchivos, Lenguaje, Módulo } from '../types/scanner';
import { detectarMódulos as detectarMódulosImpl } from './DetectorDeModulos';

const EXTENSIONES_POR_LENGUAJE: Record<string, Lenguaje> = {
  '.ts': Lenguaje.TypeScript,
  '.tsx': Lenguaje.TypeScript,
  '.js': Lenguaje.JavaScript,
  '.jsx': Lenguaje.JavaScript,
  '.rs': Lenguaje.Rust,
  '.py': Lenguaje.Python,
  '.sql': Lenguaje.SQL,
  '.yaml': Lenguaje.Configuración,
  '.yml': Lenguaje.Configuración,
  '.json': Lenguaje.Configuración,
  '.md': Lenguaje.Configuración,
};

const EXCLUSIONES_POR_DEFECTO = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'vendor',
  'migrations.DEPRECATED',
  '.next',
  '.venv',
  '__pycache__',
  'target',
  '.env*',
  '*.log',
  '.coverage',
  'htmlcov',
];

function debeExcluirse(rutaRelativa: string, exclusiones: string[]): boolean {
  const partes = rutaRelativa.split(path.sep);
  
  for (const exclusión of exclusiones) {
    // Coincidencia exacta de carpeta
    if (partes.some(parte => parte === exclusión)) {
      return true;
    }
    
    // Coincidencia con comodines simples
    if (exclusión.includes('*')) {
      const regex = exclusión.replace(/\./g, '\\.').replace(/\*/g, '.*');
      if (new RegExp(`^${regex}$`).test(rutaRelativa)) {
        return true;
      }
    }
  }
  
  return false;
}

function obtenerLenguaje(rutaArchivo: string): Lenguaje | null {
  const extensión = path.extname(rutaArchivo).toLowerCase();
  return EXTENSIONES_POR_LENGUAJE[extensión] || null;
}

async function escanearWorkspaceRecursivo(
  raíz: string,
  rutaActual: string,
  exclusiones: string[],
  archivos: InfoDelArchivo[]
): Promise<void> {
  try {
    const entradas = await fs.readdir(rutaActual, { withFileTypes: true });
    
    for (const entrada of entradas) {
      const rutaCompleta = path.join(rutaActual, entrada.name);
      const rutaRelativa = path.relative(raíz, rutaCompleta);
      
      if (debeExcluirse(rutaRelativa, exclusiones)) {
        continue;
      }
      
      if (entrada.isDirectory()) {
        await escanearWorkspaceRecursivo(raíz, rutaCompleta, exclusiones, archivos);
      } else if (entrada.isFile()) {
        const lenguaje = obtenerLenguaje(entrada.name);
        
        if (lenguaje) {
          const stats = await fs.stat(rutaCompleta);
          
          archivos.push({
            ruta: rutaRelativa,
            rutaCompleta,
            lenguaje,
            tamaño: stats.size,
            creado: stats.birthtime,
            modificado: stats.mtime,
          });
        }
      }
    }
  } catch (error) {
    console.warn(`Error al escanear ${rutaActual}:`, error);
  }
}

export async function escanearWorkspace(
  raíz: string,
  exclusionesPersonalizadas?: string[]
): Promise<InventarioDeArchivos> {
  const exclusiones = [...EXCLUSIONES_POR_DEFECTO, ...(exclusionesPersonalizadas || [])];
  const archivos: InfoDelArchivo[] = [];
  
  const raízNormalizada = path.resolve(raíz);
  
  if (!fs.existsSync(raízNormalizada)) {
    throw new Error(`Raíz del workspace no existe: ${raízNormalizada}`);
  }
  
  await escanearWorkspaceRecursivo(raízNormalizada, raízNormalizada, exclusiones, archivos);
  
  // Computar resumen
  const resumenPorLenguaje: Record<Lenguaje, number> = {
    [Lenguaje.TypeScript]: 0,
    [Lenguaje.JavaScript]: 0,
    [Lenguaje.Rust]: 0,
    [Lenguaje.Python]: 0,
    [Lenguaje.SQL]: 0,
    [Lenguaje.Configuración]: 0,
  };
  
  let totalArchivos = 0;
  let totalTamaño = 0;
  
  for (const archivo of archivos) {
    resumenPorLenguaje[archivo.lenguaje]++;
    totalArchivos++;
    totalTamaño += archivo.tamaño;
  }
  
  return {
    archivos,
    resumen: {
      totalArchivos,
      totalTamaño,
      archivoPorLenguaje: resumenPorLenguaje,
      exclusionesAplicadas: exclusiones,
    },
  };
}

/**
 * Detecta módulos principales en el inventario
 * @param inventario Inventario de archivos escaneado
 * @returns Array de módulos detectados
 */
export function detectarMódulos(inventario: InventarioDeArchivos): Módulo[] {
  return detectarMódulosImpl(inventario);
}

export async function detectarMódulosDesdeDisco(
  inventario: InventarioDeArchivos
): Promise<Map<string, InfoDelArchivo[]>> {
  const módulos = new Map<string, InfoDelArchivo[]>();
  
  // Módulos conocidos y sus patrones de ruta
  const patronesDeMódulos: Record<string, RegExp> = {
    'Landing-Next': /^landing-next\//i,
    'Express-Backend': /^server\//i,
    'Rust-Sidecar': /^rust-sidecar\//i,
    'Python-Device-Agent': /^device-agent\//i,
    'Supabase-Schema': /^supabase\//i,
    'Infrastructure': /^(\.kiro|\.github|\.vercel|docker|k6|scripts)\//i,
    'Otros': /^/,
  };
  
  for (const archivo of inventario.archivos) {
    let asignado = false;
    
    for (const [nombreMódulo, patrón] of Object.entries(patronesDeMódulos)) {
      if (patrón.test(archivo.ruta)) {
        if (!módulos.has(nombreMódulo)) {
          módulos.set(nombreMódulo, []);
        }
        módulos.get(nombreMódulo)!.push(archivo);
        asignado = true;
        break;
      }
    }
    
    if (!asignado) {
      if (!módulos.has('Otros')) {
        módulos.set('Otros', []);
      }
      módulos.get('Otros')!.push(archivo);
    }
  }
  
  return módulos;
}

export { EXTENSIONES_POR_LENGUAJE, EXCLUSIONES_POR_DEFECTO };
export type { Módulo } from '../types/scanner';
