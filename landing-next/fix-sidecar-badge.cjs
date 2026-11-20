const fs = require('fs');
const { execSync } = require('child_process');

// 1. Strip sidecarSource prop lines from all call sites
const files = execSync(
  'grep -rln "sidecarSource" src/app/dashboard src/components --include="*.tsx"',
  { encoding: 'utf8' }
)
  .trim()
  .split('\n')
  .filter((f) => !f.includes('MetricCard.tsx'));

let stripped = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  const before = s;
  s = s.replace(/^\s*sidecarSource="(core|media|prediction|gateway)"\s*\n/gm, '');
  if (s !== before) {
    fs.writeFileSync(f, s);
    stripped++;
    console.log('stripped:', f);
  }
}
console.log('files updated:', stripped);
