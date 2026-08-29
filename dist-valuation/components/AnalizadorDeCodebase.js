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
exports.contarSLOC = contarSLOC;
exports.medirComplejidadCiclomática = medirComplejidadCiclomática;
exports.analizarArchivo = analizarArchivo;
exports.calcularEstadísticasDeComplejidad = calcularEstadísticasDeComplejidad;
const fs = __importStar(require("fs-extra"));
const scanner_1 = require("../types/scanner");
/**
 * Contador de SLOC (Source Lines of Code) con exclusión de comentarios
 */
function contarSLOC(contenido, lenguaje) {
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
            case scanner_1.Lenguaje.TypeScript:
            case scanner_1.Lenguaje.JavaScript:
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
            case scanner_1.Lenguaje.Rust:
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
            case scanner_1.Lenguaje.Python:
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
            case scanner_1.Lenguaje.SQL:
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
 * Medir complejidad ciclomática de un archivo
 */
function medirComplejidadCiclomática(contenido, lenguaje) {
    let complejidad = 1; // Complejidad base
    switch (lenguaje) {
        case scanner_1.Lenguaje.TypeScript:
        case scanner_1.Lenguaje.JavaScript:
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
        case scanner_1.Lenguaje.Rust:
            const rsIfMatches = (contenido.match(/\bif\s+/g) || []).length;
            const rsMatchMatches = (contenido.match(/\bmatch\s+/g) || []).length;
            const rsForMatches = (contenido.match(/\bfor\s+/g) || []).length;
            const rsWhileMatches = (contenido.match(/\bwhile\s+/g) || []).length;
            complejidad += rsIfMatches + rsMatchMatches * 2 + rsForMatches + rsWhileMatches;
            break;
        case scanner_1.Lenguaje.Python:
            const pyIfMatches = (contenido.match(/\bif\s+/g) || []).length;
            const pyElifMatches = (contenido.match(/\belif\s+/g) || []).length;
            const pyForMatches = (contenido.match(/\bfor\s+/g) || []).length;
            const pyWhileMatches = (contenido.match(/\bwhile\s+/g) || []).length;
            const pyExceptMatches = (contenido.match(/\bexcept\s+/g) || []).length;
            complejidad += pyIfMatches + pyElifMatches + pyForMatches + pyWhileMatches + pyExceptMatches;
            break;
        case scanner_1.Lenguaje.SQL:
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
async function analizarArchivo(rutaArchivo, lenguaje) {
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
    }
    catch (error) {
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
function calcularEstadísticasDeComplejidad(archivoConComplejidad) {
    if (archivoConComplejidad.length === 0) {
        return {
            complejidadPromedio: 0,
            complejidadMáxima: 0,
            archivosConAltaComplejidad: 0,
        };
    }
    const suma = archivoConComplejidad.reduce((total, item) => total + item.complejidad, 0);
    const máxima = Math.max(...archivoConComplejidad.map(item => item.complejidad));
    const conAlta = archivoConComplejidad.filter(item => item.sloc > 500 || item.complejidad > 20).length;
    return {
        complejidadPromedio: suma / archivoConComplejidad.length,
        complejidadMáxima: máxima,
        archivosConAltaComplejidad: conAlta,
    };
}
