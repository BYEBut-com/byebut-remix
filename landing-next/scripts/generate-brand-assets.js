#!/usr/bin/env node
/**
 * generate-brand-assets.js
 *
 * Genera todos los assets estáticos de marca desde el SVG vectorial
 * usando la librería `sharp` (ya instalada en el entorno).
 *
 * Uso:
 *   node scripts/generate-brand-assets.js
 *
 * Salida en landing-next/public/:
 *   favicon.svg          (copia directa del SVG fuente)
 *   apple-touch-icon.png (180×180)
 *   icon-192x192.png
 *   icon-512x512.png
 *   byebut-icon.svg      (copia — ya existe; no sobreescribe si SKIP_EXISTING=1)
 *   og-image-icon.png    (1200×630 open graph placeholder con el logo centrado)
 */

import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(__dirname, '..', 'public');
const SRC_SVG = path.join(PUBLIC, 'byebut-icon.svg');

// ─── SVG source for favicon (inline, tiny) ──────────────────────────────────
// We use the Bio-Kinetic B concept (same as byebut-icon.svg)

async function renderSvgToPng(svgPath, outPath, width, height) {
  const svgBuffer = fs.readFileSync(svgPath);
  await sharp(svgBuffer)
    .resize(width, height)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(outPath);
  console.log(`  ✓  ${path.relative(PUBLIC, outPath)}  (${width}×${height})`);
}

async function main() {
  if (!fs.existsSync(SRC_SVG)) {
    console.error(`\n✗  Source SVG not found: ${SRC_SVG}`);
    console.error('  Run the brand asset generation after ensuring byebut-icon.svg exists.\n');
    process.exit(1);
  }

  console.log('\n🎨  ByeBut Brand Asset Generator\n');

  // 1. favicon.svg — direct copy
  const faviconSvg = path.join(PUBLIC, 'favicon.svg');
  fs.copyFileSync(SRC_SVG, faviconSvg);
  console.log('  ✓  favicon.svg');

  // 2. apple-touch-icon.png (180×180)
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'apple-touch-icon.png'), 180, 180);

  // 3. PWA icons
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'icon-192x192.png'), 192, 192);
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'icon-512x512.png'), 512, 512);
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'icon-maskable-192x192.png'), 192, 192);
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'icon-maskable-512x512.png'), 512, 512);

  // 4. Favicon sizes (for legacy browsers — embedded in favicon.ico if needed)
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'favicon-32x32.png'), 32, 32);
  await renderSvgToPng(SRC_SVG, path.join(PUBLIC, 'favicon-16x16.png'), 16, 16);

  // 5. OG image: 1200×630 dark card with centered icon
  const iconBuf = fs.readFileSync(SRC_SVG);
  const iconPng = await sharp(iconBuf).resize(200, 200).png().toBuffer();
  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background: { r: 13, g: 17, b: 23, alpha: 1 }, // #0D1117
    },
  })
    .composite([{ input: iconPng, gravity: 'centre' }])
    .png()
    .toFile(path.join(PUBLIC, 'og-image-icon.png'));
  console.log('  ✓  og-image-icon.png  (1200×630)');

  console.log('\n✅  All brand assets generated successfully.\n');
}

main().catch((err) => {
  console.error('\n✗  Generation failed:', err.message);
  process.exit(1);
});
