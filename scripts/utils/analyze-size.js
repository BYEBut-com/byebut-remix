#!/usr/bin/env node

/**
 * ByeBut - Directory Size Analyzer
 * Helps identify large directories and files that should be excluded from deployment
 */

const fs = require('fs');
const path = require('path');

function getDirectorySize(dirPath) {
  let size = 0;
  let fileCount = 0;
  let dirCount = 0;
  const largeFiles = [];
  const IGNORE_PATTERNS = [
    'node_modules',
    'target',
    'dist',
    'build',
    '.git',
    'coverage',
    'playwright-report',
    'e2e-test-results',
    '.vite',
    '.next',
    'venv',
    '__pycache__',
    '.pytest_cache',
  ];

  function scanDirectory(currentPath) {
    const items = fs.readdirSync(currentPath);
    
    for (const item of items) {
      const itemPath = path.join(currentPath, item);
      const stat = fs.statSync(itemPath);
      
      // Skip ignored directories
      if (IGNORE_PATTERNS.some(pattern => itemPath.includes(pattern))) {
        continue;
      }
      
      if (stat.isDirectory()) {
        dirCount++;
        scanDirectory(itemPath);
      } else {
        fileCount++;
        const fileSize = stat.size;
        size += fileSize;
        
        // Track files larger than 10MB
        if (fileSize > 10 * 1024 * 1024) {
          largeFiles.push({
            path: itemPath,
            size: (fileSize / 1024 / 1024).toFixed(2) + ' MB',
          });
        }
      }
    }
  }

  try {
    scanDirectory(dirPath);
  } catch (error) {
    console.error(`Error scanning ${dirPath}:`, error.message);
  }

  return {
    size,
    fileCount,
    dirCount,
    largeFiles: largeFiles.sort((a, b) => parseFloat(b.size) - parseFloat(a.size)).slice(0, 10),
  };
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

console.log('🔍 Analyzing directory size...\n');

const rootDir = process.cwd();
const stats = getDirectorySize(rootDir);

console.log('📊 Directory Statistics:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`Total Size: ${formatBytes(stats.size)}`);
console.log(`Total Files: ${stats.fileCount}`);
console.log(`Total Directories: ${stats.dirCount}`);
console.log(`Deployable Size (est): ${formatBytes(stats.size * 0.3)}`); // Est. 30% of actual size after compression

console.log('\n📁 Large Files (>10MB):');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
if (stats.largeFiles.length === 0) {
  console.log('No large files found ✓');
} else {
  stats.largeFiles.forEach(file => {
    console.log(`${file.size.padEnd(10)} ${file.path}`);
  });
}

console.log('\n✅ Excluded from deployment:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('node_modules/');
console.log('target/ (Rust)');
console.log('dist/, build/');
console.log('.git/');
console.log('coverage/');
console.log('playwright-report/');
console.log('e2e-test-results/');

console.log('\n📋 Deployment Checklist:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('✓ Ensure .gitignore is properly configured');
console.log('✓ Remove node_modules before git push');
console.log('✓ Use Vercel CLI for optimized deployment');
console.log('✓ Configure environment variables in Vercel dashboard');
console.log('✓ Enable GitHub Actions for automated CI/CD');

console.log('\n🚀 Recommended Deployment Method:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('1. Push to GitHub (after cleaning node_modules)');
console.log('2. GitHub Actions will automatically deploy to Vercel');
console.log('3. Or use: vercel --prod for manual deployment');

console.log('\n💡 To clean up large files:');
console.log('npm run clean:all');
console.log('git rm -r --cached node_modules');
console.log('git commit -m "Clean up build artifacts"');