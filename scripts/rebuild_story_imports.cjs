const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, '../landing-next/src/components');

function rebuildImport(filePath) {
  let content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(componentsDir, filePath);
  
  // Extract component path from filename
  // Example: landing-next/src/components/ui/button.stories.tsx -> ui/button
  const componentPath = relativePath.replace(/\.stories\.tsx$/, '');
  
  // Extract component name from filename (kebab-case or PascalCase)
  const filename = path.basename(filePath, '.stories.tsx');
  let componentName = filename;
  
  // Convert kebab-case to PascalCase
  if (componentName.includes('-')) {
    componentName = componentName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  }
  
  // Rebuild import path with forward slashes
  const importPath = `@/components/${componentPath.replace(/\\/g, '/')}`;
  
  // Fix the import statement
  const importMatch = content.match(/import { [^}]+ } from '[^']+'/);
  if (importMatch) {
    const oldImport = importMatch[0];
    const newImport = `import { ${componentName} } from '${importPath}'`;
    content = content.replace(oldImport, newImport);
  }
  
  // Fix Meta<typeof> and StoryObj<typeof>
  content = content.replace(/Meta<typeof [^>]+>/g, `Meta<typeof ${componentName}>`);
  content = content.replace(/StoryObj<typeof [^>]+>/g, `StoryObj<typeof ${componentName}>`);
  
  // Fix component references
  content = content.replace(/component: [a-zA-Z]+/g, `component: ${componentName}`);
  
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log(`✅ Rebuilt: ${filePath} -> ${importPath}`);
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

console.log('🔧 Rebuilding story imports from filenames...');
walkDir(componentsDir, rebuildImport);
console.log('✨ Done');
