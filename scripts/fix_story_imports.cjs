const fs = require('fs');
const path = require('path');

const componentsDir = path.join(__dirname, '../landing-next/src/components');

function fixStory(filePath) {
  let content = fs.readFileSync(filePath, 'utf-8');
  let fixed = false;

  // Fix backslashes in imports
  const backslashMatch = content.match(/from '@\/components\\/g);
  if (backslashMatch) {
    content = content.replace(/from '@\/components\\/g, "from '@/components/");
    fixed = true;
  }

  // Fix double quotes with backslashes
  content = content.replace(/from "@\/components\\/g, 'from "@/components/');
  content = content.replace(/\.tsx'''\".ts'/g, ".tsx'");
  content = content.replace(/\.tsx'''\".tsx'/g, ".tsx'");
  content = content.replace(/from '@\/components\\([^\']+)'''\.ts'/g, "from '@/components/$1'");
  content = content.replace(/from '@\/components\\([^\']+)'''\.tsx'/g, "from '@/components/$1'");

  // Fix component name casing (kebab-case to PascalCase)
  content = content.replace(/import { ([a-z]+(?:-[a-z]+)*) } from/g, (match, componentName) => {
    const pascalCase = componentName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
    return `import { ${pascalCase} } from`;
  });

  // Fix Meta<typeof kebab-case> to Meta<typeof PascalCase>
  content = content.replace(/Meta<typeof ([a-z]+(?:-[a-z]+)*)>/g, (match, componentName) => {
    const pascalCase = componentName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
    return `Meta<typeof ${pascalCase}>`;
  });

  // Fix StoryObj<typeof kebab-case> to StoryObj<typeof PascalCase>
  content = content.replace(/StoryObj<typeof ([a-z]+(?:-[a-z]+)*)>/g, (match, componentName) => {
    const pascalCase = componentName.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
    return `StoryObj<typeof ${pascalCase}>`;
  });

  if (fixed) {
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log(`✅ Fixed: ${filePath}`);
  }

  return fixed;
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

console.log('🔧 Fixing story imports...');
let fixedCount = 0;
walkDir(componentsDir, (filePath) => {
  if (fixStory(filePath)) {
    fixedCount++;
  }
});
console.log(`✨ Fixed ${fixedCount} stories`);
