#!/usr/bin/env -S tsx run
/**
 * Generate Typed Barrels Script
 * Crea archivos index.ts con tipos exportados automáticamente
 *
 * Uso: npx tsx scripts/auto-organization/generate-barrels.ts <directory>
 * Ejemplo: npx tsx scripts/auto-organization/generate-barrels.ts landing-next/src/components/ui
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, join, dirname, parse } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../');

interface ExportInfo {
  name: string;
  path: string;
  hasTypes: boolean;
  typeNames: string[];
}

/**
 * Detecta todos los archivos TS/TSX en una carpeta
 */
function detectFiles(dir: string, pattern: RegExp = /\.(ts|tsx)$/): string[] {
  if (!existsSync(dir)) return [];

  const files: string[] = [];
  const items = readdirSync(dir);

  for (const item of items) {
    const fullPath = join(dir, item);
    const stat = statSync(fullPath);

    if (stat.isDirectory() && !item.startsWith('.')) {
      files.push(...detectFiles(fullPath, pattern));
    } else if (stat.isFile() && pattern.test(item) && !item.startsWith('index')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Extrae tipos exportados de un archivo
 */
function extractExports(filePath: string): ExportInfo {
  const content = readFileSync(filePath, 'utf-8');
  const { name } = parse(filePath);

  // Buscar exports con tipos
  const exportRegex = /export\s+(?:type|interface|const|function|class|default)?\s+(\w+)/g;
  const typeRegex = /export\s+(?:type|interface)\s+(\w+)/g;

  const exports = new Set<string>();
  const types = new Set<string>();

  let match;
  while ((match = exportRegex.exec(content)) !== null) {
    if (match[1]) exports.add(match[1]);
  }

  while ((match = typeRegex.exec(content)) !== null) {
    if (match[1]) types.add(match[1]);
  }

  return {
    name,
    path: name,
    hasTypes: types.size > 0 || exports.size > 0, // Contar cualquier export
    typeNames: Array.from(exports).concat(Array.from(types)),
  };
}

/**
 * Genera archivo index.ts tipado
 */
function generateBarrelFile(dir: string, files: string[]): string {
  const exports: string[] = [];
  const exportedNames = new Set<string>();

  for (const file of files) {
    const exportInfo = extractExports(file);

    // Saltar index.ts
    if (exportInfo.path === 'index') {
      continue;
    }

    // Saltar archivos sin exports
    if (exportInfo.typeNames.length === 0) {
      continue;
    }

    // Evitar duplicados
    if (exportedNames.has(exportInfo.path)) {
      continue;
    }

    exportedNames.add(exportInfo.path);

    // Exportar con tipos
    const uniqueNames = Array.from(new Set(exportInfo.typeNames));
    const exportList = uniqueNames.join(', ');

    if (exportList) {
      exports.push(`export { ${exportList} } from './${exportInfo.path}';`);
    }
  }

  // Comentario de advertencia
  const header = `/**
 * @fileoverview Auto-generated barrel file
 * 
 * Este archivo es generado automáticamente por generate-barrels.ts
 * NO EDITAR MANUALMENTE - Los cambios serán sobrescritos
 * 
 * Para agregar nuevas exportaciones:
 * 1. Crea el archivo en esta carpeta
 * 2. Ejecuta: npx tsx scripts/auto-organization/generate-barrels.ts <directory>
 */

`;

  return header + exports.join('\n') + '\n';
}

/**
 * Crea o actualiza archivo index.ts tipado
 */
function ensureBarrelFile(dir: string): boolean {
  const indexFile = join(dir, 'index.ts');
  const files = detectFiles(dir);

  if (files.length === 0) {
    console.log(`⚠️  No files found in ${dir}`);
    return false;
  }

  const content = generateBarrelFile(dir, files);
  const existingContent = existsSync(indexFile) ? readFileSync(indexFile, 'utf-8') : '';

  if (existingContent === content) {
    console.log(`✅ Barrel file already up-to-date in ${dir}`);
    return false;
  }

  writeFileSync(indexFile, content);
  console.log(`✅ Created/Updated barrel file in ${dir}`);
  return true;
}

function main() {
  const targetDir = process.argv[2];
  const withRecursive = process.argv.includes('--recursive');

  if (!targetDir) {
    console.log(
      'Usage: npx tsx scripts/auto-organization/generate-barrels.ts <directory> [--recursive]'
    );
    console.log('Examples:');
    console.log(
      '  npx tsx scripts/auto-organization/generate-barrels.ts landing-next/src/components/ui'
    );
    console.log(
      '  npx tsx scripts/auto-organization/generate-barrels.ts server/services --recursive'
    );
    process.exit(1);
  }

  const fullDir = resolve(ROOT, targetDir);

  if (!existsSync(fullDir)) {
    console.log(`❌ Directory not found: ${fullDir}`);
    process.exit(1);
  }

  if (withRecursive) {
    // Procesar recursivamente
    console.log(`🔄 Processing directory recursively: ${targetDir}\n`);

    const subdirs = readdirSync(fullDir).filter((item) => {
      const fullPath = join(fullDir, item);
      return statSync(fullPath).isDirectory() && !item.startsWith('.');
    });

    let updated = 0;
    for (const subdir of subdirs) {
      const subdirPath = join(fullDir, subdir);
      if (ensureBarrelFile(subdirPath)) {
        updated++;
      }
    }

    console.log(`\n📊 Summary: ${updated} barrel files created/updated`);
  } else {
    // Procesar carpeta única
    console.log(`🔄 Processing directory: ${targetDir}\n`);
    if (ensureBarrelFile(fullDir)) {
      console.log(`✅ Barrel file processed successfully`);
    }
  }
}

main();
