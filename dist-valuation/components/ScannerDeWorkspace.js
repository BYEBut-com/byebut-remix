"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXCLUSIONES_POR_DEFECTO = exports.EXTENSIONES_POR_LENGUAJE = void 0;
exports.escanearWorkspace = escanearWorkspace;
exports.detectarMódulos = detectarMódulos;
exports.detectarMódulosDesdeDisco = detectarMódulosDesdeDisco;
const fs = __importStar(require("fs-extra"));
const path = __importStar(require("path"));
const scanner_1 = require("../types/scanner");
const DetectorDeModulos_1 = require("./DetectorDeModulos");
const EXTENSIONES_POR_LENGUAJE = {
    '.ts': scanner_1.Lenguaje.TypeScript,
    '.tsx': scanner_1.Lenguaje.TypeScript,
    '.js': scanner_1.Lenguaje.JavaScript,
    '.jsx': scanner_1.Lenguaje.JavaScript,
    '.rs': scanner_1.Lenguaje.Rust,
    '.py': scanner_1.Lenguaje.Python,
    '.sql': scanner_1.Lenguaje.SQL,
    '.yaml': scanner_1.Lenguaje.Configuración,
    '.yml': scanner_1.Lenguaje.Configuración,
    '.json': scanner_1.Lenguaje.Configuración,
    '.md': scanner_1.Lenguaje.Configuración,
};
exports.EXTENSIONES_POR_LENGUAJE = EXTENSIONES_POR_LENGUAJE;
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
exports.EXCLUSIONES_POR_DEFECTO = EXCLUSIONES_POR_DEFECTO;
function debeExcluirse(rutaRelativa, exclusiones) {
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
function obtenerLenguaje(rutaArchivo) {
    const extensión = path.extname(rutaArchivo).toLowerCase();
    return EXTENSIONES_POR_LENGUAJE[extensión] || null;
}
async function escanearWorkspaceRecursivo(raíz, rutaActual, exclusiones, archivos) {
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
            }
            else if (entrada.isFile()) {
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
    }
    catch (error) {
        console.warn(`Error al escanear ${rutaActual}:`, error);
    }
}
async function escanearWorkspace(raíz, exclusionesPersonalizadas) {
    const exclusiones = [...EXCLUSIONES_POR_DEFECTO, ...(exclusionesPersonalizadas || [])];
    const archivos = [];
    const raízNormalizada = path.resolve(raíz);
    if (!fs.existsSync(raízNormalizada)) {
        throw new Error(`Raíz del workspace no existe: ${raízNormalizada}`);
    }
    await escanearWorkspaceRecursivo(raízNormalizada, raízNormalizada, exclusiones, archivos);
    // Computar resumen
    const resumenPorLenguaje = {
        [scanner_1.Lenguaje.TypeScript]: 0,
        [scanner_1.Lenguaje.JavaScript]: 0,
        [scanner_1.Lenguaje.Rust]: 0,
        [scanner_1.Lenguaje.Python]: 0,
        [scanner_1.Lenguaje.SQL]: 0,
        [scanner_1.Lenguaje.Configuración]: 0,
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
function detectarMódulos(inventario) {
    return (0, DetectorDeModulos_1.detectarMódulos)(inventario);
}
async function detectarMódulosDesdeDisco(inventario) {
    const módulos = new Map();
    // Módulos conocidos y sus patrones de ruta
    const patronesDeMódulos = {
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
                módulos.get(nombreMódulo).push(archivo);
                asignado = true;
                break;
            }
        }
        if (!asignado) {
            if (!módulos.has('Otros')) {
                módulos.set('Otros', []);
            }
            módulos.get('Otros').push(archivo);
        }
    }
    return módulos;
}
