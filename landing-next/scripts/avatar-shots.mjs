/**
 * avatar-shots — screenshots de cada skin del Avatar3D para iteración
 * visual de diseños. Uso: node scripts/avatar-shots.mjs [baseUrl]
 * Genera reports/avatars/<skinId>.png (240x290 canvas del wrap).
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '..', 'reports', 'avatars');
const BASE = process.argv[2] ?? 'http://127.0.0.1:3100';

// Los ids se leen de types.ts — nunca hardcodear (cambian con cada skin).
const typesSrc = readFileSync(join(ROOT, 'src/components/avatar3d/types.ts'), 'utf8');
const SKINS = [...typesSrc.matchAll(/id: '([^']+)'/g)].map((m) => m[1]);

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

for (const skin of SKINS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((id) => {
    try {
      localStorage.setItem('byebut-avatar-skin', id);
      localStorage.removeItem('byebut:avatar3d:forge');
    } catch {}
  }, skin);
  const page = await ctx.newPage();
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('.avatar3d-wrap .avatar3d-canvas canvas', { timeout: 30000 });
    // Dejar renderizar varios frames (idle + primer emote).
    await page.waitForTimeout(2500);
    const el = page.locator('.avatar3d-wrap').first();
    await el.screenshot({ path: join(OUT, `${skin}.png`) });
    console.log(`ok ${skin}`);
  } catch (e) {
    console.log(`FAIL ${skin}: ${e.message}`);
  }
  await ctx.close();
}

await browser.close();
console.log(`done -> ${OUT}`);
