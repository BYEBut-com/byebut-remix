const fs = require('fs');
const path = require('path');

const dirs = [
    path.join(__dirname, '..', '..', '.devin', 'reports'),
    path.join(__dirname, '..', '..', 'docs'),
    path.join(__dirname, '..', '..', 'rust-prediction-sidecar', 'docs')
];

let totalFiles = 0;
let totalFixes = 0;

function fixMarkdown(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');
    const original = content;
    let fixes = 0;

    // MD009: Remove trailing spaces
    if (content.match(/[ \t]+\r?\n/)) {
        content = content.replace(/[ \t]+\r?\n/g, '\n');
        fixes++;
    }

    // MD022: Add blank line after heading (but not at file start)
    const lines = content.split('\n');
    const newLines = [];
    for (let i = 0; i < lines.length; i++) {
        newLines.push(lines[i]);
        if (i > 0 && lines[i].match(/^#+\s/)) {
            if (i < lines.length - 1 && lines[i + 1] !== '' && !lines[i + 1].match(/^#+\s/)) {
                newLines.push('');
                fixes++;
            }
        }
    }
    content = newLines.join('\n');

    // MD032: Add blank line before list items
    const lines2 = content.split('\n');
    const newLines2 = [];
    for (let i = 0; i < lines2.length; i++) {
        const line = lines2[i];
        if (line.match(/^\s*[-*+]\s+/) || line.match(/^\s*\d+\.\s+/)) {
            if (i > 0 && lines2[i - 1] !== '' && 
                !lines2[i - 1].match(/^\s*[-*+]\s+/) && 
                !lines2[i - 1].match(/^\s*\d+\.\s+/)) {
                newLines2.push('');
                fixes++;
            }
        }
        newLines2.push(line);
    }
    content = newLines2.join('\n');

    // MD060: Add spaces around table pipes
    content = content.replace(/\|([^ \|\n])/g, '| $1');
    content = content.replace(/([^ \|\n])\|/g, '$1 |');

    // MD029: Fix ordered list numbering
    const lines3 = content.split('\n');
    const newLines3 = [];
    const listCounters = {};
    
    for (const line of lines3) {
        const match = line.match(/^(\s*)(\d+)\.\s+(.+)/);
        if (match) {
            const indent = match[1];
            const text = match[3];
            
            if (!listCounters[indent]) {
                listCounters[indent] = 1;
            }
            
            const newNum = listCounters[indent];
            newLines3.push(`${indent}${newNum}. ${text}`);
            listCounters[indent]++;
        } else {
            Object.keys(listCounters).forEach(k => delete listCounters[k]);
            newLines3.push(line);
        }
    }
    content = newLines3.join('\n');

    // MD036: Convert **text** to ### text
    content = content.replace(/^\*\*\*([^*]+)\*\*\s*$/gm, '### $1');

    // MD026: Remove trailing punctuation from headings
    content = content.replace(/^(#+)\s+.*[:;]\s*$/gm, '$1');

    // MD031: Add blank lines around fenced code blocks
    content = content.replace(/([^\r\n])\n```/g, '$1\n\n```');
    content = content.replace(/```\n([^\r\n])/g, '```$1');

    // MD040: Add language to code blocks
    content = content.replace(/^```\s*$/gm, '```text');

    // MD034: Format bare URLs
    content = content.replace(/(?<!\[)(https?:\/\/[^\s\)]+)(?!\])/g, '[$1]($1)');

    // MD024: Remove duplicate headings
    const lines4 = content.split('\n');
    const seenHeadings = {};
    const newLines4 = [];
    
    for (const line of lines4) {
        const match = line.match(/^(#+)\s+(.+)/);
        if (match) {
            const headingLevel = match[1];
            const headingText = match[2];
            const key = `${headingLevel}-${headingText}`;
            
            if (seenHeadings[key]) {
                continue;
            }
            seenHeadings[key] = true;
        }
        newLines4.push(line);
    }
    content = newLines4.join('\n');

    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        return true;
    }
    return false;
}

dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
        console.log(`Skipping missing directory: ${dir}`);
        return;
    }
    
    console.log(`\nDirectory: ${dir}`);
    
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'));
    
    files.forEach(file => {
        const filePath = path.join(dir, file);
        totalFiles++;
        process.stdout.write(`  ${file}`);
        
        if (fixMarkdown(filePath)) {
            totalFixes++;
            console.log(' [FIXED]');
        } else {
            console.log(' [OK]');
        }
    });
});

console.log('\n=== Summary ===');
console.log(`Files processed: ${totalFiles}`);
console.log(`Files with fixes: ${totalFixes}`);
console.log('Done!');
