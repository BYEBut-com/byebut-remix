#!/usr/bin/env node

/**
 * Script para detectar colores fuera de la paleta oficial en archivos TSX/TS
 * Paleta oficial: Blue (#3B82F6, #2563EB, #60A5FA), Violet (#8B5CF6, #7C3AED, #A78BFA), Emerald (#10B981, #059669), Slate (escala completa)
 * Colores prohibidos: amber, rose, teal, orange, pink, cyan, lime, yellow, red
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FORBIDDEN_COLORS = [
  'amber',
  'rose',
  'teal',
  'orange',
  'pink',
  'cyan',
  'lime',
  'yellow',
  'red',
];

const ALLOWED_CONTEXTS = [
  'bg-red-500', // Para alertas de error específicas
  'text-red-600', // Para textos de error
  'bg-rose-50', // Para fondos de error suaves
  'text-rose-600', // Para textos de error
];

function findTsxFiles(dir, files = []) {
  const items = fs.readdirSync(dir, { withFileTypes: true });

  for (const item of items) {
    const fullPath = path.join(dir, item.name);

    if (
      item.isDirectory() &&
      !item.name.startsWith('.') &&
      item.name !== 'node_modules' &&
      item.name !== '.next'
    ) {
      findTsxFiles(fullPath, files);
    } else if (item.isFile() && (item.name.endsWith('.tsx') || item.name.endsWith('.ts'))) {
      files.push(fullPath);
    }
  }

  return files;
}

function checkFileForForbiddenColors(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const violations = [];

  lines.forEach((line, index) => {
    FORBIDDEN_COLORS.forEach((color) => {
      // Buscar patrones como "text-amber-500", "bg-rose-600", etc.
      const regex = new RegExp(`(text|bg|border|ring|shadow)-${color}-\\d+`, 'gi');
      const matches = line.match(regex);

      if (matches) {
        matches.forEach((match) => {
          // Verificar si está en contexto permitido
          const isAllowed = ALLOWED_CONTEXTS.some((allowed) => match.includes(allowed));

          if (!isAllowed) {
            violations.push({
              line: index + 1,
              color: match,
              context: line.trim().substring(0, 80),
            });
          }
        });
      }
    });
  });

  return violations;
}

function main() {
  const srcDir = path.join(__dirname, '..', 'src');
  const files = findTsxFiles(srcDir);

  console.log(`🔍 Analizando ${files.length} archivos TypeScript/React...`);

  let totalViolations = 0;
  const filesWithViolations = [];

  files.forEach((file) => {
    const violations = checkFileForForbiddenColors(file);

    if (violations.length > 0) {
      totalViolations += violations.length;
      filesWithViolations.push({
        file: path.relative(path.join(__dirname, '..'), file),
        violations,
      });
    }
  });

  if (filesWithViolations.length === 0) {
    console.log('✅ No se encontraron colores fuera de la paleta oficial');
    process.exit(0);
  } else {
    console.log(
      `\n❌ Se encontraron ${totalViolations} violaciones en ${filesWithViolations.length} archivos:\n`
    );

    filesWithViolations.forEach(({ file, violations }) => {
      console.log(`📄 ${file}`);
      violations.forEach(({ line, color, context }) => {
        console.log(`   Línea ${line}: ${color}`);
        console.log(`   Contexto: ${context}`);
      });
      console.log('');
    });

    console.log('\n⚠️  Por favor corrige estos colores usando la paleta oficial:');
    console.log('   - Blue: #3B82F6, #2563EB, #60A5FA');
    console.log('   - Violet: #8B5CF6, #7C3AED, #A78BFA');
    console.log('   - Emerald: #10B981, #059669');
    console.log('   - Slate: escala completa (50-900)');
    console.log('\n📖 Ver docs/BRAND_COLOR_PALETTE.md para más detalles');

    process.exit(1);
  }
}

main();
