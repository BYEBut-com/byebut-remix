#!/usr/bin/env node

/**
 * Script para detectar contenido en inglés en archivos de la landing
 * La landing debe estar completamente en español
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Palabras comunes en inglés que no deberían aparecer en la landing
const ENGLISH_KEYWORDS = [
  'Productivity Benchmark',
  'Burnout Analysis',
  'Education Wellness',
  'Government Efficiency',
  'Data Products',
  'Organization Size',
  'License Type',
  'Annual',
  'Unlimited',
  'Select the',
  'Estimated Annual Total',
  'Request Custom Quote',
  'Compare your',
  'Analyze burnout',
  'Digital wellness',
  'Benchmark public',
];

// Excepciones permitidas (términos técnicos que deben mantenerse en inglés)
const ALLOWED_TERMS = [
  'Local-First',
  'On-Premise',
  'Cloud',
  'Dashboard',
  'API',
  'SSO',
  'SAML',
  'MDM',
  'MSI',
  'PKG',
  'GDPR',
  'Chromebook',
  'Android',
  'Windows',
  'macOS',
  'Linux',
  'Next.js',
  'React',
  'TypeScript',
  'Supabase',
  'PostgreSQL',
  'Redis',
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

function checkFileForEnglish(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const violations = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return;
    }

    ENGLISH_KEYWORDS.forEach((keyword) => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'i');
      if (regex.test(line)) {
        // Exclude TypeScript variable identifiers like isAnnual / setIsAnnual
        if (keyword === 'Annual' && (line.includes('isAnnual') || line.includes('setIsAnnual'))) {
          return;
        }

        // Verificar si está en contexto permitido
        const isAllowed = ALLOWED_TERMS.some((term) => line.includes(term));

        if (!isAllowed) {
          violations.push({
            line: index + 1,
            keyword: keyword,
            context: line.trim().substring(0, 80),
          });
        }
      }
    });
  });

  return violations;
}

function main() {
  const srcDir = path.join(__dirname, '..', 'src', 'components', 'sections');
  const files = findTsxFiles(srcDir);

  console.log(`🔍 Analizando ${files.length} archivos de la landing...`);

  let totalViolations = 0;
  const filesWithViolations = [];

  files.forEach((file) => {
    const violations = checkFileForEnglish(file);

    if (violations.length > 0) {
      totalViolations += violations.length;
      filesWithViolations.push({
        file: path.relative(path.join(__dirname, '..'), file),
        violations,
      });
    }
  });

  if (filesWithViolations.length === 0) {
    console.log('✅ No se encontró contenido en inglés');
    process.exit(0);
  } else {
    console.log(
      `\n❌ Se encontraron ${totalViolations} violaciones en ${filesWithViolations.length} archivos:\n`
    );

    filesWithViolations.forEach(({ file, violations }) => {
      console.log(`📄 ${file}`);
      violations.forEach(({ line, keyword, context }) => {
        console.log(`   Línea ${line}: "${keyword}"`);
        console.log(`   Contexto: ${context}`);
      });
      console.log('');
    });

    console.log('\n⚠️  Por favor traduce todo el contenido al español');
    console.log(
      '   La landing debe estar completamente en español para el mercado latinoamericano'
    );

    process.exit(1);
  }
}

main();
