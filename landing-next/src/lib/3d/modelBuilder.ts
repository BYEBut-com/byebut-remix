import { EditablePart, PrimitiveSpec, partsToCompositeSpec } from './modelParser';

export interface SavedModelVersion {
  id: string;
  name: string;
  timestamp: string;
  spec: PrimitiveSpec;
  parts: EditablePart[];
}

export interface KernelGenerateResponse {
  glbBuffer: ArrayBuffer;
  glbUrl?: string;
  latencyMs: number;
  source: string;
}

const STORAGE_KEY = 'byebut_lab3d_models_v1';
const MAX_HISTORY = 10;

export function hexToRgba(hex: string, alpha = 1): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? Number(r.toFixed(4)) : 0.22,
    Number.isFinite(g) ? Number(g.toFixed(4)) : 0.74,
    Number.isFinite(b) ? Number(b.toFixed(4)) : 0.97,
    alpha,
  ];
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const stripped = base64.replace(/^data:[^;]+;base64,/, '');
  const binary = atob(stripped);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Calls the Next.js proxy `/api/kernel3d/generate` (which forwards to
 * rust-media-sidecar `/api/v1/media/kernel3d/generate`) to build a GLB from a PrimitiveSpec.
 */
export async function buildGlbFromParts(
  name: string,
  parts: EditablePart[],
  options?: {
    endpoint?: string;
    strict?: boolean;
  }
): Promise<KernelGenerateResponse> {
  const endpoint = options?.endpoint || '/api/kernel3d/generate';
  const primary = parts[0];
  const primitive = partsToCompositeSpec(parts);

  const payload = {
    name,
    primitive,
    format: 'glb',
    strict: options?.strict ?? false,
    color_rgba: primary ? hexToRgba(primary.color) : [0.22, 0.74, 0.97, 1],
    metallic: primary?.metalness ?? 0.1,
    roughness: primary?.roughness ?? 0.45,
  };

  const t0 = performance.now();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Error ${res.status} regenerando GLB: ${errText || res.statusText}`);
  }

  if (
    contentType.includes('model/gltf-binary') ||
    contentType.includes('application/octet-stream')
  ) {
    const glbBuffer = await res.arrayBuffer();
    return {
      glbBuffer,
      latencyMs: Math.round(performance.now() - t0),
      source: 'rust-kernel3d-binary',
    };
  }

  const data = (await res.json()) as {
    glb_base64?: string;
    data_base64?: string;
    download_base64?: string;
    glbUrl?: string;
    url?: string;
    source?: string;
  };

  const b64 = data.glb_base64 || data.data_base64 || data.download_base64;
  if (b64) {
    return {
      glbBuffer: base64ToArrayBuffer(b64),
      glbUrl: data.glbUrl || data.url,
      latencyMs: Math.round(performance.now() - t0),
      source: data.source || 'rust-kernel3d',
    };
  }

  const url = data.glbUrl || data.url;
  if (url) {
    const binRes = await fetch(url);
    if (!binRes.ok) throw new Error(`No se pudo descargar el GLB generado (${binRes.status})`);
    const glbBuffer = await binRes.arrayBuffer();
    return {
      glbBuffer,
      glbUrl: url,
      latencyMs: Math.round(performance.now() - t0),
      source: data.source || 'rust-kernel3d',
    };
  }

  throw new Error('Respuesta de kernel3d sin GLB válido');
}

/**
 * Downloads a GLB buffer as a file in the browser.
 */
export function downloadGlb(buffer: ArrayBuffer, filename = 'modelo-lab.glb'): void {
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.glb') ? filename : `${filename}.glb`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Loads saved spec history (up to 10 most recent versions) from localStorage.
 */
export function loadModelHistory(): SavedModelVersion[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

/**
 * Saves a new version into localStorage keeping only the last 10 specs.
 */
export function saveModelVersion(name: string, parts: EditablePart[]): SavedModelVersion[] {
  const entry: SavedModelVersion = {
    id: `${Date.now()}`,
    name,
    timestamp: new Date().toISOString(),
    spec: partsToCompositeSpec(parts),
    parts,
  };
  const next = [entry, ...loadModelHistory()].slice(0, MAX_HISTORY);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

/**
 * Generates a procedural texture URL via BSRE Scenes or a local canvas fallback.
 */
export async function generateProceduralTexture(prompt: string): Promise<string> {
  try {
    const res = await fetch('/api/v1/media/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, size: '512x512', style: 'texture' }),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        image_base64?: string;
        image_url?: string;
        url?: string;
        imageUrl?: string;
        data_url?: string;
        image?: string;
      };
      const url =
        data.image_base64 ||
        data.image_url ||
        data.url ||
        data.imageUrl ||
        data.data_url ||
        data.image;
      if (url) return url;
    }
  } catch {
    // Fallback to deterministic local procedural canvas texture
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');

  let seed = 0;
  for (let i = 0; i < prompt.length; i += 1) {
    seed = (seed * 31 + prompt.charCodeAt(i)) >>> 0;
  }
  const hue = seed % 360;
  ctx.fillStyle = `hsl(${hue}, 35%, 24%)`;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const n = Math.sin((x + seed) * 0.09) * Math.cos((y + seed) * 0.09);
      const l = Math.round(30 + (n * 0.5 + 0.5) * 35);
      ctx.fillStyle = `hsl(${(hue + Math.round(n * 24)) % 360}, 40%, ${l}%)`;
      ctx.fillRect(x, y, 8, 8);
    }
  }

  return canvas.toDataURL('image/png');
}
