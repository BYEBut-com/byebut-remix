import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const res = JSON.parse(fs.readFileSync(path.join(root, '.harness/doc-audit-refs.json'), 'utf8'));

// Recompute strictly: need corpus again but only test precise needles per doc.
// needles: '<base>.md' and 'docs/<noext>' and '<relpath>' — avoids bare-word false positives.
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
const inflDirs = ['.agents', '.harness', '.devin', 'scripts', 'server', 'landing-next/src',
  'rust-sidecar', 'rust-autonomous-sidecar', 'rust-prediction-sidecar', 'rust-llm-sidecar',
  'rust-sidecar-core', 'rust-media-sidecar', 'rust-game-dev-sidecar', 'rust-dev-core-gateway',
  'device-agent', 'supabase'];
const exts = new Set(['.md', '.mjs', '.ts', '.tsx', '.js', '.json', '.toml', '.ps1', '.sh', '.py', '.rs', '.txt']);
const inflFiles = [];
for (const d of inflDirs) {
  const abs = path.join(root, d);
  if (fs.existsSync(abs)) walk(abs, inflFiles, /node_modules|target|\.next|dist|build|_attic|\.git|training\/archive/);
}
for (const f of ['AGENTS.md', 'package.json', 'README.md', 'docs/STATE.md', 'docs/PENDIENTES.md', 'docs/SOURCE_OF_TRUTH.md']) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) inflFiles.push(p);
}
const inflFiles2 = inflFiles.filter(f=>!/doc-audit|docs-triage/.test(f));
const corpus = [];
for (const f of inflFiles2) {
  if (!exts.has(path.extname(f))) continue;
  try { corpus.push({ f: path.relative(root, f).split(path.sep).join('/'), c: fs.readFileSync(f, 'utf8') }); } catch {}
}
console.log('corpus files:', corpus.length);

const out = [];
for (const r of res) {
  const needles = new Set([r.base, 'docs/' + r.noext, r.d]);
  const refs = [];
  for (const { f, c } of corpus) {
    for (const n of needles) if (c.includes(n)) { refs.push(f); break; }
  }
  out.push({ ...r, refs: refs.length, refList: [...new Set(refs)].slice(0, 12) });
}
fs.writeFileSync(path.join(root, '.harness/doc-audit-refs-strict.json'), JSON.stringify(out, null, 1));

const strongRe = /^(AGENTS\.md|package\.json|README\.md|\.agents\/(rules|skills|instructions|config|forge-specs|missions|tasks|loop|pipeline|packs)|\.devin\/|\.harness\/(placa-madre|strategy|steering)|scripts\/|docs\/(STATE|PENDIENTES|SOURCE_OF_TRUTH|AGENT_CONTRACTS|SUBAGENT_REGISTRY|AGENT_ROLES|MANUALES\/|adr\/|KEEP_HONEST|SKILLS_SWARM_SPEC|UNIVERSE_SIM_SPEC|FRACTAL_PANTEON|PLACAMADRE|RESEARCH_API|FACTCHECK_API|LLM_ROUTING|GAME_DEV_SIDECAR|STUDIO|DEPLOYMENT|TV_ENGINE_STRATEGY|BYEBUT_DEPLOY)\.md)/;
const cls = { strong: [], weak: [], orphan: [], archive: [] };
for (const r of out) {
  if (/^docs\/(archive|_archive)\//.test(r.d)) { cls.archive.push(r); continue; }
  const strong = r.refList.filter(f => strongRe.test(f));
  if (r.refs === 0) cls.orphan.push(r);
  else if (strong.length) cls.strong.push({ ...r, strong });
  else cls.weak.push(r);
}
for (const k of ['strong', 'weak', 'orphan', 'archive']) console.log(k, cls[k].length);
fs.writeFileSync(path.join(root, '.harness/doc-audit-classified-strict.json'), JSON.stringify(cls, null, 1));
console.log('--- STRONG sorted by refs ---');
cls.strong.sort((a, b) => b.refs - a.refs).forEach(r =>
  console.log(String(r.refs).padStart(4), r.mtime, r.d, '<-', r.strong.slice(0, 4).join(' | ')));
