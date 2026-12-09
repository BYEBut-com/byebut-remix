#!/usr/bin/env node
/**
 * ux-shots.mjs — Auditoría UX de la landing: screenshots + reporte legible.
 *
 * Por cada ruta genera en .ux-shots/<ruta>/:
 *   desktop.png / mobile.png   → screenshots fullPage (para revisión humana)
 *   desktop.txt / mobile.txt   → árbol de accesibilidad renderizado (aria snapshot)
 *   report.txt                 → errores de consola, overflow horizontal,
 *                                imágenes sin alt, inputs sin label, contraste básico
 *
 * Uso:
 *   node scripts/ux-shots.mjs                 # home + sectores default
 *   MSYS_NO_PATHCONV=1 node scripts/ux-shots.mjs / /families /pricing
 *   BASE_URL=http://127.0.0.1:3100 node scripts/ux-shots.mjs
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3100';
const OUT = join(process.cwd(), '.ux-shots');

const DEFAULT_ROUTES = [
  '/',
  '/families',
  '/schools',
  '/enterprise',
  '/healthcare',
  '/government',
  '/retail',
  '/eco-timing',
  '/video-studio',
  '/tech-startups',
  '/office',
];

const routes = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_ROUTES;

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

const slug = (route) => (route === '/' ? 'home' : route.replace(/^\//, '').replace(/\//g, '_'));

/** Auditoría DOM ejecutada en la página: devuelve líneas de hallazgos. */
const AUDIT_FN = () => {
  const findings = [];
  const doc = document.documentElement;

  // Overflow horizontal
  if (doc.scrollWidth > doc.clientWidth + 1) {
    findings.push(
      `OVERFLOW-X: scrollWidth=${doc.scrollWidth} > clientWidth=${doc.clientWidth} (scroll horizontal en ${doc.clientWidth}px)`
    );
  }

  // Imágenes sin alt
  document.querySelectorAll('img').forEach((img, i) => {
    if (!img.hasAttribute('alt')) findings.push(`IMG[${i}] sin atributo alt: ${img.src.slice(-80)}`);
  });

  // Inputs/selects/textareas sin label asociado ni aria-label
  document.querySelectorAll('input, select, textarea').forEach((el, i) => {
    const id = el.id;
    const labelled =
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      (id && document.querySelector(`label[for="${id}"]`)) ||
      el.closest('label');
    if (!labelled && el.type !== 'hidden') {
      findings.push(`FIELD[${i}] <${el.tagName.toLowerCase()}> sin label: name=${el.name || '-'} type=${el.type || '-'}`);
    }
  });

  // Botones/links vacíos o sin nombre accesible
  document.querySelectorAll('button, a[href]').forEach((el, i) => {
    const text = (el.textContent || '').trim();
    const aria = el.getAttribute('aria-label');
    const hasImg = el.querySelector('img[alt]:not([alt=""])');
    if (!text && !aria && !hasImg) {
      findings.push(`CTL[${i}] <${el.tagName.toLowerCase()}> sin nombre accesible: ${(el.getAttribute('href') || el.className || '').toString().slice(0, 80)}`);
    }
  });

  // Headings: saltos de nivel
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  let prev = 0;
  headings.forEach((h) => {
    const lvl = parseInt(h.tagName[1], 10);
    if (prev && lvl > prev + 1) {
      findings.push(`HEADING salto h${prev}→h${lvl}: "${(h.textContent || '').trim().slice(0, 60)}"`);
    }
    prev = lvl;
  });
  const h1Count = headings.filter((h) => h.tagName === 'H1').length;
  if (h1Count !== 1) findings.push(`H1 count = ${h1Count} (esperado 1)`);

  // Contraste básico texto pequeño sobre fondo (muestrea elementos visibles)
  const lum = (r, g, b) => {
    const f = (c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const parseRgb = (s) => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const effectiveBg = (el) => {
    let node = el;
    while (node && node !== document.body) {
      const bg = parseRgb(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.5) return bg;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  let checked = 0;
  document.querySelectorAll('p, span, h1, h2, h3, h4, li, a, button, label, td, th').forEach((el) => {
    if (checked >= 400) return;
    const text = (el.textContent || '').trim();
    if (!text || el.children.length > 3) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    const size = parseFloat(cs.fontSize);
    if (size < 12) return;
    const fg = parseRgb(cs.color);
    if (!fg || fg.a < 0.5) return;
    const bg = effectiveBg(el);
    const l1 = lum(fg.r, fg.g, fg.b);
    const l2 = lum(bg.r, bg.g, bg.b);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const min = size >= 18 || (size >= 14 && parseInt(cs.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < min) {
      checked++;
      findings.push(
        `CONTRASTE ${ratio.toFixed(2)}:1 (min ${min}) fs=${size}px "${text.slice(0, 50)}" color=${cs.color} bg=rgb(${bg.r},${bg.g},${bg.b})`
      );
    }
  });

  // Elementos clickeables muy chicos en mobile (<44px táctil recomendado)
  if (window.innerWidth < 768) {
    document.querySelectorAll('a[href], button').forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32)) {
        const text = (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40);
        findings.push(`TAP[${i}] target ${Math.round(r.width)}x${Math.round(r.height)}px <32px: "${text}"`);
      }
    });
  }

  return findings;
};

const browser = await chromium.launch();
const summary = [];
try {
  for (const route of routes) {
    const dir = join(OUT, slug(route));
    mkdirSync(dir, { recursive: true });
    const report = [`# ${route}`, `base: ${BASE}`, ''];

    for (const vp of viewports) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
      });
      const consoleErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
      });
      page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${String(err).slice(0, 200)}`));

      try {
        await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 45000 });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(dir, `${vp.name}.png`), fullPage: true });

        // Árbol de accesibilidad renderizado
        try {
          const snap = await page.locator('body').ariaSnapshot();
          writeFileSync(join(dir, `${vp.name}.txt`), snap);
        } catch {
          /* ariaSnapshot no disponible */
        }

        const findings = await page.evaluate(AUDIT_FN);
        report.push(`## ${vp.name} (${vp.width}x${vp.height})`);
        if (consoleErrors.length) {
          report.push('consola:', ...consoleErrors.map((e) => `  ! ${e}`));
        }
        if (findings.length) {
          report.push(...findings.map((f) => `  ${f}`));
        } else {
          report.push('  (sin hallazgos)');
        }
        report.push('');
        console.log(`✓ ${route} [${vp.name}] — ${findings.length} hallazgos, ${consoleErrors.length} errores consola`);
      } catch (err) {
        report.push(`## ${vp.name} — ERROR: ${err.message.split('\n')[0]}`);
        console.log(`✗ ${route} [${vp.name}] — ${err.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }

    writeFileSync(join(dir, 'report.txt'), report.join('\n'));
    summary.push(route);
  }
} finally {
  await browser.close();
}
console.log(`Listo → ${OUT} (${summary.length} rutas)`);
