/**
 * Genera imágenes BSRE Scenes para landings por vertical.
 * Reemplaza SVG estáticos con assets procedurales reales.
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SIDECAR_URL = 'http://127.0.0.1:8083';
const SIDECAR_KEY = '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const OUTPUT_DIR = join(ROOT, '..', 'landing-next', 'public', 'images', 'verticals');

const VERTICALS = [
  { slug: 'carbon', prompt: 'carbon footprint forest green sustainable nature trees' },
  { slug: 'esg', prompt: 'ESG green city skyscrapers solar panels renewable energy' },
  { slug: 'health', prompt: 'healthcare dashboard medical clean modern ui' },
  { slug: 'education', prompt: 'school classroom students learning books modern' },
];

interface GenerateResult {
  slug: string;
  success: boolean;
  path?: string;
  error?: string;
}

async function generateImage(slug: string, prompt: string): Promise<GenerateResult> {
  try {
    const res = await fetch(`${SIDECAR_URL}/api/v1/media/generate-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
      },
      body: JSON.stringify({
        prompt,
        format: 'png',
        width: 1200,
        height: 675,
        quality: 'high',
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      return { slug, success: false, error: `HTTP ${res.status}: ${err}` };
    }

    const data = await res.json();
    const base64 = data.image_base64 || data.image;
    if (!base64) {
      return { slug, success: false, error: 'No base64 in response' };
    }

    const buffer = Buffer.from(base64.split(',')[1] || base64, 'base64');
    const filename = `${slug}-hero.png`;
    const filepath = join(OUTPUT_DIR, filename);

    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(filepath, buffer);

    return { slug, success: true, path: filepath };
  } catch (e) {
    return { slug, success: false, error: String(e) };
  }
}

async function main() {
  console.log('Generando imágenes BSRE para verticales...');
  const results: GenerateResult[] = [];

  for (const v of VERTICALS) {
    console.log(`  → ${v.slug}: ${v.prompt}`);
    const r = await generateImage(v.slug, v.prompt);
    results.push(r);
    if (r.success) {
      console.log(`    ✓ ${r.path}`);
    } else {
      console.log(`    ✗ ${r.error}`);
    }
  }

  console.log('\n=== RESUMEN ===');
  for (const r of results) {
    console.log(`${r.slug}: ${r.success ? '✅' : '❌'} ${r.path || r.error}`);
  }

  // Actualizar verticals.ts con rutas PNG
  const verticalsPath = join(ROOT, '..', 'landing-next', 'src', 'data', 'verticals.ts');
  const content = readFileSync(verticalsPath, 'utf8');
  const updated = content.replace(
    /heroImage: '\/images\/verticals\/([a-z]+)-hero\.svg'/g,
    "heroImage: '/images/verticals/$1-hero.png'"
  );
  writeFileSync(verticalsPath, updated, 'utf8');
  console.log('\nActualizado verticals.ts → PNG paths');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
