#!/usr/bin/env node
/**
 * Storybook Story Auto-Generator
 *
 * Uses Ollama (byebut-mistral) to generate Storybook stories from React components.
 * Analyzes component structure via AST and creates comprehensive stories.
 */

import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ollama client for byebut-mistral
async function generateWithOllama(prompt) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({
      model: 'byebut-mistral',
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.3,
        top_p: 0.9,
      },
    });

    const options = {
      hostname: 'localhost',
      port: 11434,
      path: '/api/generate',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length,
      },
    };

    const req = http.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve(parsed.response);
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', (e) => {
      reject(e);
    });

    req.write(data);
    req.end();
  });
}

// Simple AST-like extraction using regex patterns
function extractComponentInfo(code, filePath) {
  const fileName = path.basename(filePath, path.extname(filePath));

  // Extract component name
  const componentMatch = code.match(
    /(?:export\s+(?:default\s+)?(?:function|const)\s+)(\w+)|(?:const\s+)(\w+)\s*=\s*\(/
  );
  const componentName = componentMatch ? componentMatch[1] || componentMatch[2] : fileName;

  // Extract props interface
  const propsInterfaceMatch = code.match(/interface\s+\w*Props\w*\s*{([^}]*)}/s);
  const props = {};

  if (propsInterfaceMatch) {
    const propsContent = propsInterfaceMatch[1];
    const propLines = propsContent.split('\n').filter((line) => line.trim());

    propLines.forEach((line) => {
      const propMatch = line.match(/(\w+)\??:\s*([^;]+)/);
      if (propMatch) {
        const [, propName, propType] = propMatch;
        props[propName] = {
          type: propType.trim(),
          optional: line.includes('?:'),
        };
      }
    });
  }

  // Extract imports
  const imports = [];
  const importMatches = code.matchAll(/import\s+.*\s+from\s+['"]([^'"]+)['"]/g);
  for (const match of importMatches) {
    imports.push(match[1]);
  }

  return { componentName, props, imports };
}

async function generateStory(componentInfo, componentPath) {
  const relativePath = componentPath.replace(/.*landing-next[\\\/]src[\\\/]/, '@/');
  const propsDescription = Object.entries(componentInfo.props)
    .map(([name, info]) => `  ${name}${info.optional ? '?' : ''}: ${info.type}`)
    .join('\n');

  const prompt = `Generate a complete Storybook story file for this React component:

Component: ${componentInfo.componentName}
Import Path: ${relativePath}

Props Interface:
${propsDescription || '  No props'}

Generate a TypeScript .stories.tsx file using Storybook 7 CSF3 format with:

1. **Default** story - Basic usage
2. **AllProps** story - Showcase all prop variations
3. **Interactive** story - With Storybook controls for dynamic testing

Requirements:
- Use "import type { Meta, StoryObj } from '@storybook/react';"
- Import component from correct path
- Include proper TypeScript types
- Add accessibility parameters
- Use realistic example data
- Include JSDoc comments
- Follow ByeBut design system conventions

Example structure:
\`\`\`typescript
import type { Meta, StoryObj } from '@storybook/react';
import { ComponentName } from '@/path/to/component';

const meta: Meta<typeof ComponentName> = {
  title: 'Category/ComponentName',
  component: ComponentName,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ComponentName>;

export const Default: Story = {
  args: {
    // props
  },
};
\`\`\`

Generate ONLY the complete story file code, no explanations.`;

  try {
    const response = await generateWithOllama(prompt);

    // Extract code block if wrapped
    let code = response;
    const codeBlockMatch = response.match(/```(?:typescript|tsx)?\n([\s\S]*?)\n```/);
    if (codeBlockMatch) {
      code = codeBlockMatch[1];
    }

    // Post-process: Fix Windows backslashes in imports
    code = code.replace(/from '@\/components\\/g, "from '@/components/");
    code = code.replace(/\.tsx'''\.ts'/g, ".tsx'");
    code = code.replace(/\.tsx'''\.tsx'/g, ".tsx'");

    return code;
  } catch (error) {
    console.error(`Error generating story for ${componentInfo.componentName}:`, error.message);

    // Fallback template
    return generateFallbackStory(componentInfo, relativePath);
  }
}

function generateFallbackStory(componentInfo, relativePath) {
  const { componentName, props } = componentInfo;

  return `import type { Meta, StoryObj } from '@storybook/react';
import { ${componentName} } from '${relativePath}';

const meta: Meta<typeof ${componentName}> = {
  title: 'Components/${componentName}',
  component: ${componentName},
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ${componentName}>;

export const Default: Story = {
  args: {
    ${Object.keys(props)
      .map((prop) => `${prop}: undefined,`)
      .join('\n    ')}
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
`;
}

async function processComponent(componentPath) {
  console.log(`📄 Processing ${componentPath}...`);

  const code = fs.readFileSync(componentPath, 'utf8');
  const componentInfo = extractComponentInfo(code, componentPath);

  if (!componentInfo.componentName) {
    console.log(`  ⏭️  Skipping - no component found`);
    return null;
  }

  // Skip if story already exists
  const storyPath = componentPath.replace(/\.tsx?$/, '.stories.tsx');
  if (fs.existsSync(storyPath)) {
    console.log(`  ⏭️  Skipping - story already exists`);
    return null;
  }

  console.log(`  🤖 Generating story with Ollama...`);
  const storyContent = await generateStory(componentInfo, componentPath);

  fs.writeFileSync(storyPath, storyContent);
  console.log(`  ✅ Generated ${storyPath}`);

  return storyPath;
}

async function main() {
  const componentsDir = path.join(__dirname, '../landing-next/src/components');

  if (!fs.existsSync(componentsDir)) {
    console.error(`❌ Components directory not found: ${componentsDir}`);
    process.exit(1);
  }

  // Find all .tsx components (excluding .stories.tsx)
  const components = [];

  function walk(dir) {
    const files = fs.readdirSync(dir);
    files.forEach((file) => {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);

      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (
        (file.endsWith('.tsx') || file.endsWith('.ts')) &&
        !file.endsWith('.stories.tsx') &&
        !file.endsWith('.test.tsx') &&
        !file.endsWith('.spec.tsx')
      ) {
        components.push(fullPath);
      }
    });
  }

  walk(componentsDir);

  console.log(`\n🚀 Storybook Story Auto-Generator`);
  console.log(`📊 Found ${components.length} components to process\n`);

  const generated = [];
  const skipped = [];

  // Process components in batches to avoid overwhelming Ollama
  const batchSize = 5;
  for (let i = 0; i < components.length; i += batchSize) {
    const batch = components.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((comp) =>
        processComponent(comp).catch((e) => {
          console.error(`❌ Error processing ${comp}:`, e.message);
          return null;
        })
      )
    );

    results.forEach((result, idx) => {
      if (result) {
        generated.push(result);
      } else {
        skipped.push(batch[idx]);
      }
    });

    // Small delay between batches
    if (i + batchSize < components.length) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  console.log(`\n✨ Story generation complete!`);
  console.log(`   ✅ Generated: ${generated.length} stories`);
  console.log(`   ⏭️  Skipped: ${skipped.length} components\n`);

  // Write summary
  const summaryPath = path.join(__dirname, '../metrics/phase2/story_generation_summary.json');
  fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
  fs.writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        total_components: components.length,
        stories_generated: generated.length,
        components_skipped: skipped.length,
        generated_files: generated,
        skipped_files: skipped,
      },
      null,
      2
    )
  );

  console.log(`📊 Summary written to: ${summaryPath}`);
}

// Run if executed directly
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(console.error);
}

export { processComponent, generateStory };
