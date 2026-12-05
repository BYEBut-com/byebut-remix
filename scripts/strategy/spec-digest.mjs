#!/usr/bin/env node

/**
 * @file spec-digest.mjs
 * @description Comprime un archivo Markdown de especificación técnica a un tamaño máximo determinado,
 * preservando los elementos ejecutables esenciales (rutas, backticks, encabezados, etc.).
 * Funciona de forma totalmente determinista sin requerir LLMs ni dependencias externas.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

/**
 * Muestra la ayuda de uso por consola.
 */
function mostrarAyuda() {
  console.error(`Uso: node spec-digest.mjs <spec.md> [opciones]`);
  console.error(`Opciones:`);
  console.error(`  --max-bytes <num>   Tamaño máximo en bytes (por defecto: 1900)`);
  console.error(`  --out <archivo>     Ruta de salida opcional (por defecto: imprime a stdout)`);
  console.error(`  --keep-code         Preserva los bloques de código completos (triple backtick)`);
  console.error(`  --help              Muestra esta ayuda`);
  process.exit(1);
}

/**
 * Parsea los argumentos de la línea de comandos de manera robusta.
 * @param {string[]} args 
 */
function parsearArgumentos(args) {
  let specPath = null;
  let maxBytes = 1900;
  let outPath = null;
  let keepCode = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      mostrarAyuda();
    } else if (arg === '--max-bytes') {
      const val = parseInt(args[i + 1], 10);
      if (!isNaN(val)) {
        maxBytes = val;
        i++;
      }
    } else if (arg === '--out') {
      outPath = args[i + 1];
      i++;
    } else if (arg === '--keep-code') {
      keepCode = true;
    } else if (!arg.startsWith('-')) {
      if (!specPath) {
        specPath = arg;
      }
    }
  }

  return { specPath, maxBytes, outPath, keepCode };
}

/**
 * Determina si una línea contiene elementos ejecutables o técnicos relevantes.
 * @param {string} linea 
 */
function esRelevante(linea) {
  const trim = linea.trim();
  if (trim.startsWith('#')) return true; // Encabezados
  if (/^[-*]|\d+\./.test(trim)) {
    // Bullets o listas numeradas con rutas o código en backticks
    if (trim.includes('/') || /\.[a-zA-Z0-9]+/.test(trim) || trim.includes('`') || /--[a-zA-Z0-9-]+/.test(trim)) {
      return true;
    }
  }
  if (trim.startsWith('|') && trim.endsWith('|')) return true; // Tablas
  if (trim.includes('`') || trim.includes('--')) return true;
  return false;
}

/**
 * Asigna una prioridad numérica a una línea para decidir qué conservar primero.
 * @param {string} linea 
 */
function obtenerPrioridad(linea) {
  const trim = linea.trim();
  if (trim.startsWith('#')) return 1; // Máxima prioridad: Encabezados
  if (trim.startsWith('|')) return 2; // Tablas markdown
  if (/^[-*]|\d+\./.test(trim) && (trim.includes('`') || trim.includes('/') || /--[a-zA-Z0-9-]+/.test(trim))) {
    return 3; // Bullets técnicos
  }
  if (trim.includes('`') || /--[a-zA-Z0-9-]+/.test(trim)) {
    return 4; // Líneas con código o flags
  }
  return 5; // Párrafos u otros
}

/**
 * Procesa el contenido de la especificación y genera el resumen ajustado al presupuesto de bytes.
 * @param {string} contenido 
 * @param {number} maxBytes 
 * @param {boolean} keepCode 
 * @param {string} specPath 
 */
function resumirSpec(contenido, maxBytes, keepCode, specPath) {
  const lineas = contenido.split(/\r?\n/);
  const elementos = [];
  
  let enBloqueCodigo = false;
  let lineasBloqueActual = [];

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const trim = linea.trim();

    if (trim.startsWith('```')) {
      enBloqueCodigo = !enBloqueCodigo;
      lineasBloqueActual.push(linea);
      if (!enBloqueCodigo) {
        // Fin de bloque de código
        const bloqueCompleto = lineasBloqueActual.join('\n');
        elementos.push({
          tipo: 'code',
          prioridad: keepCode ? 1 : 4,
          texto: bloqueCompleto,
          originalIndex: i
        });
        lineasBloqueActual = [];
      }
      continue;
    }

    if (enBloqueCodigo) {
      lineasBloqueActual.push(linea);
      continue;
    }

    if (trim === '') {
      elementos.push({
        tipo: 'vacia',
        prioridad: 6,
        texto: '',
        originalIndex: i
      });
      continue;
    }

    // Tablas markdown: agrupar o tratar filas
    if (trim.startsWith('|') && trim.endsWith('|')) {
      elementos.push({
        tipo: 'tabla',
        prioridad: 2,
        texto: linea,
        originalIndex: i
      });
      continue;
    }

    const prio = obtenerPrioridad(linea);
    let textoFinal = linea;

    // Si es un párrafo largo o línea genérica, recortar a la primera oración si aplica
    if (prio === 5 && !trim.startsWith('#')) {
      const partes = linea.split(/(?<=[.!?])\s+/);
      if (partes.length > 0 && (partes[0].includes('/') || partes[0].includes('`'))) {
        textoFinal = partes[0];
      }
    }

    elementos.push({
      tipo: 'linea',
      prioridad: prio,
      texto: textoFinal,
      originalIndex: i
    });
  }

  // Filtrar tablas: mantener solo el header y hasta 3 filas por bloque de tabla
  let filasTablaContadas = 0;
  const elementosFiltrados = elementos.map(el => {
    if (el.tipo === 'tabla') {
      filasTablaContadas++;
      if (filasTablaContadas > 4) { // Header + separador + 2-3 filas
        return null;
      }
    } else {
      filasTablaContadas = 0;
    }
    return el;
  }).filter(Boolean);

  // Ordenar por prioridad para seleccionar lo más importante si hay que recortar,
  // pero para mantener coherencia priorizamos emitir en orden original las de alta prioridad,
  // y rellenar con las de menor prioridad según budget.
  
  const bufferResultado = [];
  let bytesActuales = 0;
  const marcadorTruncado = `\n[...digest truncado, spec completa: ${specPath}]`;
  const bytesMarcador = Buffer.byteLength(marcadorTruncado, 'utf8');

  // Intentar incluir elementos en orden original respetando budget
  const indicesIncluidos = new Set();
  
  // Fase 1: Incluir estrictamente headers y elementos de alta prioridad (1, 2, 3) en orden original
  for (let i = 0; i < elementosFiltrados.length; i++) {
    const el = elementosFiltrados[i];
    if (el.prioridad <= 3 || el.tipo === 'code') {
      const textoConSalida = el.texto + '\n';
      const bLen = Buffer.byteLength(textoConSalida, 'utf8');
      if (bytesActuales + bLen + bytesMarcador <= maxBytes) {
        indicesIncluidos.add(i);
        bytesActuales += bLen;
      }
    }
  }

  // Fase 2: Rellenar con espacio restante usando elementos de menor prioridad en orden original
  for (let i = 0; i < elementosFiltrados.length; i++) {
    if (indicesIncluidos.has(i)) continue;
    const el = elementosFiltrados[i];
    if (el.tipo === 'vacia') continue; // Omitir líneas vacías excesivas para ahorrar espacio

    const textoConSalida = el.texto + '\n';
    const bLen = Buffer.byteLength(textoConSalida, 'utf8');
    if (bytesActuales + bLen + bytesMarcador <= maxBytes) {
      indicesIncluidos.add(i);
      bytesActuales += bLen;
    }
  }

  // Reconstruir texto final respetando estrictamente el orden original de aparición
  let truncado = false;
  const lineasFinales = [];
  let ultimoIndiceIncluido = -1;

  for (let i = 0; i < elementosFiltrados.length; i++) {
    if (indicesIncluidos.has(i)) {
      ultimoIndiceIncluido = i;
    }
  }

  for (let i = 0; i <= ultimoIndiceIncluido; i++) {
    if (indicesIncluidos.has(i)) {
      lineasFinales.push(elementosFiltrados[i].texto);
    }
  }

  // Verificar si quedaron elementos importantes fuera
  for (let i = ultimoIndiceIncluido + 1; i < elementosFiltrados.length; i++) {
    if (elementosFiltrados[i].prioridad <= 2) {
      truncado = true;
      break;
    }
  }

  let resultadoFinal = lineasFinales.join('\n');
  if (truncado || ultimoIndiceIncluido < elementosFiltrados.length - 1) {
    resultadoFinal += marcadorTruncado;
  }

  return resultadoFinal;
}

/**
 * Función principal de ejecución del script.
 */
async function main() {
  const args = process.argv.slice(2);
  const { specPath, maxBytes, outPath, keepCode } = parsearArgumentos(args);

  if (!specPath) {
    console.error('Error: Debe especificar un archivo de spec markdown.');
    mostrarAyuda();
  }

  const rutaAbsoluta = path.resolve(process.cwd(), specPath);
  if (!fs.existsSync(rutaAbsoluta)) {
    console.error(`Error: El archivo "${specPath}" no existe.`);
    process.exit(1);
  }

  try {
    const contenido = fs.readFileSync(rutaAbsoluta, 'utf8');
    const digest = resumirSpec(contenido, maxBytes, keepCode, specPath);

    if (outPath) {
      const rutaOutAbs = path.resolve(process.cwd(), outPath);
      fs.writeFileSync(rutaOutAbs, digest, 'utf8');
    } else {
      process.stdout.write(digest + '\n');
    }
  } catch (error) {
    console.error(`Error al procesar la spec: ${error.message}`);
    process.exit(1);
  }
}

main();