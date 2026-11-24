#!/usr/bin/env node
// SCRIBE spec-triage — convierte el backlog crudo de spec_candidates.jsonl
// en un digest revisable: clustering de goals near-dup, ranking por
// evidencia de trabajo (tool_calls, files_touched) y keywords.
//
// No despacha nada — es la cola de revisión que SPEC_HARVEST_DISPATCH
// deja pendiente. Output:
//   .agents/data/spec_triage_latest.json   (máquina)
//   .agents/data/spec_triage_latest.md     (humano)
//
// Uso: node scripts/agent-observer/spec_triage.mjs [--top 20]
// Env: SPEC_TRIAGE_TOP (default 20)
// Nunca falla: exit 0.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IN_FILE = join(ROOT, '.agents', 'data', 'spec_candidates.jsonl');
const OUT_JSON = join(ROOT, '.agents', 'data', 'spec_triage_latest.json');
const OUT_MD = join(ROOT, '.agents', 'data', 'spec_triage_latest.md');
const topIdx = process.argv.indexOf('--top');
const TOP = parseInt(
  process.env.SPEC_TRIAGE_TOP || (topIdx >= 0 ? process.argv[topIdx + 1] : '20'),
  10,
);

const STOP = new Set(
  ('a,al,algo,como,con,contra,cual,cuando,de,del,desde,el,ella,ellos,en,entre,era,es,esa,ese,eso,esta,este,esto,hay,la,las,lo,los,mas,me,mi,mucho,muy,no,o,para,pero,por,que,se,si,su,sus,te,tu,un,una,uno,y,ya,también,tambien,más,hacer,hace,haces,puedes,podés,podes,quiero,quisiera,necesito,necesitamos,esto,eso,aquello,todo,toda,todos,todas,mismo,misma,debe,deben,puede,pueden,voy,van,ser,está,estan,están,ahi,ahí,donde,cuando,quien,quienes,cada,cosa,forma,parte,lado,veces,algo,nada,algo').split(','),
);

function clean(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(s) {
  return new Set(
    clean(s)
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 3 && !STOP.has(t)),
  );
}

function signature(s) {
  return [...tokens(s)]
    .sort((a, b) => b.length - a.length)
    .slice(0, 6)
    .sort()
    .join('|');
}

function main() {
  const records = [];
  if (existsSync(IN_FILE)) {
    for (const line of readFileSync(IN_FILE, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t) continue;
      try {
        const v = JSON.parse(t);
        if (v?.candidate_id && v?.goal) records.push(v);
      } catch { /* skip */ }
    }
  }

  // Clusters: firma de tokens (misma técnica que battery_audit near-dup).
  const clusters = new Map();
  for (const r of records) {
    const sig = signature(r.goal);
    if (!sig) continue;
    if (!clusters.has(sig)) clusters.set(sig, []);
    clusters.get(sig).push(r);
  }

  const groups = [...clusters.entries()]
    .map(([sig, members]) => {
      const best = [...members].sort(
        (a, b) =>
          (b.tool_calls || 0) - (a.tool_calls || 0) ||
          (b.files_touched?.length || 0) - (a.files_touched?.length || 0),
      )[0];
      const kwCount = new Map();
      for (const m of members) {
        for (const k of m.keywords || []) kwCount.set(k, (kwCount.get(k) || 0) + 1);
      }
      return {
        signature: sig,
        size: members.length,
        representative: best,
        member_ids: members.map((m) => m.candidate_id),
        top_keywords: [...kwCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k),
        tool_calls_total: members.reduce((s, m) => s + (m.tool_calls || 0), 0),
        files_union: [...new Set(members.flatMap((m) => m.files_touched || []))].slice(0, 15),
      };
    })
    .sort((a, b) => b.tool_calls_total - a.tool_calls_total || b.size - a.size);

  const byStatus = {};
  for (const r of records) {
    const s = r.status || 'candidate';
    byStatus[s] = (byStatus[s] || 0) + 1;
  }

  const top = groups.slice(0, TOP);
  const report = {
    generated_at: new Date().toISOString(),
    totals: {
      candidates: records.length,
      clusters: groups.length,
      multi_candidate_clusters: groups.filter((g) => g.size > 1).length,
      by_status: byStatus,
    },
    clusters: top.map((g) => ({
      size: g.size,
      tool_calls_total: g.tool_calls_total,
      top_keywords: g.top_keywords,
      files: g.files_union,
      detected_at: g.representative.detected_at,
      goal: String(g.representative.goal || '').slice(0, 400),
      candidate_id: g.representative.candidate_id,
      member_ids: g.member_ids,
    })),
  };

  mkdirSync(dirname(OUT_JSON), { recursive: true });
  writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));

  const md = [
    `# Spec triage — ${report.generated_at}`,
    ``,
    `Candidatos: **${records.length}** → clusters: **${groups.length}** ` +
      `(${report.totals.multi_candidate_clusters} con duplicados)`,
    ``,
    `| # | size | tools | keywords | goal |`,
    `|---|-----:|------:|----------|------|`,
    ...report.clusters.map(
      (c, i) =>
        `| ${i + 1} | ${c.size} | ${c.tool_calls_total} | ${(c.top_keywords || []).join(', ')} | ${String(c.goal).replace(/\|/g, '\\|').slice(0, 140)}… |`,
    ),
    ``,
    `_Generado por scripts/agent-observer/spec_triage.mjs — cola de revisión manual/agente._`,
  ].join('\n');
  writeFileSync(OUT_MD, md);

  console.log(
    `spec_triage — ${records.length} candidatos → ${groups.length} clusters ` +
      `(${report.totals.multi_candidate_clusters} multi) → ${OUT_MD}`,
  );
}

try {
  main();
} catch (e) {
  process.stderr.write(`[scribe-spec-triage] error: ${e?.message || e}\n`);
}
process.exit(0);
