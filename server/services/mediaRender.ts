/**
 * Media Render — compositor de timelines del Video Studio.
 *
 * Recibe un TimelineState serializado (tracks/clips del editor multi-track),
 * descarga los binarios de los assets referenciados (media_assets del owner),
 * arma un filtergraph de ffmpeg y produce un MP4 1280x720@30fps que se
 * persiste como media_asset kind='video'.
 *
 * Semántica honesta (documentada en la respuesta `warnings`):
 *  - Pistas 'video' e 'image' visibles producen video; 'audio' produce audio.
 *  - El audio embebido en clips de video NO se mezcla (solo pistas audio).
 *  - Pistas 'text' se dibujan con drawtext si hay fuente disponible
 *    (MEDIA_FONT_PATH o rutas conocidas del SO); si no, se omiten con warning.
 *  - Pistas 'effect' y clips invisibles/muted se ignoran.
 *  - Clips solapados en la misma pista se renderizan todos (el último gana).
 */

import { spawn } from 'child_process';
import { mkdtemp, writeFile, readFile, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { getAssetBinary, saveAsset } from './mediaStudio.js';

const W = 1280;
const H = 720;
const FPS = 30;
const MAX_DURATION_SEC = 600;
const RENDER_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_CONCURRENT_RENDERS = 2;

let activeRenders = 0;

export interface RenderClip {
  id?: string;
  label?: string;
  assetId?: string;
  text?: string;
  startSec: number;
  durationSec: number;
  muted?: boolean;
  volume?: number;
  /** Opacidad 0–1 para clips visuales (default 1). */
  opacity?: number;
  /** Fade de video/imagen al inicio y fin del clip (segundos, default 0). */
  fadeInSec?: number;
  fadeOutSec?: number;
  /** Transición de entrada visual: slide-* mueve el overlay, 'fade' = alpha fade. */
  transitionIn?: 'none' | 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down';
  transitionSec?: number;
  /** Estilo para clips de texto. */
  fontSize?: number;
  textPosition?: 'top' | 'center' | 'bottom';
}

export interface RenderTrack {
  kind: string;
  visible?: boolean;
  clips: RenderClip[];
}

export interface RenderTimeline {
  durationSec: number;
  tracks: RenderTrack[];
}

export interface RenderResult {
  asset: unknown;
  warnings: string[];
  durationSec: number;
}

function escDrawtext(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/,/g, '\\,')
    .replace(/%/g, '\\%')
    .replace(/[\][\];\n\r]/g, ' ');
}

function findFontPath(): string | null {
  const envPath = process.env.MEDIA_FONT_PATH;
  if (envPath && existsSync(envPath)) return envPath.replace(/\\/g, '/');
  const candidates = [
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeui.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/aac': 'aac',
};

export async function renderTimeline(
  ownerUserId: string,
  input: { timeline: RenderTimeline; project_id?: string; organization_id?: string }
): Promise<RenderResult> {
  if (activeRenders >= MAX_CONCURRENT_RENDERS) {
    throw new Error('RENDER_BUSY: too many concurrent renders');
  }
  const { timeline } = input;
  const durationSec = Math.min(MAX_DURATION_SEC, Math.max(1, Number(timeline.durationSec) || 10));
  const warnings: string[] = [];

  // Recopilar clips renderizables.
  const visualClips: { clip: RenderClip; kind: 'video' | 'image' }[] = [];
  const audioClips: RenderClip[] = [];
  const textClips: RenderClip[] = [];

  for (const track of timeline.tracks ?? []) {
    if (track.visible === false) continue;
    for (const clip of track.clips ?? []) {
      if (clip.muted) continue;
      const start = Number(clip.startSec);
      const dur = Number(clip.durationSec);
      if (!Number.isFinite(start) || !Number.isFinite(dur) || start < 0 || dur <= 0) continue;
      if (start >= durationSec) continue;
      const c = { ...clip, startSec: start, durationSec: Math.min(dur, durationSec - start) };
      if (track.kind === 'video' || track.kind === 'image') {
        if (!c.assetId) {
          warnings.push(`clip "${c.label || c.id || '?'}" sin asset — omitido`);
          continue;
        }
        visualClips.push({ clip: c, kind: track.kind });
      } else if (track.kind === 'audio') {
        if (!c.assetId) {
          warnings.push(`clip de audio "${c.label || c.id || '?'}" sin asset — omitido`);
          continue;
        }
        audioClips.push(c);
      } else if (track.kind === 'text') {
        textClips.push(c);
      }
    }
  }

  if (visualClips.length === 0 && textClips.length === 0) {
    throw new Error('RENDER_EMPTY: timeline has no visual clips');
  }

  activeRenders++;
  const workDir = await mkdtemp(join(tmpdir(), 'byebut-render-'));
  try {
    // Descargar assets únicos a disco.
    const assetFiles = new Map<string, { path: string; mime: string }>();
    const neededIds = new Set<string>();
    for (const { clip } of visualClips) neededIds.add(clip.assetId!);
    for (const clip of audioClips) neededIds.add(clip.assetId!);

    let idx = 0;
    for (const assetId of neededIds) {
      const result = await getAssetBinary(ownerUserId, assetId);
      if (!result) throw new Error(`ASSET_NOT_FOUND: ${assetId}`);
      const ext = EXT_BY_MIME[result.asset.mime_type] || 'bin';
      const path = join(workDir, `asset_${idx++}.${ext}`);
      const buffer = Buffer.from(await result.blob.arrayBuffer());
      await writeFile(path, buffer);
      assetFiles.set(assetId, { path, mime: result.asset.mime_type });
    }

    const outPath = join(workDir, 'output.mp4');
    const args = buildFfmpegArgs({
      visualClips,
      audioClips,
      textClips,
      assetFiles,
      durationSec,
      fontPath: findFontPath(),
      outPath,
      warnings,
    });

    await runFfmpeg(args);
    if (!existsSync(outPath)) throw new Error('RENDER_FAILED: ffmpeg produced no output');

    const outBuffer = await readFile(outPath);
    const asset = await saveAsset(ownerUserId, {
      project_id: input.project_id,
      organization_id: input.organization_id,
      kind: 'video',
      prompt: `timeline-render:${randomUUID().slice(0, 8)}`,
      provider: 'ffmpeg',
      mime_type: 'video/mp4',
      data_base64: outBuffer.toString('base64'),
      duration_seconds: durationSec,
      generation_meta: { renderer: 'ffmpeg', timeline_duration_sec: durationSec },
    });

    return { asset, warnings, durationSec };
  } finally {
    activeRenders--;
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ─── ffmpeg filtergraph ──────────────────────────────────────────────────────

function buildFfmpegArgs(opts: {
  visualClips: { clip: RenderClip; kind: 'video' | 'image' }[];
  audioClips: RenderClip[];
  textClips: RenderClip[];
  assetFiles: Map<string, { path: string; mime: string }>;
  durationSec: number;
  fontPath: string | null;
  outPath: string;
  warnings: string[];
}): string[] {
  const {
    visualClips,
    audioClips,
    textClips,
    assetFiles,
    durationSec,
    fontPath,
    outPath,
    warnings,
  } = opts;
  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
  const filters: string[] = [];
  const D = durationSec.toFixed(3);

  // Input 0: fondo negro.
  args.push('-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:r=${FPS}:d=${D}`);

  // Inputs visuales: uno por clip (permite duraciones/loops distintos).
  const videoChains: string[] = [];
  let vi = 1;
  for (const { clip, kind } of visualClips) {
    const file = assetFiles.get(clip.assetId!)!;
    const dur = clip.durationSec.toFixed(3);
    const start = clip.startSec.toFixed(3);
    const durNum = clip.durationSec;
    const fi = Math.min(
      Math.max(
        0,
        clip.fadeInSec ?? (clip.transitionIn === 'fade' ? (clip.transitionSec ?? 0.5) : 0)
      ),
      durNum / 2
    );
    const fo = Math.min(Math.max(0, clip.fadeOutSec ?? 0), durNum / 2);
    const opacity = Math.max(0, Math.min(1, clip.opacity ?? 1));
    if (kind === 'image') {
      args.push('-loop', '1', '-framerate', String(FPS), '-t', dur, '-i', file.path);
    } else {
      args.push('-stream_loop', '-1', '-i', file.path);
    }
    const pre = kind === 'image' ? `fps=${FPS},trim=duration=${dur}` : `trim=duration=${dur}`;
    // Fades/opacity sobre alpha (rgba) en tiempo local 0..dur; setpts al final.
    let chain =
      `[${vi}:v]${pre},scale=${W}:${H}:force_original_aspect_ratio=decrease,` +
      `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=rgba,` +
      `colorchannelmixer=aa=${opacity.toFixed(3)}`;
    if (fi > 0.01) chain += `,fade=t=in:st=0:d=${fi.toFixed(3)}:alpha=1`;
    if (fo > 0.01) chain += `,fade=t=out:st=${(durNum - fo).toFixed(3)}:d=${fo.toFixed(3)}:alpha=1`;
    chain += `,setpts=PTS-STARTPTS+${start}/TB[v${vi}]`;
    filters.push(chain);
    videoChains.push(`[v${vi}]`);
    vi++;
  }

  // Cadena de overlays sobre el fondo (con transiciones slide opcionales).
  let cur = '0:v';
  for (let k = 0; k < videoChains.length; k++) {
    const inputIdx = k + 1;
    const clip = visualClips[k]?.clip;
    if (!clip) continue;
    const start = clip.startSec.toFixed(3);
    const end = (clip.startSec + clip.durationSec).toFixed(3);
    const out = k === videoChains.length - 1 ? 'vbase' : `vov${k}`;

    // Slide-in: x/y animados durante los primeros transitionSec del clip.
    const ts = Math.min(Math.max(0.1, clip.transitionSec ?? 0.5), clip.durationSec);
    const s3 = clip.startSec.toFixed(3);
    const ts3 = ts.toFixed(3);
    const win = `between(t,${s3},${(clip.startSec + ts).toFixed(3)})`;
    let xExpr = '0';
    let yExpr = '0';
    switch (clip.transitionIn) {
      case 'slide-left': // entra desde la derecha
        xExpr = `if(${win},${W}*(1-(t-${s3})/${ts3}),0)`;
        break;
      case 'slide-right': // entra desde la izquierda
        xExpr = `if(${win},${W}*((t-${s3})/${ts3}-1),0)`;
        break;
      case 'slide-up': // entra desde abajo
        yExpr = `if(${win},${H}*(1-(t-${s3})/${ts3}),0)`;
        break;
      case 'slide-down': // entra desde arriba
        yExpr = `if(${win},${H}*((t-${s3})/${ts3}-1),0)`;
        break;
    }
    const pos = xExpr !== '0' || yExpr !== '0' ? `:x='${xExpr}':y='${yExpr}'` : '';
    filters.push(
      `[${cur}][v${inputIdx}]overlay=0:0${pos}:enable='between(t,${start},${end})'[${out}]`
    );
    cur = out;
  }
  // Si no hay clips visuales con asset pero hay texto, la base es 0:v directo.
  let videoLabel = videoChains.length > 0 ? cur : '0:v';

  // Textos (drawtext) — último eslabón de la cadena de video.
  const renderableTexts = textClips.filter((c) => (c.text || c.label || '').trim().length > 0);
  if (renderableTexts.length > 0 && !fontPath) {
    warnings.push(
      'text clips omitidos: no se encontró fuente para drawtext (configurar MEDIA_FONT_PATH)'
    );
  }
  if (fontPath) {
    for (const clip of renderableTexts) {
      const start = clip.startSec.toFixed(3);
      const end = (clip.startSec + clip.durationSec).toFixed(3);
      const text = escDrawtext((clip.text || clip.label || '').trim());
      const font = fontPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      const fontSize = Math.max(8, Math.min(400, Math.round(clip.fontSize ?? 56)));
      const yExpr =
        clip.textPosition === 'center'
          ? 'y=(h-text_h)/2'
          : clip.textPosition === 'bottom'
            ? 'y=h*0.80'
            : 'y=h*0.12';
      const next = `vtxt${Math.round(clip.startSec * 1000)}`;
      filters.push(
        `[${videoLabel}]drawtext=fontfile='${font}':text='${text}':fontsize=${fontSize}:` +
          `fontcolor=white:borderw=2:bordercolor=black@0.6:` +
          `x=(w-text_w)/2:${yExpr}:enable='between(t,${start},${end})'[${next}]`
      );
      videoLabel = next;
    }
  }
  filters.push(`[${videoLabel}]null[vout]`);
  const videoOut = 'vout';

  // Audio: base silenciosa + clips de pistas audio.
  args.push('-f', 'lavfi', '-t', D, '-i', 'anullsrc=r=48000:cl=stereo');
  const silentIdx = vi; // siguiente input libre
  vi++;
  const audioChains: string[] = [];
  let ai = silentIdx + 1;
  for (const clip of audioClips) {
    const file = assetFiles.get(clip.assetId!)!;
    const dur = clip.durationSec.toFixed(3);
    const startMs = Math.round(clip.startSec * 1000);
    const vol = Math.max(0, Math.min(1, Number(clip.volume ?? 1)));
    args.push('-i', file.path);
    const durNum = clip.durationSec;
    const fi = Math.min(Math.max(0, clip.fadeInSec ?? 0), durNum / 2);
    const fo = Math.min(Math.max(0, clip.fadeOutSec ?? 0), durNum / 2);
    let achain = `[${ai}:a]atrim=duration=${dur},asetpts=PTS-STARTPTS,` + `volume=${vol}`;
    if (fi > 0.01) achain += `,afade=t=in:st=0:d=${fi.toFixed(3)}`;
    if (fo > 0.01) achain += `,afade=t=out:st=${(durNum - fo).toFixed(3)}:d=${fo.toFixed(3)}`;
    achain += `,adelay=${startMs}|${startMs}[a${ai}]`;
    filters.push(achain);
    audioChains.push(`[a${ai}]`);
    ai++;
  }
  let audioLabel: string;
  if (audioChains.length === 0) {
    audioLabel = `${silentIdx}:a`;
  } else {
    const inputs = [`[${silentIdx}:a]`, ...audioChains].join('');
    filters.push(`${inputs}amix=inputs=${audioChains.length + 1}:normalize=0:duration=first[aout]`);
    audioLabel = 'aout';
  }
  const audioOut = audioLabel.includes(':') ? `${silentIdx}:a` : audioLabel;

  args.push('-filter_complex', filters.join(';'));
  // -map: los labels del filtergraph van entre corchetes; los stream
  // specifiers de input ("N:a") van sin corchetes.
  args.push('-map', `[${videoOut}]`, '-map', audioOut.includes(':') ? audioOut : `[${audioOut}]`);
  args.push('-t', D, '-r', String(FPS));
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
  args.push('-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart');
  args.push('-shortest', outPath);

  return args;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('RENDER_TIMEOUT: ffmpeg excedió el tiempo máximo'));
    }, RENDER_TIMEOUT_MS);
    child.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`FFMPEG_SPAWN_FAILED: ${e.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`FFMPEG_EXIT_${code}: ${stderr.slice(-2000)}`));
    });
  });
}
