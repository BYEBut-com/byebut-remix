// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STICKERS_DIR = path.resolve(__dirname, '../landing-next/public/assets/stickers');

async function renderPng(svgFilename, width, height) {
  const svgPath = path.join(STICKERS_DIR, svgFilename);
  const pngFilename = svgFilename.replace('.svg', '.png');
  const pngPath = path.join(STICKERS_DIR, pngFilename);

  console.log(`Rendering ${svgFilename} -> ${pngFilename} (${width}x${height} @ 300 DPI)...`);
  const buf = await sharp(svgPath)
    .resize(width, height)
    .png({ quality: 100, compressionLevel: 9 })
    .toBuffer();

  fs.writeFileSync(pngPath, buf);
  console.log(`Saved: ${pngPath} (${buf.length} bytes)`);
}

async function main() {
  try {
    await renderPng('sticker-1-gamer-escolar.svg', 1200, 1200);
    await renderPng('sticker-2-pacto-dispositivo.svg', 1200, 1200);
    await renderPng('sticker-3-onboarding-bienvenida.svg', 1200, 1200);
    await renderPng('sticker-4-espacio-comun.svg', 1200, 1200);
    await renderPng('sticker-5-huella-carbono.svg', 1200, 1200);

    // A5: 154 x 216 mm with bleed at 300 DPI = 1818 x 2551 px
    await renderPng('plancha-stickers-a5.svg', 1818, 2551);

    // A4: 216 x 303 mm with bleed at 300 DPI = 2551 x 3578 px
    await renderPng('plancha-produccion-a4.svg', 2551, 3578);

    console.log('All 300 DPI print-ready PNGs generated successfully!');
  } catch (err) {
    console.error('Error generating PNGs:', err);
    process.exit(1);
  }
}

main();
