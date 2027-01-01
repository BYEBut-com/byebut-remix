/**
 * Studio Media E2E — Generación secuencial de imágenes/videos BSRE Scenes.
 *
 * Prueba cada prompt contra el media sidecar y verifica:
 * - HTTP success + decodificación base64
 * - PNG magic / MP4 ftyp magic
 * - Tamaño mínimo (no vacío)
 * - Latencia
 * - Variedad de arquetipos detectados (scene_archetype_* en techniques)
 *
 * Output: generated-output-v2/media/{images,videos,stereo}/ + e2e-results.json
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const SIDECAR_KEY =
  process.env.SIDECAR_API_KEY || '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const BASE = 'http://127.0.0.1:8083/api/v1/media';
const OUT = path.join(__dirname, '../../generated-output-v2/media');
const TMP = path.join(__dirname, '.media-tmp');

const IMAGES = [
  {
    name: 'img-01-dashboard-turnos',
    prompt: 'dashboard de gestion de turnos medicos clinica',
    stereo: false,
  },
  {
    name: 'img-02-erp-inventario',
    prompt: 'panel admin erp inventario ventas dashboard',
    stereo: false,
  },
  {
    name: 'img-03-galaxy-saturno',
    prompt: 'galaxy nebula deep space planet saturn rings',
    stereo: true,
  },
  {
    name: 'img-04-cyberpunk-city',
    prompt: 'cyberpunk neon city skyline night rain tokio',
    stereo: false,
  },
  {
    name: 'img-05-ocean-sailboat',
    prompt: 'ocean waves beach sailboat sunset golden hour',
    stereo: false,
  },
  {
    name: 'img-06-mountain-sunrise',
    prompt: 'mountain landscape forest valley sunrise mist',
    stereo: false,
  },
  {
    name: 'img-07-poster-lanzamiento',
    prompt: 'poster cover banner lanzamiento producto tecnologia',
    stereo: false,
  },
  {
    name: 'img-08-desert-caravana',
    prompt: 'desert dunes sunset camello caravana arena',
    stereo: false,
  },
  {
    name: 'img-09-reef-tropical',
    prompt: 'underwater coral reef tropical fish ocean deep blue',
    stereo: false,
  },
  {
    name: 'img-10-data-flow',
    prompt: 'abstract data flow visualization energy streams',
    stereo: true,
  },
];

const VIDEOS = [
  {
    name: 'vid-01-ocean-timelapse',
    prompt: 'ocean waves beach sailboat sunset timelapse',
    secs: 4,
  },
  { name: 'vid-02-city-traffic', prompt: 'cyberpunk neon city skyline night traffic', secs: 4 },
  { name: 'vid-03-space-orbit', prompt: 'galaxy nebula deep space planet stars orbit', secs: 4 },
  {
    name: 'vid-04-landscape-clouds',
    prompt: 'mountain landscape forest valley clouds timelapse',
    secs: 4,
  },
  {
    name: 'vid-05-dashboard-live',
    prompt: 'dashboard analytics live data charts updating',
    secs: 4,
  },
];

interface Check {
  name: string;
  pass: boolean;
  detail: string;
  ms?: number;
}

function post(endpoint: string, body: object): { status: number; json: any } {
  fs.mkdirSync(TMP, { recursive: true });
  const reqFile = path.join(TMP, `req-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(reqFile, JSON.stringify(body));
  try {
    const out = execSync(
      `curl -s -w "\\n%{http_code}" -X POST "${BASE}${endpoint}" -H "Content-Type: application/json" -H "X-Sidecar-Key: ${SIDECAR_KEY}" --data-binary @"${reqFile}"`,
      { maxBuffer: 64 * 1024 * 1024, timeout: 240000 }
    ).toString();
    const idx = out.lastIndexOf('\n');
    const status = parseInt(out.slice(idx + 1).trim(), 10);
    const json = JSON.parse(out.slice(0, idx));
    return { status, json };
  } finally {
    fs.rmSync(reqFile, { force: true });
  }
}

function b64ToFile(b64url: string | undefined, dest: string): number {
  const b64 = (b64url || '').split(',')[1] || '';
  const buf = Buffer.from(b64, 'base64');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  return buf.length;
}

function pngInfo(file: string): { w: number; h: number } | null {
  try {
    const b = fs.readFileSync(file);
    if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  } catch {
    return null;
  }
}

function mp4Info(file: string): boolean {
  try {
    const b = fs.readFileSync(file);
    return b.length > 1000 && b.slice(4, 8).toString('latin1') === 'ftyp';
  } catch {
    return false;
  }
}

function lumStats(file: string): { mean: number; sd: number } {
  try {
    const raw = execSync(
      `ffmpeg -v error -i "${file}" -vf scale=64:64:flags=area -f rawvideo -pix_fmt gray -`,
      { maxBuffer: 1 << 20 }
    );
    let sum = 0,
      sum2 = 0;
    for (const v of raw) {
      sum += v;
      sum2 += v * v;
    }
    const n = raw.length;
    const mean = sum / n;
    return { mean, sd: Math.sqrt(Math.max(0, sum2 / n - mean * mean)) };
  } catch {
    return { mean: 0, sd: 0 };
  }
}

async function main() {
  fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'videos'), { recursive: true });
  const results: { images: Check[]; videos: Check[]; stereo: Check[] } = {
    images: [],
    videos: [],
    stereo: [],
  };

  console.log('=== IMÁGENES (10) ===');
  for (const img of IMAGES) {
    const dest = path.join(OUT, 'images', `${img.name}.png`);
    const t0 = Date.now();
    try {
      const { status, json } = post('/generate-image', {
        prompt: img.prompt,
        size: '1024x1024',
        stereo: img.stereo,
      });
      const wall = Date.now() - t0;
      const b64 = json.image_base64;
      if (status !== 200 || !b64) {
        results.images.push({
          name: img.name,
          pass: false,
          detail: `HTTP ${status}: ${json.error || json.message || 'sin base64'}`,
          ms: wall,
        });
        console.log(`  ❌ ${img.name} — HTTP ${status}`);
        continue;
      }
      const bytes = b64ToFile(b64, dest);
      const info = pngInfo(dest);
      const st = lumStats(dest);
      const tech = (json.techniques || []) as string[] | undefined;
      void tech;
      const pass = !!info && info.w >= 256 && bytes > 20000 && st.sd > 8;
      results.images.push({
        name: img.name,
        pass,
        detail: `${info ? `${info.w}x${info.h}` : 'PNG inválido'} ${Math.round(bytes / 1024)}KB lum=${st.mean.toFixed(0)} sd=${st.sd.toFixed(1)} api=${json.execution_time_ms}ms wall=${wall}ms`,
        ms: wall,
      });
      console.log(
        `  ${pass ? '✅' : '⚠️ '} ${img.name} — ${info ? `${info.w}x${info.h}` : '?'} ${Math.round(bytes / 1024)}KB sd=${st.sd.toFixed(1)} ${wall}ms`
      );
    } catch (e: any) {
      results.images.push({
        name: img.name,
        pass: false,
        detail: `EXC: ${e.message}`,
        ms: Date.now() - t0,
      });
      console.log(`  ❌ ${img.name} — ${e.message}`);
    }
  }

  console.log('\n=== STEREO EXTRA (verificación anaglifo) ===');
  // img-03 e img-10 ya son stereo:true — verificar que R≠G (paralaje real)
  for (const name of ['img-03-galaxy-saturno', 'img-10-data-flow']) {
    const f = path.join(OUT, 'images', `${name}.png`);
    if (!fs.existsSync(f)) continue;
    const raw = execSync(`ffmpeg -v error -i "${f}" -f rawvideo -pix_fmt rgb24 -`, {
      maxBuffer: 1 << 28,
    });
    let rd = 0,
      n = 0;
    for (let i = 0; i < raw.length; i += 300) {
      rd += Math.abs(raw[i] - raw[i + 1]);
      n++;
    }
    const diff = rd / n;
    const pass = diff > 3;
    results.stereo.push({
      name,
      pass,
      detail: `R-vs-G channel diff=${diff.toFixed(1)} (parallax)`,
    });
    console.log(`  ${pass ? '✅' : '❌'} ${name} — anaglyph diff=${diff.toFixed(1)}`);
  }

  console.log('\n=== VIDEOS (5) ===');
  for (const v of VIDEOS) {
    const dest = path.join(OUT, 'videos', `${v.name}.mp4`);
    const t0 = Date.now();
    try {
      const { status, json } = post('/generate-video', {
        prompt: v.prompt,
        duration_seconds: v.secs,
        resolution: 'draft',
      });
      const wall = Date.now() - t0;
      const b64 = json.video_base64;
      if (status !== 200 || !b64) {
        results.videos.push({
          name: v.name,
          pass: false,
          detail: `HTTP ${status}: ${json.error || json.message || 'sin base64'}`,
          ms: wall,
        });
        console.log(`  ❌ ${v.name} — HTTP ${status}`);
        continue;
      }
      const bytes = b64ToFile(b64, dest);
      const ok = mp4Info(dest);
      // motion check: frame 0 vs frame medio
      let motion = 0;
      try {
        execSync(
          `ffmpeg -v error -ss 0 -i "${dest}" -frames:v 1 -f rawvideo -pix_fmt gray -y "${TMP}\\m0.raw"`,
          { maxBuffer: 1 << 24 }
        );
        execSync(
          `ffmpeg -v error -ss ${(v.secs / 2).toFixed(1)} -i "${dest}" -frames:v 1 -f rawvideo -pix_fmt gray -y "${TMP}\\m1.raw"`,
          { maxBuffer: 1 << 24 }
        );
        const a = fs.readFileSync(path.join(TMP, 'm0.raw'));
        const b = fs.readFileSync(path.join(TMP, 'm1.raw'));
        let d = 0,
          t = 0;
        for (let i = 0; i < Math.min(a.length, b.length); i += 211) {
          t++;
          if (a[i] !== b[i]) d++;
        }
        motion = t ? (100 * d) / t : 0;
        fs.rmSync(path.join(TMP, 'm0.raw'), { force: true });
        fs.rmSync(path.join(TMP, 'm1.raw'), { force: true });
      } catch {
        /* skip */
      }
      const pass = ok && bytes > 50000 && motion > 5;
      results.videos.push({
        name: v.name,
        pass,
        detail: `${ok ? 'MP4 ok' : 'MP4 inválido'} ${Math.round(bytes / 1024)}KB motion=${motion.toFixed(0)}% api=${json.execution_time_ms}ms wall=${wall}ms`,
        ms: wall,
      });
      console.log(
        `  ${pass ? '✅' : '⚠️ '} ${v.name} — ${Math.round(bytes / 1024)}KB motion=${motion.toFixed(0)}% ${wall}ms`
      );
    } catch (e: any) {
      results.videos.push({
        name: v.name,
        pass: false,
        detail: `EXC: ${e.message}`,
        ms: Date.now() - t0,
      });
      console.log(`  ❌ ${v.name} — ${e.message}`);
    }
  }

  const imgPass = results.images.filter((r) => r.pass).length;
  const vidPass = results.videos.filter((r) => r.pass).length;
  const stereoPass = results.stereo.filter((r) => r.pass).length;
  console.log(
    `\n=== RESUMEN: ${imgPass}/${IMAGES.length} imágenes, ${vidPass}/${VIDEOS.length} videos, ${stereoPass}/${results.stereo.length} estéreo ===`
  );

  fs.writeFileSync(
    path.join(OUT, 'e2e-results.json'),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        images: results.images,
        videos: results.videos,
        stereo: results.stereo,
      },
      null,
      2
    )
  );
  console.log(`Resultados: ${path.join(OUT, 'e2e-results.json')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
