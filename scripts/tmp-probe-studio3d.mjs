// Probe temporal: audita /studio/3d, /studio/generator, /studio/gallery y /showcase/models
// como usuario real — consola, canvas, clickeabilidad de controles clave.
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:3100';
const pages = ['/studio/3d', '/studio/generator', '/studio/gallery', '/showcase/models', '/studio'];

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });

for (const path of pages) {
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0, 200)}`);
  });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${String(e).slice(0, 200)}`));
  page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url().slice(0, 140)} ${r.failure()?.errorText}`));

  try {
    await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
  } catch (e) {
    logs.push(`[goto] ${e.message.split('\n')[0]}`);
  }
  await page.waitForTimeout(4000);

  const info = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')].map((c) => ({
      w: c.width, h: c.height,
      visible: !!(c.offsetWidth || c.offsetHeight),
    }));
    const buttons = [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent !== null)
      .map((b) => (b.innerText || b.getAttribute('aria-label') || b.title || '').trim())
      .filter(Boolean)
      .slice(0, 40);
    const inputs = [...document.querySelectorAll('input,textarea,select')].filter(
      (i) => i.offsetParent !== null
    ).length;
    return {
      title: document.title,
      h1: document.querySelector('h1')?.innerText || null,
      bodyText: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300),
      canvases,
      buttonCount: buttons.length,
      buttons,
      inputs,
    };
  });

  console.log(`\n===== ${path} =====`);
  console.log('title:', info.title);
  console.log('h1:', info.h1);
  console.log('canvases:', JSON.stringify(info.canvases));
  console.log('buttons(' + info.buttonCount + '):', info.buttons.join(' | '));
  console.log('inputs:', info.inputs);
  console.log('body:', info.bodyText);
  console.log('--- console/network issues ---');
  console.log(logs.length ? logs.slice(0, 15).join('\n') : '(none)');
  await page.close();
}
await browser.close();
