#!/usr/bin/env node

/**
 * File Size Checker
 *
 * This script checks for files that exceed size limits
 * to prevent bloated components and maintain code quality.
 */

import fs from 'fs';
import path from 'path';

const MAX_FILE_SIZE = 500 * 1024; // 500KB
const MAX_LINES = 500;

const checkFile = (filePath) => {
  const stats = fs.statSync(filePath);

  if (stats.size > MAX_FILE_SIZE) {
    console.error(`❌ File too large: ${filePath} (${(stats.size / 1024).toFixed(2)}KB)`);
    return false;
  }

  if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n').length;

    if (lines > MAX_LINES) {
      console.error(`❌ Too many lines: ${filePath} (${lines} lines)`);
      return false;
    }
  }

  return true;
};

const checkDirectory = (dir) => {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  let allPassed = true;

  for (const file of files) {
    const fullPath = path.join(dir, file.name);

    if (file.isDirectory()) {
      // Skip node_modules and other common directories
      if (!['node_modules', '.git', 'dist', 'build', 'target'].includes(file.name)) {
        const dirPassed = checkDirectory(fullPath);
        allPassed = allPassed && dirPassed;
      }
    } else if (file.isFile()) {
      // Only check TypeScript and JavaScript files
      if (/\.(ts|tsx|js|jsx)$/.test(file.name)) {
        const filePassed = checkFile(fullPath);
        allPassed = allPassed && filePassed;
      }
    }
  }

  return allPassed;
};

console.log('🔍 Checking file sizes...');
console.log(`Max file size: ${(MAX_FILE_SIZE / 1024).toFixed(0)}KB`);
console.log(`Max lines per file: ${MAX_LINES}`);
console.log('');

// No existe src/ en la raíz del monorepo: el frontend vive en
// landing-next/src y el backend en server/ (node_modules ya se saltea).
const TARGET_DIRS = ['landing-next/src', 'server'];

let passed = true;
for (const dir of TARGET_DIRS) {
  if (!fs.existsSync(dir)) {
    console.warn(`⚠️  Directory not found, skipping: ${dir}`);
    continue;
  }
  console.log(`Checking ${dir}...`);
  passed = checkDirectory(dir) && passed;
}

if (passed) {
  console.log('✅ All files within size limits');
  process.exit(0);
} else {
  console.log('❌ Some files exceed size limits');
  process.exit(1);
}
