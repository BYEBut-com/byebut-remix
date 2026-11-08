#!/usr/bin/env node
/**
 * Component Duplication Eliminator
 * 
 * Detects duplicate React components by analyzing AST structure.
 * Generates refactoring plan to consolidate duplicates.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function normalizeCode(code) {
  // Remove comments
  let normalized = code.replace(/\/\*[\s\S]*?\*\//g, '');
  normalized = normalized.replace(/\/\/.*/g, '');
  
  // Remove whitespace variations
  normalized = normalized.replace(/\s+/g, ' ');
  
  // Remove string literal content (keep structure)
  normalized = normalized.replace(/"[^"]*"/g, '""');
  normalized = normalized.replace(/'[^']*'/g, "''");
  normalized = normalized.replace(/`[^`]*`/g, '``');
  
  return normalized.trim();
}

function extractComponentStructure(code) {
  // Extract key structural elements
  const structure = {
    hasUseState: /useState/.test(code),
    hasUseEffect: /useEffect/.test(code),
    hasUseCallback: /useCallback/.test(code),
    hasUseMemo: /useMemo/.test(code),
    jsxElementCount: (code.match(/<\w+/g) || []).length,
    returnStatements: (code.match(/return\s*\(/g) || []).length,
    propsCount: (code.match(/props\.\w+/g) || []).length,
  };
  
  return structure;
}

function componentToHash(code) {
  const normalized = normalizeCode(code);
  return crypto.createHash('md5').update(normalized).digest('hex');
}

function componentToStructuralHash(code) {
  const structure = extractComponentStructure(code);
  const structureString = JSON.stringify(structure);
  return crypto.createHash('md5').update(structureString).digest('hex');
}

function calculateSimilarity(code1, code2) {
  const normalized1 = normalizeCode(code1);
  const normalized2 = normalizeCode(code2);
  
  // Simple Levenshtein-like similarity
  const maxLen = Math.max(normalized1.length, normalized2.length);
  if (maxLen === 0) return 1.0;
  
  const minLen = Math.min(normalized1.length, normalized2.length);
  const lengthRatio = minLen / maxLen;
  
  // Check structural similarity
  const struct1 = extractComponentStructure(code1);
  const struct2 = extractComponentStructure(code2);
  
  let structuralMatches = 0;
  let structuralTotal = 0;
  
  for (const key in struct1) {
    structuralTotal++;
    if (struct1[key] === struct2[key]) {
      structuralMatches++;
    }
  }
  
  const structuralSimilarity = structuralTotal > 0 ? structuralMatches / structuralTotal : 0;
  
  return (lengthRatio * 0.3) + (structuralSimilarity * 0.7);
}

function analyzeComponent(componentPath) {
  try {
    const code = fs.readFileSync(componentPath, 'utf8');
    
    // Extract component name
    const fileBaseName = path.basename(componentPath, path.extname(componentPath));
    const componentMatch = code.match(/(?:export\s+(?:default\s+)?(?:function|const)\s+)(\w+)|(?:const\s+)(\w+)\s*=/);
    const componentName = componentMatch ? (componentMatch[1] || componentMatch[2]) : fileBaseName;
    
    return {
      path: componentPath,
      name: componentName,
      hash: componentToHash(code),
      structuralHash: componentToStructuralHash(code),
      size: code.length,
      lines: code.split('\n').length,
      code: code,
    };
  } catch (error) {
    console.error(`Error analyzing ${componentPath}:`, error.message);
    return null;
  }
}

function findDuplicates(threshold = 0.85) {
  const componentsDir = path.join(__dirname, '../landing-next/src/components');
  
  if (!fs.existsSync(componentsDir)) {
    console.error(`❌ Components directory not found: ${componentsDir}`);
    process.exit(1);
  }
  
  const components = [];
  
  function walk(dir) {
    const files = fs.readdirSync(dir);
    files.forEach(file => {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (
        (file.endsWith('.tsx') || file.endsWith('.ts')) && 
        !file.endsWith('.stories.tsx') &&
        !file.endsWith('.test.tsx') &&
        !file.endsWith('.spec.tsx') &&
        !file.includes('.d.ts')
      ) {
        const analyzed = analyzeComponent(fullPath);
        if (analyzed) {
          components.push(analyzed);
        }
      }
    });
  }
  
  walk(componentsDir);
  
  console.log(`\n🔍 Component Duplication Eliminator`);
  console.log(`📊 Analyzing ${components.length} components...\n`);
  
  // Group by exact hash
  const exactGroups = {};
  components.forEach(comp => {
    if (!exactGroups[comp.hash]) {
      exactGroups[comp.hash] = [];
    }
    exactGroups[comp.hash].push(comp);
  });
  
  const exactDuplicates = Object.values(exactGroups).filter(group => group.length > 1);
  
  // Find similar components (not exact matches)
  const similarGroups = [];
  const processed = new Set();
  
  for (let i = 0; i < components.length; i++) {
    if (processed.has(i)) continue;
    
    const group = [components[i]];
    processed.add(i);
    
    for (let j = i + 1; j < components.length; j++) {
      if (processed.has(j)) continue;
      
      const similarity = calculateSimilarity(components[i].code, components[j].code);
      
      if (similarity >= threshold) {
        group.push(components[j]);
        processed.add(j);
      }
    }
    
    if (group.length > 1) {
      similarGroups.push({
        components: group,
        similarity: 'high',
      });
    }
  }
  
  // Calculate metrics
  const exactDuplicateCount = exactDuplicates.reduce((sum, group) => sum + group.length - 1, 0);
  const similarDuplicateCount = similarGroups.reduce((sum, group) => sum + group.components.length - 1, 0);
  
  const exactSavings = exactDuplicates.reduce(
    (sum, group) => sum + (group.length - 1) * group[0].size,
    0
  );
  
  const similarSavings = similarGroups.reduce(
    (sum, group) => sum + (group.components.length - 1) * group.components[0].size,
    0
  );
  
  // Generate report
  const report = {
    timestamp: new Date().toISOString(),
    total_components: components.length,
    exact_duplicate_groups: exactDuplicates.length,
    exact_duplicates: exactDuplicateCount,
    similar_duplicate_groups: similarGroups.length,
    similar_duplicates: similarDuplicateCount,
    total_duplicate_groups: exactDuplicates.length + similarGroups.length,
    total_duplicates: exactDuplicateCount + similarDuplicateCount,
    potential_savings_bytes: exactSavings + similarSavings,
    potential_savings_kb: ((exactSavings + similarSavings) / 1024).toFixed(2),
    exact_matches: exactDuplicates.map(group => ({
      type: 'exact',
      files: group.map(c => ({
        path: c.path.replace(/.*landing-next[\\\/]/, ''),
        name: c.name,
        size: c.size,
        lines: c.lines,
      })),
      instances: group.length,
      savings_bytes: (group.length - 1) * group[0].size,
      recommended_action: 'merge_exact',
    })),
    similar_matches: similarGroups.map(group => ({
      type: 'similar',
      files: group.components.map(c => ({
        path: c.path.replace(/.*landing-next[\\\/]/, ''),
        name: c.name,
        size: c.size,
        lines: c.lines,
      })),
      instances: group.components.length,
      savings_bytes: (group.components.length - 1) * group.components[0].size,
      recommended_action: 'refactor_common',
    })),
  };
  
  // Write report
  const reportPath = path.join(__dirname, '../metrics/phase2/component_duplicates.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  
  console.log(`✨ Analysis complete!\n`);
  console.log(`📊 Results:`);
  console.log(`   Total components: ${report.total_components}`);
  console.log(`   Exact duplicates: ${report.exact_duplicates} in ${report.exact_duplicate_groups} groups`);
  console.log(`   Similar components: ${report.similar_duplicates} in ${report.similar_duplicate_groups} groups`);
  console.log(`   Potential savings: ${report.potential_savings_kb} KB\n`);
  
  console.log(`📄 Detailed report: ${reportPath}\n`);
  
  // Generate refactoring plan
  generateRefactoringPlan(report);
  
  return report;
}

function generateRefactoringPlan(report) {
  const planPath = path.join(__dirname, '../metrics/phase2/refactoring_plan.md');
  
  let plan = `# Component Deduplication Refactoring Plan\n\n`;
  plan += `Generated: ${new Date().toISOString()}\n\n`;
  plan += `## Summary\n\n`;
  plan += `- **Total Components**: ${report.total_components}\n`;
  plan += `- **Duplicate Groups**: ${report.total_duplicate_groups}\n`;
  plan += `- **Total Duplicates**: ${report.total_duplicates}\n`;
  plan += `- **Potential Savings**: ${report.potential_savings_kb} KB\n\n`;
  
  plan += `## Exact Duplicates (${report.exact_duplicate_groups} groups)\n\n`;
  report.exact_matches.forEach((group, idx) => {
    plan += `### Group ${idx + 1}: ${group.instances} instances\n\n`;
    plan += `**Action**: Merge into shared component\n\n`;
    plan += `**Files**:\n`;
    group.files.forEach(file => {
      plan += `- \`${file.path}\` (${file.name}, ${file.lines} lines)\n`;
    });
    plan += `\n**Steps**:\n`;
    plan += `1. Keep first instance: \`${group.files[0].path}\`\n`;
    plan += `2. Move to: \`src/components/shared/${group.files[0].name}.tsx\`\n`;
    group.files.slice(1).forEach(file => {
      plan += `3. Delete: \`${file.path}\`\n`;
      plan += `4. Update imports referencing \`${file.path}\`\n`;
    });
    plan += `\n`;
  });
  
  plan += `## Similar Components (${report.similar_duplicate_groups} groups)\n\n`;
  report.similar_matches.forEach((group, idx) => {
    plan += `### Group ${idx + 1}: ${group.instances} similar components\n\n`;
    plan += `**Action**: Extract common logic/structure\n\n`;
    plan += `**Files**:\n`;
    group.files.forEach(file => {
      plan += `- \`${file.path}\` (${file.name}, ${file.lines} lines)\n`;
    });
    plan += `\n**Steps**:\n`;
    plan += `1. Identify common props and logic\n`;
    plan += `2. Create base component in \`src/components/shared/\`\n`;
    plan += `3. Refactor each to use base component with variations\n`;
    plan += `4. Add props for customization\n\n`;
  });
  
  fs.writeFileSync(planPath, plan);
  console.log(`📋 Refactoring plan: ${planPath}\n`);
}

// Run if executed directly
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  findDuplicates(0.85);
}

export { findDuplicates, analyzeComponent };
