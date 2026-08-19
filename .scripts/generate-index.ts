#!/usr/bin/env -S tsx run
/**
 * Generate Index Files Script
 * Crea archivos index.ts automáticamente para cualquier carpeta
 * 
 * Uso: npx tsx .scripts/generate-index.ts <directory>
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function detectFiles(dir: string, pattern: RegExp = /\.(ts|tsx)$/): string[] {
  if (!existsSync(dir)) return [];
  
  const files: string[] = [];
  const items = readdirSync(dir);
  
  for (const item of items) {
    const fullPath = join(dir, item);
    const stat = statSync(fullPath);
    
    if (stat.isDirectory()) {
      files.push(...detectFiles(fullPath, pattern));
    } else if (stat.isFile() && pattern.test(item)) {
      files.push(fullPath);
    }
  }
  
  return files;
}

function generateIndexFile(dir: string, files: string[]): string {
  const exports: string[] = [];
  
  for (const file of files) {
    const basename = file.split('/').pop();
    if (!basename || basename.startsWith('index') || basename.startsWith('.')) continue;
    
    const exportName = basename.replace(/\.(ts|tsx)$/, '');
    const exportPath = `./${basename.replace(/\.(ts|tsx)$/, '')}`;
    
    exports.push(`export * from '${exportPath}';`);
  }
  
  return exports.join('\n') + '\n';
}

function ensureIndexFile(dir: string): boolean {
  const indexFile = join(dir, 'index.ts');
  if (existsSync(indexFile)) return false;
  
  const files = detectFiles(dir);
  if (files.length === 0) return false;
  
  const content = generateIndexFile(dir, files);
  writeFileSync(indexFile, content);
  console.log(`✅ Created index.ts in ${dir}`);
  return true;
}

function main() {
  const targetDir = process.argv[2];
  
  if (!targetDir) {
    console.log('Usage: npx tsx .scripts/generate-index.ts <directory>');
    console.log('Example: npx tsx .scripts/generate-index.ts server/services');
    process.exit(1);
  }
  
  const fullDir = resolve(__dirname, '..', targetDir);
  
  if (!existsSync(fullDir)) {
    console.log(`Directory not found: ${fullDir}`);
    process.exit(1);
  }
  
  if (ensureIndexFile(fullDir)) {
    console.log(`✅ Index file generated for ${targetDir}`);
  } else {
    console.log(`✅ Index file already exists or no files found in ${targetDir}`);
  }
}

main();
