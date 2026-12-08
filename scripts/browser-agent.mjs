#!/usr/bin/env node
// browser-agent — driver Playwright headless para el BrowserAgent del swarm.
// Uso one-shot: node scripts/browser-agent.mjs '<json-request>'
// Uso serve:    node scripts/browser-agent.mjs --serve
//               → lee requests JSON por stdin (una línea c/u), mantiene el
//                 browser/página abiertos entre requests y responde una línea
//                 JSON por request. stdin EOF o {"action":"shutdown"} cierra.
// Request: { action, url?, selector?, script?, text?, viewport?, full_page?,
//            output_dir?, timeout_ms?, wait_until?, new_context? }
// Actions: navigate | screenshot | console | eval | click | type | text |
//          hover | audit | snapshot | shutdown
// Responde JSON por stdout: { ok, action, url, title, console_logs[],
//   screenshot_path?, text?, result?, error? }
//
// audit: navega y devuelve { findings[], aria_snapshot, console_errors,
//   screenshot_path } — la "vista" estructurada de la página para que
//   modelos de texto (locales) auditen UX sin necesidad de visión.
// snapshot: solo el aria_snapshot (liviano, para iterar sobre el DOM).
//
// En modo serve, `url` es opcional salvo en la primera navegación: las
// acciones siguientes reutilizan la página viva (sesión persistente).
// `new_context:true` recrea contexto+página (login/logout entre tasks).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { uxAudit } from './lib/ux-audit.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DEFAULT_OUT = join(ROOT, '.agents', 'data', 'browser-artifacts');
const VALID_ACTIONS = ['navigate', 'screenshot', 'console', 'eval', 'click', 'type', 'text', 'hover', 'audit', 'snapshot', 'shutdown'];

function out(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

const state = {
  browser: null,
  context: null,
  page: null,
  consoleLogs: [],
  viewport: { width: 1280, height: 800 },
};

async function ensurePage(req) {
  if (state.page && !req.new_context) return;
  if (state.context) await state.context.close().catch(() => {});
  state.context = await state.browser.newContext({
    viewport: req.viewport || state.viewport,
  });
  state.page = await state.context.newPage();
  state.consoleLogs = [];
  state.page.on('console', (m) => {
    if (state.consoleLogs.length < 50)
      state.consoleLogs.push({ type: m.type(), text: m.text().slice(0, 500) });
  });
  state.page.on('pageerror', (e) => {
    if (state.consoleLogs.length < 50)
      state.consoleLogs.push({ type: 'pageerror', text: String(e).slice(0, 500) });
  });
}

async function closeAll() {
  if (state.browser) await state.browser.close().catch(() => {});
  state.browser = null;
  state.context = null;
  state.page = null;
}

// Ejecuta una action sobre la página viva y devuelve el objeto respuesta
// (sin escribir a stdout — el caller decide cómo emitirlo).
async function handleRequest(req, { persistent }) {
  const {
    action = 'navigate',
    url,
    selector,
    script,
    text,
    viewport,
    full_page = false,
    output_dir = DEFAULT_OUT,
    timeout_ms = 30000,
    wait_until = 'domcontentloaded',
    settle_ms = 800,
  } = req;

  if (action === 'shutdown') return { ok: true, action, shutdown: true };
  if (!VALID_ACTIONS.includes(action))
    return { ok: false, action, error: `action inválida: ${action}` };
  if (!url && action !== 'eval' && !(persistent && state.page))
    return { ok: false, action, error: 'falta url' };

  mkdirSync(output_dir, { recursive: true });
  const shotPath = join(output_dir, `shot-${randomUUID().slice(0, 8)}.png`);

  if (!state.browser) {
    state.browser = await chromium.launch({ headless: true });
  }
  if (viewport) state.viewport = viewport;
  await ensurePage(req);
  const { page } = state;

  try {
    if (url) {
      await page.goto(url, { waitUntil: wait_until, timeout: timeout_ms });
      if (settle_ms > 0) await page.waitForTimeout(settle_ms);
    }
    let result;
    switch (action) {
      case 'navigate':
        result = { navigated: true };
        break;
      case 'screenshot': {
        await page.screenshot({ path: shotPath, fullPage: !!full_page });
        result = { screenshot_path: shotPath };
        break;
      }
      case 'console':
        result = { console_logs: state.consoleLogs };
        break;
      case 'eval': {
        if (!script) return { ok: false, action, error: 'falta script para eval' };
        result = { value: await page.evaluate(script) };
        break;
      }
      case 'click': {
        if (!selector) return { ok: false, action, error: 'falta selector' };
        await page.click(selector, { timeout: timeout_ms });
        result = { clicked: selector };
        break;
      }
      case 'type': {
        if (!selector || text === undefined)
          return { ok: false, action, error: 'faltan selector/text' };
        await page.fill(selector, String(text), { timeout: timeout_ms });
        result = { typed: selector };
        break;
      }
      case 'text': {
        if (!selector) return { ok: false, action, error: 'falta selector' };
        result = { text: await page.textContent(selector, { timeout: timeout_ms }) };
        break;
      }
      case 'hover': {
        if (!selector) return { ok: false, action, error: 'falta selector' };
        await page.hover(selector, { timeout: timeout_ms });
        result = { hovered: selector };
        break;
      }
      case 'snapshot': {
        result = { aria_snapshot: await page.locator('body').ariaSnapshot().catch(() => null) };
        break;
      }
      case 'audit': {
        const findings = await page.evaluate(uxAudit);
        const aria_snapshot = await page.locator('body').ariaSnapshot().catch(() => null);
        await page.screenshot({ path: shotPath, fullPage: !!full_page });
        const errors = state.consoleLogs.filter(
          (l) => l.type === 'error' || l.type === 'pageerror'
        );
        result = {
          findings,
          aria_snapshot: aria_snapshot ? String(aria_snapshot).slice(0, 30000) : null,
          console_errors: errors,
          screenshot_path: shotPath,
        };
        break;
      }
    }
    const title = await page.title().catch(() => null);
    return { ok: true, action, url: page.url(), title, console_logs: state.consoleLogs, ...result };
  } catch (e) {
    return {
      ok: false,
      action,
      error: String(e?.message || e),
      url: page.url(),
      console_logs: state.consoleLogs,
    };
  }
}

const SERVE = process.argv[2] === '--serve';

if (SERVE) {
  // Modo persistente: un browser/página para todos los requests hasta EOF.
  const rl = createInterface({ input: process.stdin, terminal: false });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch (e) {
      out({ ok: false, action: 'parse', error: String(e?.message || e) });
      continue;
    }
    try {
      const resp = await handleRequest(req, { persistent: true });
      out(resp);
      if (resp.shutdown) break;
    } catch (e) {
      // Error de infra (browser crasheó): reportar y seguir vivo — el
      // próximo request reintenta ensurePage/browser.
      out({ ok: false, action: req?.action || 'unknown', error: String(e?.message || e) });
      await closeAll();
    }
  }
  await closeAll();
  process.exit(0);
} else {
  // Modo one-shot (compat): un request, una página, cierre.
  let req;
  try {
    req = JSON.parse(process.argv[2] || '{}');
  } catch (e) {
    out({ ok: false, action: 'parse', error: String(e?.message || e) });
    process.exit(0);
  }
  try {
    const resp = await handleRequest(req, { persistent: false });
    out(resp);
  } catch (e) {
    out({ ok: false, action: req?.action || 'unknown', error: String(e?.message || e) });
  } finally {
    await closeAll();
  }
  process.exit(0);
}
