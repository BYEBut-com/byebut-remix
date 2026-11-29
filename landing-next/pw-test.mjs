import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const logs = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`);
});
page.on('pageerror', (e) => logs.push(`[pageerror] ${String(e).slice(0, 500)}`));
page.on('requestfailed', (r) => logs.push(`[reqfail] ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));

await page.goto('https://www.byebut.com/', { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForTimeout(3000);

// Estado de hidratación: ¿React adjuntó handlers?
const probe = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Soluciones'));
  if (!btn) return { found: false };
  const keys = Object.keys(btn).filter((k) => k.startsWith('__react'));
  return { found: true, reactKeys: keys.length, text: btn.textContent?.trim() };
});
console.log('PROBE:', JSON.stringify(probe));

// Click en Soluciones
await page.click('button:has-text("Soluciones")', { timeout: 5000 }).catch((e) => console.log('CLICK FAIL', e.message));
await page.waitForTimeout(800);
const menuOpen = await page.evaluate(() => {
  const links = [...document.querySelectorAll('a')].filter((a) => a.textContent?.trim() === 'Familias');
  return { familiesLinks: links.length, visible: links.some((a) => a.offsetParent !== null) };
});
console.log('MENU:', JSON.stringify(menuOpen));

// Click en Iniciar Sesión
await page.click('button:has-text("Iniciar Sesión")', { timeout: 5000 }).catch((e) => console.log('CLICK2 FAIL', e.message));
await page.waitForTimeout(1200);
const modal = await page.evaluate(() => {
  const el = document.querySelector('input[type="email"]');
  return { emailInputVisible: !!el && el.offsetParent !== null };
});
console.log('MODAL:', JSON.stringify(modal));

console.log('--- CONSOLE (errors/warnings) ---');
logs.slice(0, 40).forEach((l) => console.log(l));

await browser.close();
