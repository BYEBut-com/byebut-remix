import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const sep = path.sep;

function walk(d, acc, skip) {
  let entries;
  try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return acc; }
  for (const e of entries) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (skip.test(e.name)) continue;
      walk(p, acc, skip);
    } else acc.push(p);
  }
  return acc;
}

const docs = walk(path.join(root, 'docs'), [], /node_modules|_attic/).filter(f => f.endsWith('.md'));
console.log('docs md total:', docs.length);

const inflDirs = ['.agents', '.harness', '.devin', 'scripts', 'server', 'landing-next/src',
  'rust-sidecar', 'rust-autonomous-sidecar', 'rust-prediction-sidecar', 'rust-llm-sidecar',
  'rust-sidecar-core', 'rust-media-sidecar', 'rust-game-dev-sidecar', 'rust-dev-core-gateway',
  'device-agent', 'supabase', 'landing-next/public'];
const exts = new Set(['.md', '.mjs', '.ts', '.tsx', '.js', '.json', '.toml', '.ps1', '.sh', '.py', '.rs', '.txt']);
const inflFiles = [];
for (const d of inflDirs) {
  const abs = path.join(root, d);
  if (!fs.existsSync(abs)) continue;
  walk(abs, inflFiles, /node_modules|target|\.next|dist|build|_attic|\.git/);
}
inflFiles.push(path.join(root, 'AGENTS.md'), path.join(root, 'package.json'), path.join(root, 'README.md'));
for (const f of ['docs/STATE.md', 'docs/PENDIENTES.md', 'docs/SOURCE_OF_TRUTH.md']) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) inflFiles.push(p);
}

const corpus = [];
for (const f of inflFiles) {
  if (!exts.has(path.extname(f))) continue;
  try { corpus.push({ f: path.relative(root, f).split(sep).join('/'), c: fs.readFileSync(f, 'utf8') }); } catch {}
}
console.log('influence files:', corpus.length);

const res = [];
for (const d of docs) {
  const rel = path.relative(root, d).split(sep).join('/');
  const base = path.basename(d);
  const noext = base.replace(/\.md$/i, '');
  const refs = [];
  for (const { f, c } of corpus) {
    if (c.includes(base) || c.includes(noext) || c.includes('docs/' + noext)) refs.push(f);
  }
  const st = fs.statSync(d);
  const dateInName = (base.match(/(20\d{2}[-_]?\d{2}[-_]?\d{2}|\d{8})/) || [])[0] || null;
  res.push({
    d: rel, base, noext, dateInName,
    mtime: st.mtime.toISOString().slice(0, 10),
    refs: refs.length,
    refList: [...new Set(refs)].slice(0, 10)
  });
}
fs.mkdirSync(path.join(root, '.harness'), { recursive: true });
fs.writeFileSync(path.join(root, '.harness', 'doc-audit-refs.json'), JSON.stringify(res, null, 1));

const orphans = res.filter(r => r.refs === 0);
const undated = res.filter(r => !r.dateInName);
console.log('orphans (0 refs en corpus):', orphans.length);
console.log('undated filename:', undated.length);
console.log('--- TOP referenced ---');
res.sort((a, b) => b.refs - a.refs);
for (const r of res.slice(0, 30)) console.log(String(r.refs).padStart(4), r.d);
