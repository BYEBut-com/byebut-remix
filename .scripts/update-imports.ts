#!/usr/bin/env -S tsx run
/**
 * Update Imports Script
 * Actualiza imports relativos a absolutos usando el alias @/
 *
 * Uso: npx tsx .scripts/update-imports.ts <file>
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

function updateImports(content: string): string {
  // Convertir import relativos a absolutos
  // ../lib/utils.ts → @/lib/utils.ts
  // ./utils.ts → @/utils.ts (solo si está en la misma carpeta que src)

  return (
    content
      // Convertir ../imports a @/
      .replace(/from ['"]\.\.\//g, "from '@/")
      // Convertir ./imports en el mismo nivel
      .replace(/from ['"]\.\//g, "from '@/")
      // Convertir ./ en carpetas relativas
      .replace(/from ['"](\w+)['"]/g, (match, p1) => {
        if (['lib', 'types', 'contexts', 'hooks', 'components'].includes(p1)) {
          return `from '@/${p1}/${p1}`;
        }
        return match;
      })
  );
}

function main() {
  const file = process.argv[2];

  if (!file) {
    console.log('Usage: npx tsx .scripts/update-imports.ts <file>');
    console.log('Example: npx tsx .scripts/update-imports.ts server/services/mercadoPago.ts');
    process.exit(1);
  }

  const fullPath = resolve(ROOT, file);

  if (!existsSync(fullPath)) {
    console.log(`File not found: ${fullPath}`);
    process.exit(1);
  }

  const content = readFileSync(fullPath, 'utf-8');
  const updated = updateImports(content);

  if (content !== updated) {
    writeFileSync(fullPath, updated);
    console.log(`✅ Updated imports in ${file}`);
  } else {
    console.log(`✅ No changes needed in ${file}`);
  }
}

main();
