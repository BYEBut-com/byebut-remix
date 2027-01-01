import * as THREE from 'three';

export interface PlanetRegion {
  id: string;
  name: string;
  lat: number;
  lon: number;
  activeUsersPct: number;
  screenTimeMin: number;
  xpTotal: number;
  carbonSavedKg: number;
  healthScore: number; // 0 (bad/red) to 1 (good/green)
}

export interface PlanetMetricsSummary {
  screenTimeMin: number;
  xpTotal: number;
  carbonFootprintKg: number;
  activeUsers?: number;
  regions?: Partial<PlanetRegion>[];
  updatedAt?: string;
}

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
}

export const DEFAULT_CAMERA_STATE: CameraState = {
  position: [0, 0.4, 2.8],
  target: [0, 0, 0],
};

export const CAMERA_STORAGE_KEY = 'byebut_orbit3d_camera_v1';

export const PLANET_REGIONS: PlanetRegion[] = [
  {
    id: 'south-america',
    name: 'América del Sur',
    lat: -23.5,
    lon: -58.4,
    activeUsersPct: 45,
    screenTimeMin: 112,
    xpTotal: 14820,
    carbonSavedKg: 38.4,
    healthScore: 0.86,
  },
  {
    id: 'north-america',
    name: 'América del Norte',
    lat: 39.8,
    lon: -98.5,
    activeUsersPct: 24,
    screenTimeMin: 168,
    xpTotal: 9430,
    carbonSavedKg: 21.7,
    healthScore: 0.58,
  },
  {
    id: 'europe',
    name: 'Europa',
    lat: 50.1,
    lon: 10.4,
    activeUsersPct: 16,
    screenTimeMin: 124,
    xpTotal: 8120,
    carbonSavedKg: 29.1,
    healthScore: 0.78,
  },
  {
    id: 'africa',
    name: 'África',
    lat: 4.5,
    lon: 21.2,
    activeUsersPct: 6,
    screenTimeMin: 95,
    xpTotal: 3210,
    carbonSavedKg: 14.2,
    healthScore: 0.72,
  },
  {
    id: 'asia',
    name: 'Asia',
    lat: 34.0,
    lon: 100.6,
    activeUsersPct: 7,
    screenTimeMin: 192,
    xpTotal: 5400,
    carbonSavedKg: 16.5,
    healthScore: 0.36,
  },
  {
    id: 'oceania',
    name: 'Oceanía',
    lat: -25.2,
    lon: 133.7,
    activeUsersPct: 2,
    screenTimeMin: 130,
    xpTotal: 1980,
    carbonSavedKg: 9.8,
    healthScore: 0.81,
  },
];

/**
 * Converts geographic latitude/longitude (in degrees) to 3D Cartesian XYZ on a sphere.
 */
export function latLonToVector3(lat: number, lon: number, radius = 1): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);

  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/**
 * Converts a 3D point on a sphere back to latitude/longitude in degrees.
 */
export function vector3ToLatLon(point: THREE.Vector3): { lat: number; lon: number } {
  const n = point.clone().normalize();
  const lat = 90 - THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(n.y, -1, 1)));
  const theta = THREE.MathUtils.radToDeg(Math.atan2(n.z, -n.x));
  let lon = theta - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

/**
 * Heatmap color: 0 = red (bad), 0.5 = amber, 1 = green (good).
 */
export function scoreToHeatmapColor(score: number): string {
  const t = THREE.MathUtils.clamp(score, 0, 1);
  if (t < 0.5) {
    const k = t * 2;
    const r = 239;
    const g = Math.round(68 + (185 - 68) * k);
    const b = Math.round(68 + (24 - 68) * k);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const k = (t - 0.5) * 2;
  const r = Math.round(239 + (34 - 239) * k);
  const g = Math.round(185 + (197 - 185) * k);
  const b = Math.round(24 + (94 - 24) * k);
  return `rgb(${r}, ${g}, ${b})`;
}

// Deterministic pseudo-noise helper for procedural planet maps (no Math.random in textures)
function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 5): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise(x * frequency, y * frequency);
    frequency *= 2.02;
    amplitude *= 0.5;
  }
  return value;
}

export interface ProceduralPlanetMaps {
  diffuse: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  specular: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates procedural diffuse, normal, specular, and cloud CanvasTextures locally.
 * Oceans are shiny in the specular map; continents are matte with mountain relief in the normal map.
 */
export function createProceduralPlanetMaps(width = 1024, height = 512): ProceduralPlanetMaps {
  const diffuseCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const specularCanvas = document.createElement('canvas');
  const cloudsCanvas = document.createElement('canvas');

  for (const c of [diffuseCanvas, normalCanvas, specularCanvas, cloudsCanvas]) {
    c.width = width;
    c.height = height;
  }

  const dCtx = diffuseCanvas.getContext('2d')!;
  const nCtx = normalCanvas.getContext('2d')!;
  const sCtx = specularCanvas.getContext('2d')!;
  const cCtx = cloudsCanvas.getContext('2d')!;

  const dImg = dCtx.createImageData(width, height);
  const sImg = sCtx.createImageData(width, height);
  const cImg = cCtx.createImageData(width, height);
  const heightField = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const latFactor = Math.abs(v - 0.5) * 2; // 0 at equator, 1 at poles
    for (let x = 0; x < width; x++) {
      const u = x / width;
      // Seamless longitude mapping via cylindrical angle
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * 2.1 + 4.0;
      const nz = Math.sin(angle) * 2.1 + 4.0;
      const ny = v * 4.2;

      const elevation = fbm(nx + ny * 0.35, nz - ny * 0.25, 5);
      const ridge = fbm(nx * 2.3, nz * 2.3 + ny * 1.1, 3);
      const h = elevation * 0.8 + ridge * 0.2;
      heightField[y * width + x] = h;

      const idx = (y * width + x) * 4;
      const seaLevel = 0.51;

      if (latFactor > 0.86 + (h - 0.5) * 0.14) {
        // Polar ice cap
        dImg.data[idx] = 226;
        dImg.data[idx + 1] = 236;
        dImg.data[idx + 2] = 245;
        dImg.data[idx + 3] = 255;

        sImg.data[idx] = sImg.data[idx + 1] = sImg.data[idx + 2] = 90;
        sImg.data[idx + 3] = 255;
      } else if (h < seaLevel) {
        // Ocean (deep to coastal turquoise)
        const depth = THREE.MathUtils.clamp((seaLevel - h) / seaLevel, 0, 1);
        dImg.data[idx] = Math.round(12 + (1 - depth) * 24);
        dImg.data[idx + 1] = Math.round(48 + (1 - depth) * 78);
        dImg.data[idx + 2] = Math.round(98 + (1 - depth) * 92);
        dImg.data[idx + 3] = 255;

        // High specular for ocean shimmer
        const spec = Math.round(190 + (1 - depth) * 40);
        sImg.data[idx] = sImg.data[idx + 1] = sImg.data[idx + 2] = spec;
        sImg.data[idx + 3] = 255;
      } else {
        // Land biomes
        const landAlt = THREE.MathUtils.clamp((h - seaLevel) / (1 - seaLevel), 0, 1);
        if (landAlt > 0.52) {
          // Mountains / rock
          const rock = Math.round(115 + landAlt * 90);
          dImg.data[idx] = rock;
          dImg.data[idx + 1] = rock - 6;
          dImg.data[idx + 2] = rock - 14;
        } else if (latFactor < 0.28 && h < 0.62) {
          // Tropical / temperate green
          dImg.data[idx] = Math.round(34 + landAlt * 36);
          dImg.data[idx + 1] = Math.round(112 + landAlt * 44);
          dImg.data[idx + 2] = Math.round(52 + landAlt * 28);
        } else if (latFactor < 0.55) {
          // Dry / savanna / forest mix
          dImg.data[idx] = Math.round(96 + landAlt * 48);
          dImg.data[idx + 1] = Math.round(118 + landAlt * 26);
          dImg.data[idx + 2] = Math.round(62 + landAlt * 22);
        } else {
          // Boreal / tundra
          dImg.data[idx] = Math.round(66 + landAlt * 36);
          dImg.data[idx + 1] = Math.round(96 + landAlt * 30);
          dImg.data[idx + 2] = Math.round(74 + landAlt * 24);
        }
        dImg.data[idx + 3] = 255;

        // Matte land in specular map
        sImg.data[idx] = sImg.data[idx + 1] = sImg.data[idx + 2] = 18;
        sImg.data[idx + 3] = 255;
      }

      // Procedural clouds
      const cloudNoise = fbm(nx * 1.9 + 9.1, nz * 1.9 + ny * 0.8 + 2.7, 4);
      const cloudAlpha = THREE.MathUtils.clamp((cloudNoise - 0.52) * 3.1, 0, 1);
      cImg.data[idx] = 240;
      cImg.data[idx + 1] = 246;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = Math.round(cloudAlpha * 165);
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  // Derive normal map from heightField using Sobel-like gradient
  const nImg = nCtx.createImageData(width, height);
  const strength = 3.2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const xm = (x - 1 + width) % width;
      const xp = (x + 1) % width;
      const ym = Math.max(0, y - 1);
      const yp = Math.min(height - 1, y + 1);
      const dx = (heightField[y * width + xp] - heightField[y * width + xm]) * strength;
      const dy = (heightField[yp * width + x] - heightField[ym * width + x]) * strength;
      const dz = 1.0;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const idx = (y * width + x) * 4;
      nImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const diffuse = new THREE.CanvasTexture(diffuseCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.anisotropy = 4;

  const normal = new THREE.CanvasTexture(normalCanvas);
  normal.anisotropy = 4;

  const specular = new THREE.CanvasTexture(specularCanvas);
  const clouds = new THREE.CanvasTexture(cloudsCanvas);
  clouds.colorSpace = THREE.SRGBColorSpace;

  return {
    diffuse,
    normal,
    specular,
    clouds,
    dispose: () => {
      diffuse.dispose();
      normal.dispose();
      specular.dispose();
      clouds.dispose();
    },
  };
}

/**
 * Attempts to fetch a BSRE Scenes planetary diffuse texture from rust-media-sidecar.
 * Returns null if the endpoint is unavailable so callers can stay on procedural textures.
 */
export async function fetchBsrePlanetTexture(
  prompt = 'planet texture detailed',
  signal?: AbortSignal
): Promise<THREE.Texture | null> {
  try {
    const res = await fetch('/api/v1/media/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, archetype: 'space', width: 1024, height: 512 }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string; image?: string; data_url?: string };
    const src = data.data_url ?? data.image ?? data.url;
    if (!src) return null;
    const loader = new THREE.TextureLoader();
    return await new Promise<THREE.Texture | null>((resolve) => {
      loader.load(
        src,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
  } catch {
    return null;
  }
}

export function saveCameraState(state: CameraState): void {
  try {
    window.localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in private/restricted browsers.
  }
}

export function loadCameraState(): CameraState {
  try {
    const raw = window.localStorage.getItem(CAMERA_STORAGE_KEY);
    if (!raw) return DEFAULT_CAMERA_STATE;
    const parsed = JSON.parse(raw) as Partial<CameraState>;
    if (
      Array.isArray(parsed.position) &&
      parsed.position.length === 3 &&
      parsed.position.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      Array.isArray(parsed.target) &&
      parsed.target.length === 3 &&
      parsed.target.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      return {
        position: parsed.position as [number, number, number],
        target: parsed.target as [number, number, number],
      };
    }
  } catch {
    // Fallback to default camera state.
  }
  return DEFAULT_CAMERA_STATE;
}

export function clearCameraState(): void {
  try {
    window.localStorage.removeItem(CAMERA_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
