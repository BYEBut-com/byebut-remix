import * as fs from 'fs-extra';
import * as path from 'path';
import { Lenguaje } from '../types/scanner';
import { InventarioDeArchivos } from '../types/scanner';

/**
 * Contador de SLOC (Source Lines of Code) con exclusión de comentarios
 */
export function contarSLOC(contenido: string, lenguaje: Lenguaje): number {
  const líneas = contenido.split('\n');
  let sloc = 0;
  let enComentarioDeBloque = false;
  let enDocstring = false;
  
  for (const línea of líneas) {
    const trimmed = línea.trim();
    
    // Saltar líneas vacías
    if (trimmed.length === 0) {
      continue;
    }
    
    // Lógica específica por lenguaje
    switch (lenguaje) {
      case Lenguaje.TypeScript:
      case Lenguaje.JavaScript:
        if (enComentarioDeBloque) {
          if (trimmed.includes('*/')) {
            enComentarioDeBloque = false;
          }
          continue;
        }
        
        if (trimmed.startsWith('/*')) {
          if (!trimmed.includes('*/')) {
            enComentarioDeBloque = true;
          }
          continue;
        }
        
        if (trimmed.startsWith('//')) {
          continue;
        }
        
        sloc++;
        break;
        
      case Lenguaje.Rust:
        if (enComentarioDeBloque) {
          if (trimmed.includes('*/')) {
            enComentarioDeBloque = false;
          }
          continue;
        }
        
        if (trimmed.startsWith('/*')) {
          if (!trimmed.includes('*/')) {
            enComentarioDeBloque = true;
          }
          continue;
        }
        
        if (trimmed.startsWith('//')) {
          continue;
        }
        
        sloc++;
        break;
        
      case Lenguaje.Python:
        if (enDocstring) {
          if (trimmed.includes('"""') || trimmed.includes("'''")) {
            enDocstring = false;
          }
          continue;
        }
        
        if (trimmed.startsWith('"""') || trimmed.startsWith("'''")) {
          if (!trimmed.slice(3).includes(trimmed.slice(0, 3))) {
            enDocstring = true;
          }
          continue;
        }
        
        if (trimmed.startsWith('#')) {
          continue;
        }
        
        sloc++;
        break;
        
      case Lenguaje.SQL:
        if (enComentarioDeBloque) {
          if (trimmed.includes('*/')) {
            enComentarioDeBloque = false;
          }
          continue;
        }
        
        if (trimmed.startsWith('/*')) {
          if (!trimmed.includes('*/')) {
            enComentarioDeBloque = true;
          }
          continue;
        }
        
        if (trimmed.startsWith('--')) {
          continue;
        }
        
        sloc++;
        break;
        
      default:
        // Para YAML, JSON, config: contar todo excepto líneas vacías y comentarios simples
        if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
          continue;
        }
        sloc++;
    }
  }
  
  return sloc;
}

/**
 * T3.3: Medidor de Complejidad Ciclomática
 * 
 * Mide la complejidad ciclomática de un archivo según su lenguaje de programación.
 * Heurística: Contar estructuras de control (if, for, while, case, etc.) y operadores lógicos.
 * 
 * @param contenido - Contenido del archivo como string
 * @param lenguaje - Lenguaje del archivo
 * @returns Complejidad ciclomática (mínimo 1)
 * 
 * Ejemplos:
 * - TypeScript/JavaScript: contar if, for, while, case, &&, ||, ?:, catch
 * - Rust: contar if, match (×2), loop, for, while, &&, ||
 * - Python: contar if, elif, for, while, except
 * - SQL: contar IF, CASE, WHERE, HAVING
 */
export function medirComplejidadCiclomática(contenido: string, lenguaje: Lenguaje): number {
  let complejidad = 1; // Complejidad base
  
  switch (lenguaje) {
    case Lenguaje.TypeScript:
    case Lenguaje.JavaScript:
      // Contar estructuras de control
      const tsIfMatches = (contenido.match(/\bif\s*\(/g) || []).length;
      const tsElseIfMatches = (contenido.match(/\belse\s+if\s*\(/g) || []).length;
      const tsSwitchMatches = (contenido.match(/\bswitch\s*\(/g) || []).length;
      const tsCaseMatches = (contenido.match(/\bcase\s+/g) || []).length;
      const tsForMatches = (contenido.match(/\bfor\s*\(/g) || []).length;
      const tsWhileMatches = (contenido.match(/\bwhile\s*\(/g) || []).length;
      const tsCatchMatches = (contenido.match(/\bcatch\s*\(/g) || []).length;
      const tsLogicalAndMatches = (contenido.match(/&&/g) || []).length;
      const tsLogicalOrMatches = (contenido.match(/\|\|/g) || []).length;
      const tsTernaryMatches = (contenido.match(/\s\?\s/g) || []).length;
      
      complejidad +=
        tsIfMatches +
        tsElseIfMatches +
        tsSwitchMatches +
        tsCaseMatches +
        tsForMatches +
        tsWhileMatches +
        tsCatchMatches +
        Math.floor(tsLogicalAndMatches / 2) +
        Math.floor(tsLogicalOrMatches / 2) +
        Math.floor(tsTernaryMatches / 2);
      break;
      
    case Lenguaje.Rust:
      const rsIfMatches = (contenido.match(/\bif\s+/g) || []).length;
      const rsMatchMatches = (contenido.match(/\bmatch\s+/g) || []).length;
      const rsForMatches = (contenido.match(/\bfor\s+/g) || []).length;
      const rsWhileMatches = (contenido.match(/\bwhile\s+/g) || []).length;
      
      complejidad += rsIfMatches + rsMatchMatches * 2 + rsForMatches + rsWhileMatches;
      break;
      
    case Lenguaje.Python:
      const pyIfMatches = (contenido.match(/\bif\s+/g) || []).length;
      const pyElifMatches = (contenido.match(/\belif\s+/g) || []).length;
      const pyForMatches = (contenido.match(/\bfor\s+/g) || []).length;
      const pyWhileMatches = (contenido.match(/\bwhile\s+/g) || []).length;
      const pyExceptMatches = (contenido.match(/\bexcept\s+/g) || []).length;
      
      complejidad += pyIfMatches + pyElifMatches + pyForMatches + pyWhileMatches + pyExceptMatches;
      break;
      
    case Lenguaje.SQL:
      const sqlIfMatches = (contenido.match(/\bIF\s+/gi) || []).length;
      const sqlCaseMatches = (contenido.match(/\bCASE\s+/gi) || []).length;
      const sqlWhereMatches = (contenido.match(/\bWHERE\s+/gi) || []).length;
      
      complejidad += sqlIfMatches + sqlCaseMatches + sqlWhereMatches;
      break;
  }
  
  return Math.max(1, complejidad);
}

/**
 * Analizar un archivo y retornar métricas
 */
export async function analizarArchivo(
  rutaArchivo: string,
  lenguaje: Lenguaje
): Promise<{
  sloc: number;
  complejidadCiclomática: number;
  esAltaComplejidad: boolean;
}> {
  try {
    const contenido = await fs.readFile(rutaArchivo, 'utf-8');
    
    const sloc = contarSLOC(contenido, lenguaje);
    const complejidad = medirComplejidadCiclomática(contenido, lenguaje);
    const esAltaComplejidad = sloc > 500 || complejidad > 20;
    
    return {
      sloc,
      complejidadCiclomática: complejidad,
      esAltaComplejidad,
    };
  } catch (error) {
    console.warn(`Error al analizar ${rutaArchivo}:`, error);
    return {
      sloc: 0,
      complejidadCiclomática: 1,
      esAltaComplejidad: false,
    };
  }
}

/**
 * Calcular estadísticas de complejidad para un conjunto de archivos
 */
export function calcularEstadísticasDeComplejidad(
  archivoConComplejidad: Array<{ sloc: number; complejidad: number }>
): {
  complejidadPromedio: number;
  complejidadMáxima: number;
  archivosConAltaComplejidad: number;
} {
  if (archivoConComplejidad.length === 0) {
    return {
      complejidadPromedio: 0,
      complejidadMáxima: 0,
      archivosConAltaComplejidad: 0,
    };
  }
  
  const suma = archivoConComplejidad.reduce((total, item) => total + item.complejidad, 0);
  const máxima = Math.max(...archivoConComplejidad.map(item => item.complejidad));
  const conAlta = archivoConComplejidad.filter(
    item => item.sloc > 500 || item.complejidad > 20
  ).length;
  
  return {
    complejidadPromedio: suma / archivoConComplejidad.length,
    complejidadMáxima: máxima,
    archivosConAltaComplejidad: conAlta,
  };
}

/**
 * T3.4: Extractor de dependencias
 * Parsea package.json, Cargo.toml, requirements.txt y detecta migraciones de Supabase
 */
export interface Dependencia {
  nombre: string;
  versión: string;
  tipo: 'directa' | 'dev' | 'peer';
}

export interface GrafoDependenciasExtendido {
  packageJson: Dependencia[];
  cargoToml: Dependencia[];
  requirementsTxt: Dependencia[];
  migracionesSupabase: string[];
}

/**
 * T3.4: Extractor de Dependencias
 * 
 * Parsea package.json, Cargo.toml, requirements.txt y detecta migraciones de Supabase.
 * Función portable: lee contenido desde string, no accede directamente a disco (excepto si está en inventario).
 * 
 * @param inventario - Inventario de archivos del workspace
 * @returns Grafo de dependencias con paquetes npm, Cargo, Python y migraciones SQL
 * 
 * Edge cases manejados:
 * - Archivos ausentes: devuelve array vacío para ese tipo
 * - Versiones con rangos (^, ~, >=): se guardan tal cual
 * - Líneas vacías o comentarios en requirements.txt: ignoradas
 * - Migraciones .DEPRECATED: excluidas automáticamente
 * 
 * Ejemplo de salida:
 * {
 *   packageJson: [{ nombre: "react", versión: "^18.0.0", tipo: "directa" }],
 *   cargoToml: [{ nombre: "tokio", versión: "1.0", tipo: "directa" }],
 *   requirementsTxt: [{ nombre: "psutil", versión: "5.9.0", tipo: "directa" }],
 *   migracionesSupabase: ["20260827_create_table", "20260828_add_column"]
 * }
 */
export function extraerDependencias(inventario: InventarioDeArchivos): GrafoDependenciasExtendido {
  const resultado: GrafoDependenciasExtendido = {
    packageJson: [],
    cargoToml: [],
    requirementsTxt: [],
    migracionesSupabase: [],
  };

  // Buscar y parsear package.json
  const packageJsonArchivo = inventario.archivos.find(a => a.ruta.endsWith('package.json'));
  if (packageJsonArchivo) {
    try {
      const contenido = fs.readFileSync(packageJsonArchivo.ruta, 'utf-8');
      const json = JSON.parse(contenido);
      
      // Procesar dependencies
      if (json.dependencies) {
        Object.entries(json.dependencies).forEach(([nombre, versión]: [string, any]) => {
          resultado.packageJson.push({ nombre, versión: versión as string, tipo: 'directa' });
        });
      }
      
      // Procesar devDependencies
      if (json.devDependencies) {
        Object.entries(json.devDependencies).forEach(([nombre, versión]: [string, any]) => {
          resultado.packageJson.push({ nombre, versión: versión as string, tipo: 'dev' });
        });
      }
      
      // Procesar peerDependencies
      if (json.peerDependencies) {
        Object.entries(json.peerDependencies).forEach(([nombre, versión]: [string, any]) => {
          resultado.packageJson.push({ nombre, versión: versión as string, tipo: 'peer' });
        });
      }
    } catch (error) {
      console.warn('Error al parsear package.json:', error);
    }
  }

  // Buscar y parsear Cargo.toml
  const cargoTomlArchivo = inventario.archivos.find(a => a.ruta.endsWith('Cargo.toml'));
  if (cargoTomlArchivo) {
    try {
      const contenido = fs.readFileSync(cargoTomlArchivo.ruta, 'utf-8');
      
      // Parseo simple de TOML (buscar secciones [dependencies] y [dev-dependencies])
      const dependenciasSección = extraerSecciónTOML(contenido, 'dependencies');
      dependenciasSección.forEach(dep => {
        resultado.cargoToml.push({ ...dep, tipo: 'directa' });
      });
      
      const devDependenciasSección = extraerSecciónTOML(contenido, 'dev-dependencies');
      devDependenciasSección.forEach(dep => {
        resultado.cargoToml.push({ ...dep, tipo: 'dev' });
      });
    } catch (error) {
      console.warn('Error al parsear Cargo.toml:', error);
    }
  }

  // Buscar y parsear requirements.txt
  const requirementsArchivo = inventario.archivos.find(a => a.ruta.endsWith('requirements.txt'));
  if (requirementsArchivo) {
    try {
      const contenido = fs.readFileSync(requirementsArchivo.ruta, 'utf-8');
      const líneas = contenido.split('\n');
      
      líneas.forEach(línea => {
        const trimmed = línea.trim();
        // Ignorar líneas vacías y comentarios
        if (!trimmed || trimmed.startsWith('#')) {
          return;
        }
        
        // Parsear formato "paquete==versión"
        const match = trimmed.match(/^([a-zA-Z0-9_-]+)(?:==|>=|<=|>|<|~=)?(.*)$/);
        if (match) {
          const nombre = match[1];
          const versión = match[2] || '';
          resultado.requirementsTxt.push({ nombre, versión, tipo: 'directa' });
        }
      });
    } catch (error) {
      console.warn('Error al parsear requirements.txt:', error);
    }
  }

  // Detectar migraciones de Supabase
  const migracionesDirectorio = inventario.archivos.filter(a => 
    a.ruta.includes('supabase/migrations') && 
    a.ruta.endsWith('.sql') &&
    !a.ruta.includes('.DEPRECATED')
  );
  
  resultado.migracionesSupabase = migracionesDirectorio.map(a => 
    path.basename(a.ruta, '.sql')
  );

  return resultado;
}

/**
 * Helper: Extraer sección TOML simple
 */
function extraerSecciónTOML(contenido: string, nombreSección: string): Dependencia[] {
  const resultado: Dependencia[] = [];
  const sección = `[${nombreSección}]`;
  const startIndex = contenido.indexOf(sección);
  
  if (startIndex === -1) {
    return resultado;
  }
  
  const endIndex = contenido.indexOf('[', startIndex + sección.length);
  const secciónContenido = endIndex === -1 
    ? contenido.slice(startIndex + sección.length) 
    : contenido.slice(startIndex + sección.length, endIndex);
  
  const líneas = secciónContenido.split('\n');
  líneas.forEach(línea => {
    const trimmed = línea.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return;
    }
    
    // Parsear formato "nombre = "versión""
    const match = trimmed.match(/^([a-zA-Z0-9_-]+)\s*=\s*["\']([^"\']*)["\']$/);
    if (match) {
      resultado.push({
        nombre: match[1],
        versión: match[2],
        tipo: 'directa'
      });
    }
  });
  
  return resultado;
}

/**
 * T3.5: Detector de tecnologías
 * Mapea paquetes a tecnologías y detecta patrones arquitectónicos
 */
export interface Tecnología {
  nombre: string;
  fuente: 'npm' | 'cargo' | 'pip' | 'patrón';
  versión?: string;
}

export interface InventarioDeTecnologíasExtendido {
  tecnologías: Tecnología[];
  patronesArquitectónicos: string[];
}

/**
 * T3.5: Detector de Tecnologías
 * 
 * Mapea paquetes a tecnologías y detecta patrones arquitectónicos basados en dependencias.
 * Usa heurísticas: si hay express + supabase → "Supabase Auth (Express)", etc.
 * 
 * @param dependencias - Grafo de dependencias (NPM, Cargo, Python)
 * @returns Inventario de tecnologías con frameworks, librerías y patrones
 * 
 * Mapeos implementados:
 * - NPM: react, next, express, zod, ioredis, @supabase/supabase-js, pg, vitest, etc.
 * - Cargo: axum, tokio, serde, sqlx, tracing
 * - Python: django, flask, psycopg2, requests, pytest
 * 
 * Patrones detectados:
 * - React SPA (si React pero no Next.js)
 * - Next.js Full Stack (si Next.js)
 * - Express REST API (si Express)
 * - Supabase Postgres (si Postgres + Supabase)
 * - Redis Cache (si ioredis)
 * - Vitest Testing, Jest Testing, Pytest Testing
 * 
 * Ejemplo:
 * {
 *   tecnologías: [
 *     { nombre: "React", fuente: "npm", versión: "18.0.0" },
 *     { nombre: "Express", fuente: "npm", versión: "4.18.0" }
 *   ],
 *   patronesArquitectónicos: ["React SPA", "Express REST API"]
 * }
 */
export function detectarTecnologías(
  dependencias: GrafoDependenciasExtendido
): InventarioDeTecnologíasExtendido {
  const tecnologías: Tecnología[] = [];
  const patronesSet = new Set<string>();
  
  // Mapeo de paquetes a tecnologías (NPM)
  const mapeoNpm: { [key: string]: string } = {
    'react': 'React',
    '@react/core': 'React',
    'next': 'Next.js',
    'next.js': 'Next.js',
    'express': 'Express',
    'zod': 'Zod',
    'ioredis': 'Redis (ioredis)',
    '@supabase/supabase-js': 'Supabase',
    'pg': 'PostgreSQL',
    'vitest': 'Vitest',
    'jest': 'Jest',
    'typescript': 'TypeScript',
    'axios': 'Axios',
    'webpack': 'Webpack',
    'vite': 'Vite',
  };
  
  // Mapeo de Cargo (Rust)
  const mapeoRust: { [key: string]: string } = {
    'axum': 'Axum',
    'tokio': 'Tokio',
    'serde': 'Serde',
    'sqlx': 'SQLx',
    'tracing': 'Tracing',
  };
  
  // Mapeo de Python
  const mapeoPython: { [key: string]: string } = {
    'django': 'Django',
    'flask': 'Flask',
    'psycopg2': 'Psycopg2',
    'requests': 'Requests',
    'pytest': 'Pytest',
  };
  
  // Procesar dependencias NPM
  dependencias.packageJson.forEach(dep => {
    const nombreLower = dep.nombre.toLowerCase();
    const tecnología = mapeoNpm[nombreLower] || dep.nombre;
    
    // Evitar duplicados
    if (!tecnologías.find(t => t.nombre === tecnología && t.fuente === 'npm')) {
      tecnologías.push({
        nombre: tecnología,
        fuente: 'npm',
        versión: dep.versión,
      });
    }
  });
  
  // Procesar dependencias Rust
  dependencias.cargoToml.forEach(dep => {
    const nombreLower = dep.nombre.toLowerCase();
    const tecnología = mapeoRust[nombreLower] || dep.nombre;
    
    if (!tecnologías.find(t => t.nombre === tecnología && t.fuente === 'cargo')) {
      tecnologías.push({
        nombre: tecnología,
        fuente: 'cargo',
        versión: dep.versión,
      });
    }
  });
  
  // Procesar dependencias Python
  dependencias.requirementsTxt.forEach(dep => {
    const nombreLower = dep.nombre.toLowerCase().replace('-', '_');
    const tecnología = mapeoPython[nombreLower] || dep.nombre;
    
    if (!tecnologías.find(t => t.nombre === tecnología && t.fuente === 'pip')) {
      tecnologías.push({
        nombre: tecnología,
        fuente: 'pip',
        versión: dep.versión,
      });
    }
  });
  
  // Detectar patrones arquitectónicos basados en combinaciones de tecnologías
  const tienePostgres = tecnologías.some(t => t.nombre === 'PostgreSQL');
  const tieneSupabase = tecnologías.some(t => t.nombre === 'Supabase');
  const tieneExpress = tecnologías.some(t => t.nombre === 'Express');
  const tieneReact = tecnologías.some(t => t.nombre === 'React');
  const tieneNext = tecnologías.some(t => t.nombre === 'Next.js');
  const tieneRedis = tecnologías.some(t => t.nombre.includes('Redis'));
  const tieneAxum = tecnologías.some(t => t.nombre === 'Axum');
  
  if (tieneReact && !tieneNext) {
    patronesSet.add('React SPA');
  }
  
  if (tieneNext) {
    patronesSet.add('Next.js Full Stack');
  }
  
  if (tieneExpress) {
    patronesSet.add('Express REST API');
  }
  
  if (tienePostgres && tieneSupabase) {
    patronesSet.add('Supabase Postgres');
    patronesSet.add('PostgreSQL + RLS');
  }
  
  if (tieneExpress && tieneSupabase) {
    patronesSet.add('Supabase Auth (Express)');
  }
  
  if (tieneRedis) {
    patronesSet.add('Redis Cache');
  }
  
  if (tieneAxum) {
    patronesSet.add('Rust Async WebServer');
  }
  
  // Detectar testing
  if (tecnologías.some(t => t.nombre === 'Vitest')) {
    patronesSet.add('Vitest Testing');
  }
  
  if (tecnologías.some(t => t.nombre === 'Jest')) {
    patronesSet.add('Jest Testing');
  }
  
  if (tecnologías.some(t => t.nombre === 'Pytest')) {
    patronesSet.add('Pytest Testing');
  }
  
  return {
    tecnologías,
    patronesArquitectónicos: Array.from(patronesSet),
  };
}

/**
 * T3.6: Agregador de métricas por módulo y lenguaje
 */
export interface MétricasPorMódulo {
  nombreMódulo: string;
  totalSLOC: number;
  complejidadPromedio: number;
  archivosConAltaComplejidad: number;
  lenguajes: Record<string, number>; // { typescript: 10, rust: 2, ... }
  tamaño: number; // bytes
  archivos: number;
}

/**
 * T3.6: Agregador de Métricas por Módulo y Lenguaje
 * 
 * Suma SLOC, complejidad, conteos por lenguaje a nivel de módulo.
 * Genera estadísticas agregadas para facilitar análisis de costo por componente.
 * 
 * @param módulos - Array de módulos con sus archivos analizados
 * @returns Array de métricas agregadas por módulo
 * 
 * Cálculos:
 * - totalSLOC: suma de SLOC de todos los archivos
 * - complejidadPromedio: promedio aritmético de complejidad ciclomática
 * - archivosConAltaComplejidad: cuenta archivos con SLOC > 500 O complejidad > 20
 * - lenguajes: histograma de cantidad de archivos por lenguaje
 * - tamaño: suma total en bytes
 * 
 * Ejemplo:
 * {
 *   nombreMódulo: "landing-next",
 *   totalSLOC: 10000,
 *   complejidadPromedio: 3.2,
 *   archivosConAltaComplejidad: 5,
 *   lenguajes: { "TypeScript": 50, "Python": 5 },
 *   tamaño: 1000000,
 *   archivos: 55
 * }
 */
export function agregarMétricasPorMódulo(
  módulos: Array<{
    nombre: string;
    archivos: Array<{
      ruta: string;
      lenguaje: Lenguaje;
      sloc: number;
      complejidadCiclomática: number;
      tamaño: number;
    }>;
  }>
): MétricasPorMódulo[] {
  return módulos.map(módulo => {
    const archivos = módulo.archivos;
    
    if (archivos.length === 0) {
      return {
        nombreMódulo: módulo.nombre,
        totalSLOC: 0,
        complejidadPromedio: 0,
        archivosConAltaComplejidad: 0,
        lenguajes: {},
        tamaño: 0,
        archivos: 0,
      };
    }
    
    // Sumar SLOC
    const totalSLOC = archivos.reduce((sum, a) => sum + a.sloc, 0);
    
    // Promediar complejidad
    const complejidadPromedio = archivos.length > 0
      ? archivos.reduce((sum, a) => sum + a.complejidadCiclomática, 0) / archivos.length
      : 0;
    
    // Contar archivos con alta complejidad
    const archivosConAltaComplejidad = archivos.filter(
      a => a.sloc > 500 || a.complejidadCiclomática > 20
    ).length;
    
    // Histograma de lenguajes
    const lenguajes: Record<string, number> = {};
    archivos.forEach(a => {
      const lenguajeStr = a.lenguaje as string;
      lenguajes[lenguajeStr] = (lenguajes[lenguajeStr] || 0) + 1;
    });
    
    // Tamaño total
    const tamaño = archivos.reduce((sum, a) => sum + a.tamaño, 0);
    
    return {
      nombreMódulo: módulo.nombre,
      totalSLOC,
      complejidadPromedio: Math.round(complejidadPromedio * 100) / 100,
      archivosConAltaComplejidad,
      lenguajes,
      tamaño,
      archivos: archivos.length,
    };
  });
}

/**
 * T3.7: Exportador de resultados a JSON
 */
export interface ResultadosDelAnálisis {
  timestamp: string;
  workspace: string;
  resumen: {
    totalArchivos: number;
    totalSLOC: number;
    totalTamaño: number;
    lenguajes: Record<string, number>;
  };
  módulos: MétricasPorMódulo[];
  dependencias: {
    npm: Dependencia[];
    cargo: Dependencia[];
    pip: Dependencia[];
  };
  tecnologías: Tecnología[];
  patronesArquitectónicos: string[];
  análisisDeComplejidad: {
    archivosConAltaComplejidad: Array<{ ruta: string; complejidad: number }>;
    complejidadPromedio: number;
    complejidadMáxima: number;
  };
}

/**
 * T3.7: Exportador de Resultados a JSON Estructurado
 * 
 * Serializa todos los resultados del análisis a JSON válido y formateado.
 * Garantiza determinismo: mismo input → mismo output (fechas fijas en tests).
 * 
 * @param análisis - Objeto ResultadosDelAnálisis completo
 * @returns JSON string formateado con indentación de 2 espacios
 * 
 * Estructura del JSON:
 * {
 *   timestamp: "2024-08-27T10:00:00Z",
 *   workspace: "/path/to/workspace",
 *   resumen: { totalArchivos, totalSLOC, totalTamaño, lenguajes },
 *   módulos: [{ nombreMódulo, totalSLOC, complejidad, ... }],
 *   dependencias: { npm, cargo, pip },
 *   tecnologías: [{ nombre, fuente, versión }],
 *   patronesArquitectónicos: ["React SPA", ...],
 *   análisisDeComplejidad: { archivosConAltaComplejidad, promedio, máxima }
 * }
 * 
 * Garantías:
 * - JSON válido y parseable
 * - Números precisos (no strings)
 * - Fechas en ISO 8601
 * - Indentación consistente (2 espacios)
 */
export function exportarResultados(análisis: ResultadosDelAnálisis): string {
  return JSON.stringify(análisis, null, 2);
}

/**
 * Helper: Construir ResultadosDelAnálisis desde componentes separados
 * 
 * Agregador de alto nivel que combina inventario, módulos, dependencias y tecnologías
 * en una estructura única lista para exportar a JSON.
 * 
 * @param workspace - Ruta del workspace analizado
 * @param inventario - Inventario de archivos del workspace
 * @param módulos - Métricas agregadas por módulo (output de agregarMétricasPorMódulo)
 * @param dependencias - Grafo de dependencias (output de extraerDependencias)
 * @param tecnologíasInfo - Inventario de tecnologías (output de detectarTecnologías)
 * @param archivosConAltaComplejidad - Array de archivos con complejidad > 20
 * @returns ResultadosDelAnálisis con todos los campos completados
 * 
 * Cálculos realizados:
 * - Resumen: totalArchivos, totalSLOC, totalTamaño, histograma de lenguajes
 * - Complejidad: promedio, máxima
 * - Timestamp: fecha/hora actual en ISO 8601
 */
export function construirResultadosDelAnálisis(
  workspace: string,
  inventario: InventarioDeArchivos,
  módulos: MétricasPorMódulo[],
  dependencias: GrafoDependenciasExtendido,
  tecnologíasInfo: InventarioDeTecnologíasExtendido,
  archivosConAltaComplejidad: Array<{ ruta: string; complejidad: number }>
): ResultadosDelAnálisis {
  // Calcular resumen
  const totalArchivos = inventario.archivos.length;
  const totalSLOC = inventario.archivos.reduce((sum, a) => sum + (a.sloc || 0), 0);
  const totalTamaño = inventario.archivos.reduce((sum, a) => sum + (a.tamaño || 0), 0);
  
  // Contar lenguajes
  const lenguajes: Record<string, number> = {};
  inventario.archivos.forEach(a => {
    const lenguajeStr = a.lenguaje as string;
    lenguajes[lenguajeStr] = (lenguajes[lenguajeStr] || 0) + 1;
  });
  
  // Calcular complejidad promedio
  const complejidadPromedio = inventario.archivos.length > 0
    ? inventario.archivos.reduce((sum, a) => sum + (a.complejidadCiclomática || 1), 0) / 
      inventario.archivos.length
    : 0;
  
  // Complejidad máxima
  const complejidadMáxima = inventario.archivos.length > 0
    ? Math.max(...inventario.archivos.map(a => a.complejidadCiclomática || 1))
    : 0;
  
  return {
    timestamp: new Date().toISOString(),
    workspace,
    resumen: {
      totalArchivos,
      totalSLOC,
      totalTamaño,
      lenguajes,
    },
    módulos,
    dependencias: {
      npm: dependencias.packageJson,
      cargo: dependencias.cargoToml,
      pip: dependencias.requirementsTxt,
    },
    tecnologías: tecnologíasInfo.tecnologías,
    patronesArquitectónicos: tecnologíasInfo.patronesArquitectónicos,
    análisisDeComplejidad: {
      archivosConAltaComplejidad,
      complejidadPromedio: Math.round(complejidadPromedio * 100) / 100,
      complejidadMáxima,
    },
  };
}
