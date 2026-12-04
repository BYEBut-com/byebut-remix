#!/usr/bin/env node
// browser-agent — driver Playwright headless para el BrowserAgent del swarm.
// Uso: node scripts/browser-agent.mjs '<json-request>'
// Request: { action, url?, selector?, script?, text?, viewport?, full_page?,
//            output_dir?, timeout_ms?, wait_until? }
// Actions: navigate | screenshot | console | eval | click | type | text | hover
// Responde JSON por stdout: { ok, action, url, title, console_logs[],
//   screenshot_path?, text?, result?, error? }
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DEFAULT_OUT = join(ROOT, '.agents', 'data', 'browser-artifacts');

function out(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }
function fail(action, error, extra = {}) { out({ ok: false, action, error: String(error?.message || error), ...extra }); process.exit(0); }

let req;
try { req = JSON.parse(process.argv[2] || '{}'); }
catch (e) { fail('parse', e); }

const {
  action = 'navigate',
  url,
  selector,
  script,
  text,
  viewport = { width: 1280, height: 800 },
  full_page = false,
  output_dir = DEFAULT_OUT,
  timeout_ms = 30000,
  wait_until = 'domcontentloaded',
} = req;

if (!['navigate', 'screenshot', 'console', 'eval', 'click', 'type', 'text', 'hover'].includes(action))
  fail(action, `action inválida: ${action}`);
if (!url && action !== 'eval') fail(action, 'falta url');

mkdirSync(output_dir, { recursive: true });
const shotPath = join(output_dir, `shot-${randomUUID().slice(0, 8)}.png`);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport });
const page = await context.newPage();
const consoleLogs = [];
page.on('console', m => { if (consoleLogs.length < 50) consoleLogs.push({ type: m.type(), text: m.text().slice(0, 500) }); });
page.on('pageerror', e => { if (consoleLogs.length < 50) consoleLogs.push({ type: 'pageerror', text: String(e).slice(0, 500) }); });

try {
  if (url) {
    await page.goto(url, { waitUntil: wait_until, timeout: timeout_ms });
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
      result = { console_logs: consoleLogs };
      break;
    case 'eval': {
      if (!script) fail(action, 'falta script para eval');
      result = { value: await page.evaluate(script) };
      break;
    }
    case 'click': {
      if (!selector) fail(action, 'falta selector');
      await page.click(selector, { timeout: timeout_ms });
      result = { clicked: selector };
      break;
    }
    case 'type': {
      if (!selector || text === undefined) fail(action, 'faltan selector/text');
      await page.fill(selector, String(text), { timeout: timeout_ms });
      result = { typed: selector };
      break;
    }
    case 'text': {
      if (!selector) fail(action, 'falta selector');
      result = { text: await page.textContent(selector, { timeout: timeout_ms }) };
      break;
    }
    case 'hover': {
      if (!selector) fail(action, 'falta selector');
      await page.hover(selector, { timeout: timeout_ms });
      result = { hovered: selector };
      break;
    }
  }
  const title = await page.title().catch(() => null);
  out({ ok: true, action, url: page.url(), title, console_logs: consoleLogs, ...result });
} catch (e) {
  fail(action, e, { url: page.url(), console_logs: consoleLogs });
} finally {
  await browser.close();
}
