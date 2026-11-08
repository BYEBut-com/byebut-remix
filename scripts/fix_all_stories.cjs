const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, '../landing-next/src/components');

function fixImport(filePath) {
  let content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(componentsDir, filePath).replace(/\\/g, '/');
  const filename = path.basename(filePath, '.stories.tsx');
  
  // Convert kebab-case to PascalCase
  let componentName = filename;
  if (componentName.includes('-')) {
    componentName = componentName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  }
  
  // Fix all import paths to use forward slashes
  content = content.replace(/from '@\/components([^\']+)'/g, (match, rest) => {
    return `from '@/components${rest.replace(/\\/g, '/')}'`;
  });
  
  // Fix component name duplicates
  content = content.replace(/(\w+)3ConditionalProvider/g, '$1ConditionalProvider');
  
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log(`✅ Fixed: ${filename}`);
}

function walkDir(dir, callback) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      walkDir(filePath, callback);
    } else if (file.endsWith('.stories.tsx')) {
      callback(filePath);
    }
  }
}

console.log('🔧 Fixing all story imports...');
walkDir(componentsDir, fixImport);
console.log('✨ Done');
