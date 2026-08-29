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
exports.PATRONES_DE_MÓDULOS = void 0;
exports.obtenerNombreDeModulo = obtenerNombreDeModulo;
exports.calcularEstadísticasDelMódulo = calcularEstadísticasDelMódulo;
exports.obtenerRaízDelMódulo = obtenerRaízDelMódulo;
exports.detectarMódulos = detectarMódulos;
const path = __importStar(require("path"));
/**
 * Mapeo de prefijos de ruta a nombres de módulo
 */
const PATRONES_DE_MÓDULOS = {
    'landing-next': /^landing-next\//i,
    'server': /^server\//i,
    'rust-sidecar': /^rust-sidecar\//i,
    'device-agent': /^device-agent\//i,
    'supabase': /^supabase\//i,
    '.kiro': /^\.kiro\//i,
};
exports.PATRONES_DE_MÓDULOS = PATRONES_DE_MÓDULOS;
/**
 * Obtiene el nombre del módulo basado en la ruta del archivo
 * @param ruta Ruta relativa del archivo normalizada
 * @returns Nombre del módulo correspondiente
 */
function obtenerNombreDeModulo(ruta) {
    const rutaNormalizada = path.normalize(ruta).replace(/\\/g, '/');
    for (const [nombreMódulo, patrón] of Object.entries(PATRONES_DE_MÓDULOS)) {
        if (patrón.test(rutaNormalizada)) {
            return nombreMódulo;
        }
    }
    return 'otros';
}
/**
 * Calcula estadísticas de un conjunto de archivos
 * @param archivos Lista de archivos del módulo
 * @returns Estadísticas agregadas del módulo
 */
function calcularEstadísticasDelMódulo(archivos) {
    const porLenguaje = {};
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
function obtenerRaízDelMódulo(nombreMódulo) {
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
function detectarMódulos(inventario) {
    // Map temporal para agrupar archivos por módulo
    const módulosMap = new Map();
    // Inicializar los módulos conocidos con arrays vacíos
    const módulosConocidos = ['landing-next', 'server', 'rust-sidecar', 'device-agent', 'supabase', '.kiro'];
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
    const módulos = [];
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
