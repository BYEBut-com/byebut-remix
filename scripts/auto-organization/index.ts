#!/usr/bin/env -S tsx run
/**
 * Auto Organization Script
 * Detecta nuevos archivos y actualiza rutas automáticamente
 * 
 * Funcionalidades:
 * - Detecta nuevos componentes, servicios, rutas, tests
 * - Genera índices de exports automáticamente
 * - Valida que las rutas de importación sean correctas
 * - Crea estructura de carpetas faltante
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs';
import { resolve, join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../');

interface FileStats {
  total: number;
  components: number;
  services: number;
  routes: number;
  tests: number;
  newFiles: string[];
}

/**
 * Detecta todos los archivos TypeScript/TSX en una carpeta
 */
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

/**
 * Genera un índice de exports para una carpeta
 */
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

/**
 * Crea un archivo index.ts si no existe
 */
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

/**
 * Detecta componentes en la carpeta de components
 */
function detectComponents(): FileStats {
  const componentsDir = join(ROOT, 'landing-next/src/components');
  const files = detectFiles(componentsDir);
  
  return {
    total: files.length,
    components: files.length,
    services: 0,
    routes: 0,
    tests: 0,
    newFiles: []
  };
}

/**
 * Detecta servicios en la carpeta de services
 */
function detectServices(): FileStats {
  const servicesDir = join(ROOT, 'server/services');
  const files = detectFiles(servicesDir, /\.ts$/);
  
  return {
    total: files.length,
    components: 0,
    services: files.length,
    routes: 0,
    tests: 0,
    newFiles: []
  };
}

/**
 * Detecta rutas en la carpeta de routes
 */
function detectRoutes(): FileStats {
  const routesDir = join(ROOT, 'server/routes');
  const files = detectFiles(routesDir, /\.ts$/);
  
  return {
    total: files.length,
    components: 0,
    services: 0,
    routes: files.length,
    tests: 0,
    newFiles: []
  };
}

/**
 * Detecta tests en la carpeta de tests
 */
function detectTests(): FileStats {
  const testsDir = join(ROOT, 'tests');
  const files = detectFiles(testsDir, /\.(test|spec)\.(ts|tsx)$/);
  
  return {
    total: files.length,
    components: 0,
    services: 0,
    routes: 0,
    tests: files.length,
    newFiles: []
  };
}

/**
 * Valida que todos los imports usen el alias @/
 */
function validateImports(file: string): string[] {
  const errors: string[] = [];
  const content = readFileSync(file, 'utf-8');
  
  // Buscar imports relativos que deberían ser absolutos
  const relativeImportRegex = /from ['"]\.\.?\//g;
  const matches = content.match(relativeImportRegex);
  
  if (matches) {
    errors.push(`${file}: Found ${matches.length} relative imports that should be absolute (@/)`);
  }
  
  return errors;
}

/**
 * Main function
 */
function main() {
  console.log('🔧 Auto Organization Script');
  console.log('===========================\n');
  
  const stats = {
    components: detectComponents(),
    services: detectServices(),
    routes: detectRoutes(),
    tests: detectTests()
  };
  
  console.log('📊 File Statistics:');
  console.log(`   Components: ${stats.components.total}`);
  console.log(`   Services: ${stats.services.total}`);
  console.log(`   Routes: ${stats.routes.total}`);
  console.log(`   Tests: ${stats.tests.total}`);
  console.log(`   Total: ${stats.components.total + stats.services.total + stats.routes.total + stats.tests.total}\n`);
  
  // Generar índices
  console.log('📝 Generating index files...');
  
  const dirsToIndex = [
    join(ROOT, 'landing-next/src/components'),
    join(ROOT, 'server/services'),
    join(ROOT, 'server/routes')
  ];
  
  let indexCreated = 0;
  for (const dir of dirsToIndex) {
    if (ensureIndexFile(dir)) {
      indexCreated++;
    }
  }
  
  console.log(`✅ Created ${indexCreated} index files\n`);
  
  // Validar imports
  console.log('🔍 Validating imports...');
  const allFiles = [
    ...detectFiles(join(ROOT, 'landing-next/src')),
    ...detectFiles(join(ROOT, 'server'))
  ];
  
  let validationErrors = 0;
  for (const file of allFiles) {
    const errors = validateImports(file);
    if (errors.length > 0) {
      console.log(`   ⚠️  ${errors[0]}`);
      validationErrors++;
    }
  }
  
  console.log(`\n✅ Validation complete. ${validationErrors} files with issues.\n`);
  
  // Resumen
  console.log('📋 Summary:');
  console.log(`   Total files analyzed: ${allFiles.length}`);
  console.log(`   Index files created: ${indexCreated}`);
  console.log(`   Validation issues: ${validationErrors}`);
}

main();
