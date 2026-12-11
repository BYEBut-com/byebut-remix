#!/usr/bin/env node
// llm-quota-report — "oráculo de cuotas" del llm-sidecar.
//
// Lee llm_sidecar.db (SQLite, read-only) y reporta por modelo y por
// task_type: volumen, ok_rate, latencia, tokens — más recomendación de
// routing (qué modelo conviene para cada tipo de tarea según la evidencia,
// no por intuición). Complementa el UCB1 del sidecar: UCB1 explota en vivo,
// este reporte es el estado contable para decisiones de quota/pins.
//
// Uso: node scripts/llm-quota-report.mjs [--json] [--days N]
// Salida: tabla markdown en stdout + JSON con --json.

import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB = path.join(ROOT, 'llm_sidecar.db');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const daysIdx = args.indexOf('--days');
const DAYS = daysIdx >= 0 ? parseInt(args[daysIdx + 1], 10) : 0; // 0 = todo

const db = new DatabaseSync(DB, { readOnly: true });
const cond = DAYS > 0 ? `created_at >= datetime('now', '-${DAYS} days')` : '1=1';
const where = `WHERE ${cond}`;
const whereTask = `WHERE ${cond} AND task_type IS NOT NULL`;

const byModel = db
  .prepare(
    `SELECT model, COUNT(*) n,
            SUM(CASE WHEN status='ok' THEN 1 ELSE 0 END) ok,
            CAST(AVG(latency_ms) AS INT) avg_ms,
            CAST(AVG(CASE WHEN status='ok' THEN latency_ms END) AS INT) ok_ms,
            SUM(prompt_tokens + completion_tokens) toks,
            SUM(CASE WHEN endpoint LIKE '%embed%' OR model LIKE '%embed%' THEN 1 ELSE 0 END) embeds
     FROM llm_requests ${where} GROUP BY model ORDER BY n DESC`
  )
  .all();

const byTask = db
  .prepare(
    `SELECT COALESCE(task_type,'(untyped)') tt, model, COUNT(*) n,
            SUM(CASE WHEN status='ok' THEN 1 ELSE 0 END) ok,
            CAST(AVG(latency_ms) AS INT) avg_ms
     FROM llm_requests ${whereTask}
     GROUP BY tt, model ORDER BY tt, n DESC`
  )
  .all();

const totals = db
  .prepare(
    `SELECT COUNT(*) n, SUM(CASE WHEN status='ok' THEN 1 ELSE 0 END) ok,
            SUM(prompt_tokens) pt, SUM(completion_tokens) ct
     FROM llm_requests ${where}`
  )
  .get();

// Recomendación: mejor modelo "chat" remoto por ok_rate con n>=10 y
// latencia sana (<60s). Excluye embeddings y modelos locales muertos.
const candidates = byModel.filter(
  (m) =>
    m.n >= 10 &&
    !/embed/i.test(m.model) &&
    m.avg_ms < 60000 &&
    (m.ok / m.n) >= 0.5
);
candidates.sort((a, b) => b.ok / b.n - a.ok / a.n || a.avg_ms - b.avg_ms);

const bestChat = candidates[0] || null;
const worstChat = [...byModel]
  .filter((m) => !/embed/i.test(m.model) && m.n >= 20)
  .sort((a, b) => a.ok / a.n - b.ok / b.n)[0];

const report = {
  generated_at: new Date().toISOString(),
  window_days: DAYS || 'all',
  totals: {
    requests: totals.n,
    ok_rate: totals.n ? +(100 * totals.ok / totals.n).toFixed(1) : null,
    prompt_tokens: totals.pt,
    completion_tokens: totals.ct,
  },
  models: byModel.map((m) => ({
    ...m,
    ok_rate: +(100 * m.ok / m.n).toFixed(1),
  })),
  task_types: byTask.map((t) => ({
    ...t,
    ok_rate: t.n ? +(100 * t.ok / t.n).toFixed(1) : null,
  })),
  recommendation: {
    best_chat_model: bestChat
      ? { model: bestChat.model, ok_rate: +(100 * bestChat.ok / bestChat.n).toFixed(1), n: bestChat.n, avg_ms: bestChat.avg_ms }
      : null,
    worst_chat_model: worstChat
      ? { model: worstChat.model, ok_rate: +(100 * worstChat.ok / worstChat.n).toFixed(1), n: worstChat.n }
      : null,
    note:
      'UCB1 del sidecar ya explota esto en vivo por task_type; ' +
      'este reporte es el estado contable. Pins manuales: BYEBUT_LLM_ROUTE_<TASK_TYPE>=<modelo> ' +
      'y fallback: BYEBUT_LLM_FALLBACK_MODELS=<csv> / BYEBUT_LLM_REMOTE_FALLBACKS=<n>.',
  },
};

db.close();

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const pct = (n, ok) => (n ? ((100 * ok) / n).toFixed(1) + '%' : '—');
  console.log(`# LLM Quota Report — ${report.generated_at} (window: ${report.window_days === 'all' ? 'todo' : report.window_days + 'd'})`);
  console.log(`\nTotal: ${totals.n} requests, ok=${pct(totals.n, totals.ok)}, tokens=${(totals.pt + totals.ct).toLocaleString()}`);
  console.log(`\n## Modelos (top por volumen)\n`);
  console.log('| modelo | n | ok% | avg ms | tokens |');
  console.log('|---|---|---|---|---|');
  for (const m of report.models.slice(0, 15)) {
    console.log(`| ${m.model} | ${m.n} | ${pct(m.n, m.ok)} | ${m.avg_ms} | ${(m.toks || 0).toLocaleString()} |`);
  }
  if (report.recommendation.best_chat_model) {
    const b = report.recommendation.best_chat_model;
    console.log(`\n**Mejor chat model (evidencia):** \`${b.model}\` — ok ${b.ok_rate}%, n=${b.n}, avg ${b.avg_ms}ms`);
  }
  if (report.task_types.length) {
    console.log(`\n## Task types con modelo\n`);
    console.log('| task_type | modelo | n | ok% | avg ms |');
    console.log('|---|---|---|---|---|');
    for (const t of report.task_types.slice(0, 20)) {
      console.log(`| ${t.tt} | ${t.model} | ${t.n} | ${t.ok_rate}% | ${t.avg_ms} |`);
    }
  }
}
