/**
 * WorkspaceScanner — Scanner real del workspace para el pipeline de valoración
 *
 * Reemplaza los stubs inline del orchestrator. Produce en una sola pasada:
 * - SLOC por lenguaje y por módulo (directorio top-level)
 * - Conteos de componentes funcionales (endpoints, tablas, servicios externos,
 *   pantallas, reportes) que alimentan la estimación de Function Points
 * - Problemas de deuda técnica heurísticos (TODO/FIXME, deprecated, seguridad)
 * - Muestra estratificada de archivos para análisis de atribución
 *
 * Todo es determinista: mismas entradas → mismos outputs.
 */

import * as fs from 'fs';
import * as path from 'path';
import type { InfoDelArchivo } from '../types/scanner';
import type { ProblemaDeDeudaTécnica } from '../types/costs';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ConteosFuncionales {
  endpointsGet: number;
  endpointsPost: number;
  endpointsPut: number;
  endpointsDelete: number;
  endpointsPatch: number;
  endpointsTotal: number;
  tablasBaseDatos: number;
  serviciosExternos: number;
  pantallasInput: number;
  reportesExportacion: number;
}

export interface ResultadosDelWorkspace {
  archivos: InfoDelArchivo[];
  totalArchivos: number;
  totalSLOC: number;
  slocPorLenguaje: Record<string, number>;
  slocPorModulo: Record<string, number>;
  conteos: ConteosFuncionales;
  problemasDeuda: ProblemaDeDeudaTécnica[];
  muestraAtribución: InfoDelArchivo[];
  tieneGit: boolean;
  /** true si la lista de problemas de deuda se truncó por el tope MAX_PROBLEMAS_DEUDA */
  deudaTruncada: boolean;
  tiempoDeEscaneoMs: number;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const EXTENSIONES: Record<string, string> = {
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.py': 'python',
  '.rs': 'rust',
  '.go': 'go',
  '.sql': 'sql',
  '.sol': 'solidity',
  '.css': 'css',
  '.scss': 'css',
  '.html': 'markup',
  '.vue': 'vue',
  '.svelte': 'svelte',
};

const EXCLUSIONES = new Set([
  'node_modules',
  'dist',
  'build',
  '.next',
  'target',
  '.git',
  '__pycache__',
  '.venv',
  'venv',
  'vendor',
  'coverage',
  '.turbo',
  'out',
  '.vercel',
  '.cache',
  'migrations.deprecated',
  'reports',
  'logs',
]);

const MAX_PROBLEMAS_DEUDA = 1500;
const MAX_MUESTRA_ATRIBUCION = 80;
const MAX_SLOC_POR_ARCHIVO_MUESTRA = 200_000;

const REGEX_ENDPOINT =
  /(?:router|app|server|fastify|api)\.(get|post|put|delete|patch|head|options)\s*\(/gi;
const REGEX_TABLA = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`]?(\w+)["'`]?/gi;
const REGEX_DOMINIO = /https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const DOMINIOS_IGNORADOS = new Set([
  'localhost',
  '127.0.0.1',
  'schemas.openxmlformats.org',
  'www.w3.org',
]);

const PATRONES_DEUDA: Array<{
  regex: RegExp;
  severidad: ProblemaDeDeudaTécnica['severidad'];
  tipo: string;
  descripcion: string;
}> = [
  {
    regex: /@deprecated\b|\bDEPRECATED\b/gi,
    severidad: 'alta',
    tipo: 'deprecated',
    descripcion: 'API o símbolo deprecado',
  },
  {
    regex: /\beval\s*\(|dangerouslySetInnerHTML|\.innerHTML\s*=|v-html\s*=/gi,
    severidad: 'alta',
    tipo: 'seguridad',
    descripcion: 'Posible vector de inyección XSS / ejecución dinámica',
  },
  {
    regex: /\b(TODO|FIXME|HACK|XXX)\b/g,
    severidad: 'media',
    tipo: 'calidad',
    descripcion: 'Marcador de trabajo pendiente',
  },
  {
    regex: /:\s*any\b|as any\b|@ts-ignore|@ts-nocheck|#\s*type:\s*ignore/g,
    severidad: 'baja',
    tipo: 'calidad',
    descripcion: 'Tipado débil / supresión de chequeos',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function contarSloc(contenido: string): number {
  let sloc = 0;
  let enBloque = false;
  for (const líneaRaw of contenido.split('\n')) {
    const línea = líneaRaw.trim();
    if (!línea) continue;
    if (enBloque) {
      if (línea.includes('*/')) enBloque = false;
      continue;
    }
    if (línea.startsWith('/*')) {
      if (!línea.includes('*/')) enBloque = true;
      continue;
    }
    if (
      línea.startsWith('//') ||
      línea.startsWith('#') ||
      línea.startsWith('*') ||
      línea.startsWith('<!--')
    )
      continue;
    sloc++;
  }
  return sloc;
}

function esArchivoDeCódigo(ext: string): boolean {
  return ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.rs', '.go', '.sol'].includes(ext);
}

// ─── Scanner principal ────────────────────────────────────────────────────────

export function escanearWorkspace(rutaWorkspace: string): ResultadosDelWorkspace {
  const inicio = Date.now();
  const archivos: InfoDelArchivo[] = [];
  const slocPorLenguaje: Record<string, number> = {};
  const slocPorModulo: Record<string, number> = {};
  const conteos: ConteosFuncionales = {
    endpointsGet: 0,
    endpointsPost: 0,
    endpointsPut: 0,
    endpointsDelete: 0,
    endpointsPatch: 0,
    endpointsTotal: 0,
    tablasBaseDatos: 0,
    serviciosExternos: 0,
    pantallasInput: 0,
    reportesExportacion: 0,
  };
  const problemasDeuda: ProblemaDeDeudaTécnica[] = [];
  const dominios = new Set<string>();
  let deudaTruncada = false;

  function walk(dir: string, depth: number): void {
    if (depth > 10) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.github') continue;
      if (EXCLUSIONES.has(entry.name.toLowerCase())) continue;

      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      const lenguaje = EXTENSIONES[ext];
      if (!lenguaje) continue;

      const rel = path.relative(rutaWorkspace, full).split(path.sep).join('/');
      const modulo = rel.split('/')[0] ?? '(root)';

      let contenido = '';
      try {
        contenido = fs.readFileSync(full, 'utf-8');
      } catch {
        continue;
      }

      const sloc = contarSloc(contenido);
      if (sloc === 0 && ext !== '.sql') continue;

      archivos.push({
        ruta: rel,
        extensión: ext,
        tamaño: contenido.length,
        lenguaje,
        sloc,
      });

      slocPorLenguaje[lenguaje] = (slocPorLenguaje[lenguaje] ?? 0) + sloc;
      slocPorModulo[modulo] = (slocPorModulo[modulo] ?? 0) + sloc;

      // ── Conteos funcionales ──
      if (esArchivoDeCódigo(ext)) {
        REGEX_ENDPOINT.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = REGEX_ENDPOINT.exec(contenido)) !== null) {
          const método = m[1].toLowerCase();
          conteos.endpointsTotal++;
          if (método === 'get') conteos.endpointsGet++;
          else if (método === 'post') conteos.endpointsPost++;
          else if (método === 'put') conteos.endpointsPut++;
          else if (método === 'delete') conteos.endpointsDelete++;
          else if (método === 'patch') conteos.endpointsPatch++;
        }

        REGEX_DOMINIO.lastIndex = 0;
        while ((m = REGEX_DOMINIO.exec(contenido)) !== null) {
          const dominio = m[1].toLowerCase();
          if (!DOMINIOS_IGNORADOS.has(dominio) && !dominio.endsWith('.local')) {
            dominios.add(dominio);
          }
        }

        const lower = rel.toLowerCase();
        if (
          ext === '.tsx' &&
          (lower.includes('/app/') || lower.includes('/pages/') || lower.includes('components'))
        ) {
          conteos.pantallasInput++;
        }
        if (
          /report|export|download|csv|pdf/i.test(lower) ||
          /Content-Disposition/i.test(contenido)
        ) {
          conteos.reportesExportacion++;
        }

        // ── Deuda técnica heurística ──
        if (problemasDeuda.length < MAX_PROBLEMAS_DEUDA) {
          const líneas = contenido.split('\n');
          for (let i = 0; i < líneas.length; i++) {
            if (problemasDeuda.length >= MAX_PROBLEMAS_DEUDA) {
              deudaTruncada = true;
              break;
            }
            const línea = líneas[i];
            for (const patrón of PATRONES_DEUDA) {
              patrón.regex.lastIndex = 0;
              if (patrón.regex.test(línea)) {
                problemasDeuda.push({
                  archivo: rel,
                  línea: i + 1,
                  severidad: patrón.severidad,
                  tipo: patrón.tipo,
                  descripción: `${patrón.descripcion}: ${línea.trim().slice(0, 120)}`,
                  herramienta: 'custom',
                });
                break;
              }
            }
          }
        }
      } else if (ext === '.sql') {
        REGEX_TABLA.lastIndex = 0;
        while (REGEX_TABLA.exec(contenido) !== null) {
          conteos.tablasBaseDatos++;
        }
      }
    }
  }

  walk(rutaWorkspace, 0);
  conteos.serviciosExternos = dominios.size;

  const totalSLOC = Object.values(slocPorLenguaje).reduce((a, b) => a + b, 0);

  // ── Muestra estratificada para atribución ──
  // Top files por SLOC (pondera impacto en la valuación) + muestra determinista
  const candidatos = archivos
    .filter((a) => (a.sloc ?? 0) > 0 && (a.sloc ?? 0) <= MAX_SLOC_POR_ARCHIVO_MUESTRA)
    .sort((a, b) => (b.sloc ?? 0) - (a.sloc ?? 0));

  const muestra = new Map<string, InfoDelArchivo>();
  const porModulo = new Map<string, InfoDelArchivo[]>();
  for (const a of candidatos) {
    const mod = a.ruta.split('/')[0];
    if (!porModulo.has(mod)) porModulo.set(mod, []);
    porModulo.get(mod)!.push(a);
  }
  // Hasta 3 archivos grandes por módulo
  for (const lista of porModulo.values()) {
    for (const a of lista.slice(0, 3)) muestra.set(a.ruta, a);
  }
  // Rellenar hasta el tope con los de mayor SLOC global
  for (const a of candidatos) {
    if (muestra.size >= MAX_MUESTRA_ATRIBUCION) break;
    muestra.set(a.ruta, a);
  }

  // Adjuntar contenido solo a la muestra (memoria acotada)
  const muestraAtribución = [...muestra.values()].map((a) => {
    try {
      const contenido = fs.readFileSync(path.join(rutaWorkspace, a.ruta), 'utf-8');
      return { ...a, contenido: contenido.slice(0, 60_000) };
    } catch {
      return a;
    }
  });

  const tieneGit = fs.existsSync(path.join(rutaWorkspace, '.git'));

  return {
    archivos,
    totalArchivos: archivos.length,
    totalSLOC,
    slocPorLenguaje,
    slocPorModulo,
    conteos,
    problemasDeuda,
    muestraAtribución,
    tieneGit,
    deudaTruncada,
    tiempoDeEscaneoMs: Date.now() - inicio,
  };
}
