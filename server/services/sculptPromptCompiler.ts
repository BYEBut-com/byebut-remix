/**
 * sculptPromptCompiler — NL (es/ing) → byebut-sculpt-Pipe spec.
 *
 * Capa determinista "que funciona como LLM" para /studio/3d: parsea el
 * prompt del usuario y emite un script .vzs válido para el binario
 * byebut-sculpt (ops verificadas contra `byebut-sculpt eval --strict`).
 *
 * Sintaxis verificada del dialecto Pipe:
 *   - transforms:  expr | move(x,y,z) | rot(rx,ry,rz) | scale(sx,sy,sz)
 *   - unión:       expr | add(parte, at=(x,y,z))   (parte puede tener pipes)
 *   - multi-parte: union([expr | move(...), expr2, ...])
 *   - material:    expr | mat("nombre", color=(r,g,b), metallic=m, roughness=r[, transmission=, emissive=])
 *
 * Devuelve null cuando no reconoce la forma → la route responde 422
 * honesto en vez de generar un fallback arbitrario.
 */

export interface CompiledSculptSpec {
  spec: string;
  shape: string;
  sizeMm: number | null;
}

// ---------- utilidades ----------

function stripAccents(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const n = (v: number) => Math.round(v * 100) / 100;
const V3 = (x: number, y: number, z: number) => `(${n(x)},${n(y)},${n(z)})`;

/** Primer número + unidad del prompt, convertido a mm. */
function extractSizeMm(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm|mts?|metros?|m|in|pulgadas?)\b/);
  if (!m || !m[1] || !m[2]) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  const u = m[2];
  if (u.startsWith('mm')) return v;
  if (u.startsWith('cm')) return v * 10;
  if (u === 'm' || u.startsWith('mt') || u.startsWith('metro')) return v * 1000;
  if (u === 'in' || u.startsWith('pulg')) return v * 25.4;
  return null;
}

/** Texto a grabar: entre comillas, o tras "que diga/diga/escribi/texto". */
function extractText(text: string): string | null {
  const quoted = text.match(/["“]([^"”]{1,24})["”]/);
  if (quoted && quoted[1]) return quoted[1].toUpperCase().replace(/["'\\]/g, '');
  const STOP = new Set([
    'de',
    'del',
    'en',
    'con',
    'que',
    'un',
    'una',
    'el',
    'la',
    'los',
    'las',
    'color',
    'para',
    'tamano',
    'medida',
    'forma',
    'tipo',
    'material',
    'metal',
    'madera',
    'oro',
    'plata',
    'cm',
    'mm',
    'metros',
  ]);
  const pats = [
    /que\s+diga\s+([a-z0-9 ]{1,30})/i,
    /\bdiga\s+([a-z0-9 ]{1,30})/i,
    /\b(?:decir|escribi|escribir|inscripcion|grabado|leyenda)\D{0,10}([a-z0-9 ]{1,30})/i,
  ];
  for (const re of pats) {
    const m = text.match(re);
    if (!m || !m[1]) continue;
    const kept: string[] = [];
    for (const w of m[1].trim().split(/\s+/)) {
      if (STOP.has(w) || /^\d/.test(w)) break;
      kept.push(w);
      if (kept.length >= 3) break;
    }
    if (kept.length)
      return kept
        .join(' ')
        .toUpperCase()
        .replace(/["'\\]/g, '');
  }
  return null;
}

// ---------- materiales y colores ----------

interface Finish {
  color: [number, number, number];
  metallic: number;
  roughness: number;
  extra?: string;
}

const COLORS: Record<string, [number, number, number]> = {
  rojo: [0.75, 0.12, 0.12],
  azul: [0.15, 0.35, 0.8],
  celeste: [0.45, 0.7, 0.95],
  verde: [0.15, 0.55, 0.25],
  amarillo: [0.9, 0.75, 0.15],
  naranja: [0.9, 0.45, 0.1],
  violeta: [0.5, 0.2, 0.7],
  purpura: [0.5, 0.2, 0.7],
  rosa: [0.9, 0.55, 0.65],
  fucsia: [0.9, 0.2, 0.6],
  negro: [0.08, 0.08, 0.09],
  blanco: [0.92, 0.92, 0.94],
  gris: [0.5, 0.52, 0.55],
  marron: [0.4, 0.25, 0.14],
  dorado: [0.85, 0.68, 0.3],
  plateado: [0.75, 0.78, 0.82],
  cafe: [0.35, 0.22, 0.13],
  beige: [0.8, 0.75, 0.65],
  turquesa: [0.2, 0.75, 0.7],
  mostaza: [0.8, 0.6, 0.1],
};

const FINISHES: Array<{ keys: string[]; f: Finish }> = [
  {
    keys: ['madera', 'wood', 'roble', 'pino', 'maderoso'],
    f: { color: [0.5, 0.32, 0.16], metallic: 0, roughness: 0.85 },
  },
  {
    keys: ['acero', 'hierro', 'metalico', 'metallica', 'inox', 'acero inoxidable'],
    f: { color: [0.55, 0.58, 0.62], metallic: 0.9, roughness: 0.35 },
  },
  { keys: ['metal'], f: { color: [0.55, 0.58, 0.62], metallic: 0.9, roughness: 0.35 } },
  { keys: ['oro', 'gold'], f: { color: [0.85, 0.68, 0.3], metallic: 0.95, roughness: 0.25 } },
  { keys: ['plata', 'silver'], f: { color: [0.75, 0.78, 0.82], metallic: 0.9, roughness: 0.3 } },
  {
    keys: ['cobre', 'bronce', 'bronze'],
    f: { color: [0.65, 0.35, 0.22], metallic: 0.85, roughness: 0.4 },
  },
  {
    keys: ['vidrio', 'glass', 'cristal', 'transparent'],
    f: { color: [0.7, 0.85, 0.95], metallic: 0, roughness: 0.1, extra: ', transmission=0.9' },
  },
  {
    keys: ['plastico', 'plastic', 'acrilico'],
    f: { color: [0.85, 0.85, 0.88], metallic: 0.1, roughness: 0.5 },
  },
  {
    keys: ['ceramica', 'porcelana', 'ceramic'],
    f: { color: [0.92, 0.92, 0.95], metallic: 0, roughness: 0.25 },
  },
  {
    keys: ['tela', 'fabric', 'tshirt', 'algodon'],
    f: { color: [0.6, 0.6, 0.65], metallic: 0, roughness: 0.95 },
  },
  {
    keys: ['cuero', 'leather', 'gamuza'],
    f: { color: [0.35, 0.22, 0.14], metallic: 0, roughness: 0.8 },
  },
  {
    keys: ['piedra', 'stone', 'hormigon', 'concreto', 'ladrillo'],
    f: { color: [0.5, 0.5, 0.52], metallic: 0, roughness: 0.95 },
  },
  {
    keys: ['hule', 'goma', 'rubber'],
    f: { color: [0.15, 0.15, 0.16], metallic: 0, roughness: 0.95 },
  },
  { keys: ['papel', 'carton'], f: { color: [0.9, 0.88, 0.82], metallic: 0, roughness: 0.9 } },
  {
    keys: ['neon', 'fluorescente', 'fluorescent', 'led'],
    f: { color: [0.2, 0.9, 1], metallic: 0, roughness: 0.4, extra: ', emissive=(0.2,0.9,1)' },
  },
];

const GENERIC: Finish = { color: [0.6, 0.62, 0.66], metallic: 0.2, roughness: 0.55 };

/** Colores por defecto para comidas/frutas cuando no hay color/material explícito. */
const FOOD_COLORS: Record<string, [number, number, number]> = {
  manzana: [0.75, 0.12, 0.12],
  naranja: [0.9, 0.45, 0.1],
  pera: [0.75, 0.85, 0.3],
  uva: [0.45, 0.2, 0.6],
  platano: [0.9, 0.8, 0.3],
  huevo: [0.95, 0.93, 0.88],
};

function matExpr(f: Finish): string {
  const [r, g, b] = f.color;
  return `mat("custom", color=(${r},${g},${b}), metallic=${f.metallic}, roughness=${f.roughness}${f.extra ?? ''})`;
}

function parseFinish(text: string, shapeWord: string | null, shape: string): Finish {
  let color: [number, number, number] | null = null;
  for (const [word, rgb] of Object.entries(COLORS)) {
    if (word !== shapeWord && new RegExp(`\\b${word}\\b`).test(text)) {
      color = rgb;
      break;
    }
  }
  const finish = FINISHES.find((f) => f.keys.some((k) => text.includes(k)));
  const isGeneric = !finish && !color;
  const base: Finish = finish?.f ?? GENERIC;
  let out: Finish = { ...base, color: color ?? base.color };
  if (isGeneric && FOOD_COLORS[shape]) {
    out = { ...out, color: FOOD_COLORS[shape], metallic: 0, roughness: 0.5 };
  }
  return out;
}

// ---------- helpers de geometría ----------

interface Part {
  geo: string;
  at?: [number, number, number];
}

/** Une partes con add(parte, at=(x,y,z)). geo puede tener pipes propios. */
function unionParts(base: string, parts: Part[]): string {
  let out = base;
  for (const p of parts) {
    out += p.at ? ` | add(${p.geo}, at=${V3(...p.at)})` : ` | add(${p.geo})`;
  }
  return out;
}

/** Multi-parte posicionado: union([expr | move(...), ...]) */
function unionList(items: string[]): string {
  return `union([${items.join(', ')}])`;
}

const move = (x: number, y: number, z: number) => ` | move(${n(x)},${n(y)},${n(z)})`;

// ---------- builders ----------

type Builder = (size: number | null, text: string | null) => string;

const BUILDERS: Record<string, Builder> = {
  // --- formas básicas ---
  esfera: (s) => `sphere(${(s ?? 60) / 2}, segs=48)`,
  caja: (s) => {
    const k = s ? s / 60 : 1;
    return `box(${n(60 * k)},${n(40 * k)},${n(25 * k)})`;
  },
  cilindro: (s) => `cylinder(${n((s ?? 80) / 4)}, ${s ?? 80}, segs=48)`,
  cono: (s) => `cone(${n((s ?? 50) / 2)}, 4, ${s ?? 50}, segs=32)`,
  toro: (s) => `torus(major=${s ?? 40}, minor=${n((s ?? 40) / 5)}, segs=64)`,
  piramide: (s) => `cone(${n((s ?? 50) / 2)}, 1, ${s ?? 60}, segs=4)`,
  tubo: (s) => `pipe(${n((s ?? 40) / 2)}, ${n((s ?? 40) / 2 - 4)}, ${s ?? 80})`,
  columna: (s) => `column(${n((s ?? 60) / 2)}, ${s ?? 300})`,
  arco: (s) => `arch(${s ?? 120}, ${n((s ?? 120) * 1.2)}, 30, 15)`,
  muro: (s) => `wall(${s ?? 200}, ${n((s ?? 200) * 0.75)}, 15)`,
  huevo: (s) => `sphere(${n((s ?? 50) / 2)}, segs=40) | scale(1,1,1.3)`,

  // --- joyas ---
  anillo: () => `torus(major=20, minor=4, segs=64)`,
  collar: () => `torus(major=32, minor=4, segs=64)`,
  pulsera: () => `torus(major=24, minor=3, segs=64)`,
  aro: () => `torus(major=22, minor=4, segs=64)`,
  diadema: () => `torus(major=28, minor=3, segs=64)`,
  corona: () =>
    unionParts(
      `cylinder(24,14, segs=32)`,
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return {
          geo: `cone(5,0.5,16, segs=4)`,
          at: [Math.cos(a) * 22, Math.sin(a) * 22, 12] as [number, number, number],
        };
      })
    ),
  medalla: (s) => {
    const d = s ?? 60;
    return unionParts(`cylinder(${n(d / 2)},5, segs=48) | rot(1.5708,0,0)`, [
      { geo: `torus(major=${n(d * 0.28)}, minor=3, segs=24)`, at: [0, 0, n(d * 0.1)] },
    ]);
  },
  trofeo: (s) => {
    const h = s ?? 120;
    return unionParts(`cylinder(${n(h * 0.14)},${n(h * 0.14)}, segs=24)${move(0, 0, -h * 0.4)}`, [
      { geo: `sphere(${n(h * 0.16)}, segs=32) | scale(1,1,0.75)`, at: [0, 0, n(h * 0.05)] },
    ]);
  },
  moneda: (s) => `cylinder(${n((s ?? 50) / 2)}, 4, segs=48)`,
  reloj: (s) => {
    const d = s ?? 80;
    return unionParts(`cylinder(${n(d / 2)},8, segs=48) | rot(1.5708,0,0)`, [
      { geo: `box(${n(d * 0.5)},${n(d * 0.18)},${n(d * 0.9)})`, at: [0, 0, -n(d * 0.7)] },
      { geo: `box(${n(d * 0.5)},${n(d * 0.18)},${n(d * 0.9)})`, at: [0, 0, n(d * 0.7)] },
    ]);
  },
  anteojos: () =>
    unionList([
      `torus(major=12, minor=2, segs=24)${move(-16, 0, 0)}`,
      `torus(major=12, minor=2, segs=24)${move(16, 0, 0)}`,
      `box(8,3,2)${move(0, 0, 2)}`,
    ]),
  sombrero: (s) => {
    const d = s ?? 100;
    return unionParts(`cylinder(${n(d / 2)},${n(d * 0.08)}, segs=32)${move(0, 0, -d * 0.12)}`, [
      {
        geo: `cone(${n(d * 0.22)},${n(d * 0.18)},${n(d * 0.3)}, segs=24)`,
        at: [0, 0, n(d * 0.08)],
      },
    ]);
  },
  casco: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d / 2)}, segs=32) | scale(1,1,0.75)`, [
      { geo: `cylinder(${n(d * 0.55)},${n(d * 0.1)}, segs=32)`, at: [0, 0, -n(d * 0.28)] },
    ]);
  },
  llave: () =>
    unionList([
      `torus(major=12, minor=4, segs=24)`,
      `box(40,5,5)${move(26, 0, 0)}`,
      `box(8,8,5)${move(42, 0, 0)}`,
    ]),
  candado: (s) => {
    const w = s ?? 60;
    return unionParts(`box(${w},${n(w * 0.6)},${n(w * 0.8)})${move(0, 0, -w * 0.3)}`, [
      {
        geo: `torus(major=${n(w * 0.22)}, minor=${n(w * 0.06)}, segs=24) | rot(1.5708,0,0)`,
        at: [0, 0, n(w * 0.35)],
      },
    ]);
  },

  // --- vajilla / cocina ---
  plato: (s) => `cylinder(${n((s ?? 80) / 2)}, 3, segs=48)`,
  vaso: (s) => {
    const d = s ?? 50;
    return unionParts(`cylinder(${n(d / 2)}, ${n(d / 5)}, segs=32)`, [
      {
        geo: `torus(major=${n(d / 2 + 8)}, minor=3, segs=32) | rot(0,1.5708,0)`,
        at: [n(d / 2 + 6), 0, 0],
      },
    ]);
  },
  taza: (s) => {
    const d = s ?? 40;
    return unionParts(`cylinder(${n(d / 2)}, ${n(d / 4)}, segs=32)`, [
      {
        geo: `torus(major=${n(d / 2 + 8)}, minor=3, segs=32) | rot(0,1.5708,0)`,
        at: [n(d / 2 + 6), 0, 0],
      },
    ]);
  },
  botella: (s) => {
    const h = s ?? 200;
    return unionParts(`cylinder(${n(h / 10)}, ${n(h * 0.75)}, segs=32)${move(0, 0, -h * 0.1)}`, [
      { geo: `cylinder(${n(h / 25)}, ${n(h * 0.25)}, segs=24)`, at: [0, 0, n(h * 0.32)] },
    ]);
  },
  refrigerador: (s) => {
    const h = s ?? 160;
    return unionParts(`box(60,${n(h * 0.7)},${h})`, [{ geo: `box(4,30,8)`, at: [31, 0, 10] }]);
  },
  microondas: (s) => {
    const w = s ?? 50;
    return unionParts(`box(${w},${n(w * 0.7)},${n(w * 0.45)})`, [
      { geo: `box(${n(w * 0.8)},2,${n(w * 0.3)})`, at: [0, n(w * 0.36), 0] },
    ]);
  },
  lavarropas: (s) => {
    const w = s ?? 60;
    return unionParts(`box(${w},${n(w * 0.65)},${n(w * 1.1)})`, [
      {
        geo: `cylinder(${n(w * 0.22)},4, segs=32) | rot(1.5708,0,0)`,
        at: [0, n(w * 0.34), n(w * 0.1)],
      },
    ]);
  },
  caja_fuerte: (s) => `box(${s ?? 80},${n((s ?? 80) * 0.7)},${n((s ?? 80) * 1.2)})`,

  // --- muebles / hogar ---
  cama: (s) => {
    const w = s ?? 200;
    const legs: Part[] = (
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as [number, number][]
    ).map(([sx, sy]) => ({
      geo: `box(${n(w * 0.08)},${n(w * 0.08)},${n(w * 0.3)})`,
      at: [n(sx * w * 0.45), n(sy * w * 0.22), -n(w * 0.25)] as [number, number, number],
    }));
    return unionParts(`box(${w},${n(w * 0.55)},${n(w * 0.18)})${move(0, 0, -w * 0.12)}`, [
      { geo: `box(${n(w * 1.05)},${n(w * 0.6)},${n(w * 0.05)})`, at: [0, 0, n(w * 0.02)] },
      {
        geo: `box(${n(w * 0.25)},${n(w * 0.35)},${n(w * 0.1)})`,
        at: [n(-w * 0.32), 0, n(w * 0.14)],
      },
      ...legs,
    ]);
  },
  sofa: (s) => {
    const w = s ?? 180;
    return unionParts(`box(${w},${n(w * 0.45)},${n(w * 0.2)})${move(0, 0, -w * 0.15)}`, [
      { geo: `box(${w},${n(w * 0.12)},${n(w * 0.33)})`, at: [0, n(-w * 0.18), n(w * 0.08)] },
      { geo: `box(${n(w * 0.12)},${n(w * 0.45)},${n(w * 0.28)})`, at: [n(-w * 0.42), 0, 0] },
      { geo: `box(${n(w * 0.12)},${n(w * 0.45)},${n(w * 0.28)})`, at: [n(w * 0.42), 0, 0] },
    ]);
  },
  mesa: (s) => {
    const w = s ?? 120;
    const top = 8;
    const legH = w * 0.55;
    const legs: Part[] = (
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as [number, number][]
    ).map(([sx, sy]) => ({
      geo: `box(${n(w * 0.06)},${n(w * 0.06)},${n(legH)})`,
      at: [n(sx * w * 0.4), n(sy * w * 0.22), n(legH / 2)] as [number, number, number],
    }));
    return unionParts(`box(${w},${n(w * 0.6)},${top})${move(0, 0, legH + top / 2)}`, legs);
  },
  silla: (s) => {
    const w = s ?? 50;
    const seat = 6;
    const legH = w * 1.4;
    const backH = w * 0.9;
    const legs: Part[] = (
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as [number, number][]
    ).map(([sx, sy]) => ({
      geo: `box(${n(w * 0.07)},${n(w * 0.07)},${n(legH)})`,
      at: [n(sx * w * 0.42), n(sy * w * 0.38), n(legH / 2)] as [number, number, number],
    }));
    return unionParts(`box(${w},${n(w * 0.9)},${seat})${move(0, 0, legH + seat / 2)}`, [
      ...legs,
      {
        geo: `box(${w},${n(w * 0.08)},${n(backH)})`,
        at: [0, n(-w * 0.41), n(legH + seat + backH / 2)],
      },
    ]);
  },
  lampara: (s) => {
    const h = s ?? 150;
    return unionParts(`cylinder(${n(h * 0.03)}, ${n(h * 0.85)}, segs=16)`, [
      { geo: `cylinder(${n(h * 0.1)}, ${n(h * 0.06)}, segs=24)`, at: [0, 0, -n(h * 0.42)] },
      {
        geo: `cone(${n(h * 0.2)}, ${n(h * 0.07)}, ${n(h * 0.18)}, segs=32)`,
        at: [0, 0, n(h * 0.4)],
      },
    ]);
  },
  velador: (s) => BUILDERS.lampara!(s, null),
  estante: (s) => {
    const w = s ?? 120;
    const h = s ?? 150;
    const boards = 5;
    const step = h / (boards + 1);
    const items: Part[] = Array.from({ length: boards }, (_, i) => ({
      geo: `box(${w},${n(w * 0.3)},${n(Math.max(3, h * 0.03))})`,
      at: [0, 0, n(-h / 2 + step * (i + 1))] as [number, number, number],
    }));
    return unionParts(`box(${n(w * 0.05)},${n(w * 0.3)},${h})`, [
      ...items,
      { geo: `box(${n(w * 0.05)},${n(w * 0.3)},${h})`, at: [n(w * 0.48), 0, 0] },
    ]);
  },
  escalera: (s) => {
    const w = s ?? 100;
    const steps = 6;
    const stepD = w * 0.28;
    const stepH = w * 0.16;
    const z0 = -((steps - 1) * stepH) / 2;
    const items: Part[] = Array.from({ length: steps }, (_, i) => ({
      geo: `box(${w},${n(stepD)},${n(stepH)})`,
      at: [0, n(i * stepD), n(z0 + i * stepH)] as [number, number, number],
    }));
    // el primero va de base para que add encadene
    return unionParts(`box(${w},${n(stepD)},${n(stepH)})${move(0, 0, z0)}`, items.slice(1));
  },
  puerta: (s) => `box(${s ?? 90},5,${n((s ?? 90) * 2.2)})`,
  ventana: (s) => `box(${s ?? 80},5,${n((s ?? 80) * 0.9)})`,
  puente: (s) => {
    const w = s ?? 200;
    return unionParts(`box(${w},${n(w * 0.12)},${n(w * 0.05)})${move(0, 0, w * 0.16)}`, [
      {
        geo: `box(${n(w * 0.07)},${n(w * 0.12)},${n(w * 0.16)})`,
        at: [n(-w * 0.4), 0, n(w * 0.08)],
      },
      {
        geo: `box(${n(w * 0.07)},${n(w * 0.12)},${n(w * 0.16)})`,
        at: [n(w * 0.4), 0, n(w * 0.08)],
      },
    ]);
  },
  barco: (s) => {
    const w = s ?? 140;
    return unionParts(`box(${w},${n(w * 0.22)},${n(w * 0.18)})${move(0, 0, -w * 0.05)}`, [
      {
        geo: `box(${n(w * 0.18)},${n(w * 0.16)},${n(w * 0.14)})`,
        at: [n(-w * 0.25), 0, n(w * 0.12)],
      },
    ]);
  },
  avion: (s) => {
    const w = s ?? 140;
    return unionParts(`box(${w},${n(w * 0.08)},${n(w * 0.09)})`, [
      { geo: `box(${n(w * 0.45)},${n(w * 0.65)},${n(w * 0.035)})`, at: [0, 0, n(w * 0.06)] },
      {
        geo: `box(${n(w * 0.16)},${n(w * 0.5)},${n(w * 0.04)})`,
        at: [n(-w * 0.52), 0, n(w * 0.1)],
      },
    ]);
  },
  cohete: (s) => {
    const h = s ?? 120;
    return unionParts(`cylinder(${n(h * 0.09)}, ${n(h * 0.6)}, segs=24)${move(0, 0, -h * 0.1)}`, [
      { geo: `cone(${n(h * 0.09)}, 1, ${n(h * 0.25)}, segs=24)`, at: [0, 0, n(h * 0.32)] },
      { geo: `box(${n(h * 0.16)},2,${n(h * 0.14)})`, at: [n(h * 0.1), 0, -n(h * 0.18)] },
      { geo: `box(2,${n(h * 0.16)},${n(h * 0.14)})`, at: [0, n(h * 0.1), -n(h * 0.18)] },
    ]);
  },

  // --- construcciones / naturaleza ---
  casa: (s) => {
    const w = s ?? 80;
    return unionParts(`box(${w},${n(w * 0.7)},${n(w * 0.45)})${move(0, 0, -w * 0.05)}`, [
      { geo: `roof(${w},${n(w * 0.75)},${n(w * 0.35)}, style="gable")`, at: [0, 0, n(w * 0.175)] },
      { geo: `box(${n(w * 0.18)},4,${n(w * 0.28)})`, at: [0, n(w * 0.36), -n(w * 0.05)] },
    ]);
  },
  cabaña: (s) => BUILDERS.casa!(s, null),
  castillo: (s) => {
    const w = s ?? 120;
    return unionParts(`box(${w},${n(w * 0.6)},${n(w * 0.5)})`, [
      { geo: `box(${n(w * 0.2)},${n(w * 0.6)},${n(w * 0.7)})`, at: [n(-w * 0.4), 0, n(w * 0.1)] },
      { geo: `box(${n(w * 0.2)},${n(w * 0.6)},${n(w * 0.7)})`, at: [n(w * 0.4), 0, n(w * 0.1)] },
      { geo: `cone(${n(w * 0.14)},1,${n(w * 0.15)}, segs=4)`, at: [n(-w * 0.4), 0, n(w * 0.48)] },
      { geo: `cone(${n(w * 0.14)},1,${n(w * 0.15)}, segs=4)`, at: [n(w * 0.4), 0, n(w * 0.48)] },
    ]);
  },
  arbol: (s) => {
    const h = s ?? 150;
    return unionParts(`cylinder(${n(h * 0.05)}, ${n(h * 0.6)}, segs=12)${move(0, 0, -h * 0.15)}`, [
      { geo: `sphere(${n(h * 0.28)}, segs=32)`, at: [0, 0, n(h * 0.32)] },
    ]);
  },
  pino: (s) => {
    const h = s ?? 150;
    return unionParts(
      `cone(${n(h * 0.22)}, ${n(h * 0.04)}, ${n(h * 0.8)}, segs=12)${move(0, 0, h * 0.1)}`,
      [{ geo: `cylinder(${n(h * 0.04)}, ${n(h * 0.3)}, segs=12)`, at: [0, 0, -n(h * 0.35)] }]
    );
  },
  arbusto: (s) => `sphere(${n((s ?? 50) / 2)}, segs=32) | scale(1,1,0.8)`,
  flor: () =>
    unionList([
      `sphere(8, segs=24)`,
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return `sphere(6, segs=16)${move(Math.cos(a) * 11, Math.sin(a) * 11, 0)}`;
      }),
      `cylinder(2,30, segs=8)${move(0, 0, -20)}`,
    ]),
  cactus: (s) => {
    const h = s ?? 80;
    return unionParts(`cylinder(${n(h * 0.12)}, ${h}, segs=16)`, [
      {
        geo: `cylinder(${n(h * 0.07)}, ${n(h * 0.5)}, segs=12) | rot(0,0,1.5708)`,
        at: [n(h * 0.15), 0, n(h * 0.15)],
      },
    ]);
  },
  sol: (s) => `sphere(${n((s ?? 60) / 2)}, segs=48)`,
  luna: (s) => `sphere(${n((s ?? 60) / 2)}, segs=48)`,
  estrella: (s) => {
    const R = (s ?? 80) / 2;
    const r = R * 0.45;
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? R : r;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      pts.push(`(${n(Math.cos(a) * rad)},${n(Math.sin(a) * rad)})`);
    }
    return `extrude2d([${pts.join(',')}], -4, 4)`;
  },
  corazon: () =>
    unionList([
      `sphere(14, segs=24)${move(-9, 0, 7)}`,
      `sphere(14, segs=24)${move(9, 0, 7)}`,
      `cone(16,1,26, segs=24) | rot(3.14159,0,0)${move(0, 0, -8)}`,
    ]),
  flecha: (s) => {
    const h = s ?? 120;
    return unionParts(`box(8,8,${n(h * 0.6)})${move(0, 0, -h * 0.15)}`, [
      { geo: `cone(10,1,${n(h * 0.25)}, segs=16)`, at: [0, 0, n(h * 0.32)] },
    ]);
  },
  cruz: (s) => {
    const h = s ?? 100;
    return unionList([
      `box(${n(h * 0.16)},${n(h * 0.16)},${h})`,
      `box(${n(h * 0.6)},${n(h * 0.16)},${n(h * 0.18)})${move(0, 0, h * 0.25)}`,
    ]);
  },
  nube: (s) => {
    const d = s ?? 80;
    return unionList([
      `sphere(${n(d * 0.3)}, segs=24)`,
      `sphere(${n(d * 0.38)}, segs=24)${move(d * 0.35, 0, d * 0.05)}`,
      `sphere(${n(d * 0.32)}, segs=24)${move(d * 0.7, 0, -d * 0.05)}`,
      `sphere(${n(d * 0.28)}, segs=24)${move(d * 0.3, 0, -d * 0.15)}`,
    ]);
  },
  montana: (s) => `cone(${n((s ?? 120) / 2)}, 5, ${s ?? 120}, segs=7)`,
  volcan: (s) => `cone(${n((s ?? 120) / 2)}, ${n((s ?? 120) / 4)}, ${s ?? 120}, segs=9)`,
  isla: (s) => {
    const w = s ?? 100;
    return unionParts(
      `cone(${n(w / 2)}, ${n(w / 3)}, ${n(w * 0.5)}, segs=10)${move(0, 0, -w * 0.2)}`,
      [{ geo: `cylinder(3,${n(w * 0.6)}, segs=8)`, at: [0, 0, n(w * 0.1)] }]
    );
  },

  // --- frutas ---
  manzana: (s) => {
    const d = s ?? 60;
    return unionParts(`sphere(${n(d / 2)}, segs=40) | scale(1,1,0.9)`, [
      { geo: `cylinder(2,${n(d * 0.2)}, segs=6)`, at: [0, 0, n(d * 0.45)] },
    ]);
  },
  naranja: (s) => `sphere(${n((s ?? 60) / 2)}, segs=40)`,
  pera: (s) => `sphere(${n((s ?? 60) / 2)}, segs=40) | scale(0.9,0.9,1.2)`,
  uva: (s) => {
    const d = s ?? 50;
    const items: string[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const ring = i < 4 ? 0 : 1;
      items.push(
        `sphere(${n(d / 5)}, segs=16)${move(Math.cos(a) * d * 0.18 * ring, Math.sin(a) * d * 0.18 * ring, i * d * 0.16 - d * 0.3)}`
      );
    }
    return unionList(items);
  },
  platano: (s) => {
    const d = s ?? 80;
    return `limb([(${n(-d / 2)},0,0,${n(d * 0.03)}),(${n(d / 4)},0,${n(d * 0.06)},${n(d * 0.035)}),(${n(d / 2)},0,0,${n(d * 0.02)})], k=0.1)`;
  },

  // --- animales / fantasía ---
  pez: (s) => {
    const d = s ?? 60;
    return unionParts(`sphere(${n(d / 2)}, segs=32) | scale(1.4,0.7,0.5)`, [
      {
        geo: `cone(${n(d * 0.22)},1,${n(d * 0.35)}, segs=12) | rot(0,1.5708,0)`,
        at: [n(-d * 0.75), 0, 0],
      },
    ]);
  },
  mariposa: (s) => {
    const d = s ?? 60;
    return unionParts(`cylinder(3,${n(d * 0.9)}, segs=8)`, [
      { geo: `box(${n(d * 0.5)},${n(d * 0.1)},2) | rot(0,0,0.3)`, at: [n(d * 0.3), 0, n(d * 0.1)] },
      {
        geo: `box(${n(d * 0.5)},${n(d * 0.1)},2) | rot(0,0,-0.3)`,
        at: [n(-d * 0.3), 0, n(d * 0.1)],
      },
      { geo: `box(${n(d * 0.35)},${n(d * 0.08)},2)`, at: [n(d * 0.2), 0, -n(d * 0.2)] },
      { geo: `box(${n(d * 0.35)},${n(d * 0.08)},2)`, at: [n(-d * 0.2), 0, -n(d * 0.2)] },
    ]);
  },
  delfin: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d / 2)}, segs=32) | scale(1.5,0.8,0.7)`, [
      {
        geo: `cone(${n(d * 0.2)},1,${n(d * 0.3)}, segs=12) | rot(0,-1.5708,0)`,
        at: [n(d * 0.8), 0, n(d * 0.1)],
      },
    ]);
  },
  ballena: (s) => `sphere(${n((s ?? 120) / 2)}, segs=32) | scale(1.8,0.8,0.9)`,
  tiburon: (s) => {
    const d = s ?? 150;
    return unionParts(`sphere(${n(d / 2)}, segs=32) | scale(1.6,0.6,0.6)`, [
      {
        geo: `cone(${n(d * 0.18)},1,${n(d * 0.4)}, segs=12) | rot(0,-1.5708,0)`,
        at: [n(-d * 0.8), 0, 0],
      },
      {
        geo: `cone(${n(d * 0.12)},1,${n(d * 0.2)}, segs=10) | rot(0,0,3.14159)`,
        at: [0, 0, n(d * 0.4)],
      },
    ]);
  },
  pulpo: (s) => {
    const d = s ?? 60;
    const limbs: Part[] = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      const x1 = Math.cos(a) * d * 0.2,
        y1 = Math.sin(a) * d * 0.2;
      const x2 = Math.cos(a) * d * 0.4,
        y2 = Math.sin(a) * d * 0.4;
      return {
        geo: `limb([(${n(x1)},${n(y1)},${n(-d * 0.2)},${n(d * 0.05)}),(${n(x2)},${n(y2)},${n(-d * 0.45)},${n(d * 0.04)})], k=0.1)`,
      };
    });
    return unionParts(`sphere(${n(d / 2)}, segs=28)`, limbs);
  },
  medusa: (s) => {
    const d = s ?? 60;
    return unionParts(`sphere(${n(d / 2)}, segs=28)${move(0, 0, d * 0.2)}`, [
      { geo: `cylinder(${n(d * 0.05)},${n(d * 0.8)}, segs=8)`, at: [0, 0, -n(d * 0.3)] },
    ]);
  },
  caracol: (s) => {
    const d = s ?? 50;
    return unionParts(`sphere(${n(d * 0.45)}, segs=28)`, [
      {
        geo: `limb([(${n(d * 0.4)},0,0,${n(d * 0.04)}),(${n(d * 0.55)},0,${n(d * 0.1)},${n(d * 0.03)}),(${n(d * 0.65)},0,${n(d * 0.2)},${n(d * 0.025)})], k=0.1)`,
      },
      {
        geo: `cylinder(${n(d * 0.02)},${n(d * 0.15)}, segs=6) | rot(0,0,1.5708)`,
        at: [n(d * 0.5), 0, n(d * 0.25)],
      },
    ]);
  },
  gato: () => `creature("cat", size=1) | scale(1000,1000,1000)`,
  gatito: () => `creature("kitten", size=0.6) | scale(1000,1000,1000)`,
  perro: () => `creature("dog", size=1) | scale(1000,1000,1000)`,
  cachorro: () => `creature("puppy", size=0.6) | scale(1000,1000,1000)`,
  dinosaurio: (s) => {
    const d = s ?? 200;
    return unionParts(`sphere(${n(d * 0.18)}, segs=28) | scale(1.4,0.9,0.9)`, [
      {
        geo: `limb([(${n(d * 0.15)},0,${n(-d * 0.05)},${n(d * 0.05)}),(${n(d * 0.3)},0,${n(-d * 0.02)},${n(d * 0.04)}),(${n(d * 0.45)},0,${n(-d * 0.1)},${n(d * 0.03)})], k=0.1)`,
      },
      {
        geo: `limb([(${n(d * 0.1)},${n(d * 0.08)},${n(-d * 0.12)},${n(d * 0.04)}),(${n(d * 0.25)},${n(d * 0.1)},${n(-d * 0.2)},${n(d * 0.03)})], k=0.1)`,
      },
      {
        geo: `limb([(${n(d * 0.1)},${n(-d * 0.08)},${n(-d * 0.12)},${n(d * 0.04)}),(${n(d * 0.25)},${n(-d * 0.1)},${n(-d * 0.2)},${n(d * 0.03)})], k=0.1)`,
      },
    ]);
  },
  fantasma: (s) => {
    const d = s ?? 100;
    return `sphere(${n(d / 2)}, segs=32) | scale(1,1,1.3)`;
  },

  // --- personas ---
  persona: () => `human(height=1.7) | scale(100,100,100)`,
  humanoide: () => `human(height=1.7) | scale(100,100,100)`,
  figura: () => `human(height=1.7) | scale(100,100,100)`,
  vikingo: () => `human(height=1.7) | scale(100,100,100)`,
  soldado: () => `human(height=1.7) | scale(100,100,100)`,
  ninja: () => `human(height=1.7) | scale(100,100,100)`,
  superheroe: () => `human(height=1.8) | scale(100,100,100)`,
  robot: (s) => {
    const d = s ?? 160;
    return unionParts(`box(${n(d * 0.3)},${n(d * 0.2)},${n(d * 0.2)})${move(0, 0, d * 0.45)}`, [
      { geo: `box(${n(d * 0.36)},${n(d * 0.24)},${n(d * 0.32)})`, at: [0, 0, n(d * 0.05)] },
      {
        geo: `box(${n(d * 0.08)},${n(d * 0.3)},${n(d * 0.4)})`,
        at: [n(-d * 0.24), 0, -n(d * 0.18)],
      },
      {
        geo: `box(${n(d * 0.08)},${n(d * 0.3)},${n(d * 0.4)})`,
        at: [n(d * 0.24), 0, -n(d * 0.18)],
      },
      {
        geo: `box(${n(d * 0.1)},${n(d * 0.1)},${n(d * 0.35)})`,
        at: [n(-d * 0.09), 0, -n(d * 0.4)],
      },
      { geo: `box(${n(d * 0.1)},${n(d * 0.1)},${n(d * 0.35)})`, at: [n(d * 0.09), 0, -n(d * 0.4)] },
    ]);
  },
  alien: (s) => {
    const d = s ?? 140;
    return unionParts(
      `sphere(${n(d * 0.22)}, segs=28) | scale(0.85,0.85,1.25)${move(0, 0, d * 0.42)}`,
      [{ geo: `sphere(${n(d * 0.16)}, segs=24)`, at: [0, 0, n(d * 0.05)] }]
    );
  },

  // --- texto / logos ---
  logo: (_s, text) => {
    const word = text ?? 'BYEBUT';
    return unionParts(`box(140,44,5) | bevel(all,2)`, [
      { geo: `text3d("${word}", height=16, depth=4)`, at: [0, 0, 6] },
    ]);
  },
  placa: (_s, text) => {
    const word = text ?? 'BYEBUT';
    return unionParts(`box(160,50,6) | bevel(all,2)`, [
      { geo: `text3d("${word}", height=18, depth=4)`, at: [0, 0, 7] },
    ]);
  },
  pin: (_s, text) => {
    const word = text ?? 'BYEBUT';
    return unionParts(`box(100,36,4) | bevel(all,2)`, [
      { geo: `text3d("${word}", height=14, depth=3)`, at: [0, 0, 5] },
    ]);
  },
  texto: (_s, text) => `text3d("${text ?? 'BYEBUT'}", height=20, depth=4)`,
  letras: (_s, text) => `text3d("${text ?? 'BYEBUT'}", height=20, depth=4)`,
};

// ---------- objetos pequeños / utilidad ----------

const SMALL_BUILDERS: Record<string, Builder> = {
  telefono: (s) => {
    const h = s ?? 140;
    return unionParts(`box(${n(h * 0.32)},${n(h * 0.05)},${h})`, [
      { geo: `box(${n(h * 0.28)},2,${n(h * 0.85)})`, at: [0, n(h * 0.03), 0] },
    ]);
  },
  lapiz: (s) => {
    const h = s ?? 120;
    return unionParts(`cylinder(5,${n(h * 0.7)}, segs=12)${move(0, 0, -h * 0.1)}`, [
      { geo: `cone(5,0.5,${n(h * 0.15)}, segs=12)`, at: [0, 0, n(h * 0.32)] },
      { geo: `cylinder(5.5,${n(h * 0.1)}, segs=12)`, at: [0, 0, -n(h * 0.38)] },
    ]);
  },
  lapicera: (s) => `cylinder(4,${s ?? 110}, segs=12)`,
  libro: (s) => {
    const w = s ?? 60;
    return `box(${n(w * 0.7)},${w},${n(w * 0.08)})`;
  },
  espada: (s) => {
    const h = s ?? 140;
    return unionParts(`box(${n(h * 0.05)},2,${n(h * 0.62)})${move(0, 0, -h * 0.05)}`, [
      { geo: `box(${n(h * 0.22)},4,${n(h * 0.04)})`, at: [0, 0, n(h * 0.26)] },
      { geo: `cylinder(3,${n(h * 0.14)}, segs=12)`, at: [0, 0, n(h * 0.36)] },
    ]);
  },
  escudo: (s) => {
    const h = s ?? 100;
    const w = h * 0.7;
    const pts = `[(0,${n(-h / 2)}),(${n(w / 2)},${n(-h * 0.3)}),(${n(w / 2)},${n(h * 0.15)}),(0,${n(h / 2)}),(${n(-w / 2)},${n(h * 0.15)}),(${n(-w / 2)},${n(-h * 0.3)})]`;
    return `extrude2d(${pts}, -4, 4)`;
  },
  paraguas: (s) => {
    const d = s ?? 100;
    return unionParts(`cylinder(3,${d}, segs=8)`, [
      { geo: `cone(${n(d * 0.55)},3,${n(d * 0.35)}, segs=16)`, at: [0, 0, n(d * 0.32)] },
    ]);
  },
  globo: (s) => {
    const d = s ?? 60;
    return unionParts(`sphere(${n(d / 2)}, segs=32)${move(0, 0, d * 0.8)}`, [
      { geo: `cylinder(1,${n(d * 0.8)}, segs=6)`, at: [0, 0, 0] },
    ]);
  },
  cometa: (s) => {
    const w = s ?? 80;
    const pts = `[(${n(w / 2)},0),(0,${n(w * 0.35)}),(${n(-w / 2)},0),(0,${n(-w * 0.35)})]`;
    return `extrude2d(${pts}, -2, 2)`;
  },
  sirena: (s) => {
    const d = s ?? 120;
    return unionParts(`sphere(${n(d * 0.16)}, segs=24)${move(0, 0, d * 0.32)}`, [
      { geo: `cylinder(${n(d * 0.07)}, ${n(d * 0.35)}, segs=12)${move(0, 0, d * 0.05)}` },
      {
        geo: `cone(${n(d * 0.14)}, 2, ${n(d * 0.4)}, segs=16) | rot(3.14159,0,0)${move(0, 0, -d * 0.28)}`,
      },
    ]);
  },

  // --- vehículos ---
  auto: (s) => {
    const w = s ?? 180;
    const wheel = `cylinder(${n(w * 0.09)},${n(w * 0.07)}, segs=20) | rot(1.5708,0,0)`;
    return unionParts(`box(${w},${n(w * 0.42)},${n(w * 0.16)})${move(0, 0, -w * 0.02)}`, [
      {
        geo: `box(${n(w * 0.5)},${n(w * 0.4)},${n(w * 0.14)})`,
        at: [n(-w * 0.05), 0, n(w * 0.13)],
      },
      { geo: wheel, at: [n(-w * 0.32), n(w * 0.22), -n(w * 0.11)] },
      { geo: wheel, at: [n(w * 0.32), n(w * 0.22), -n(w * 0.11)] },
      { geo: wheel, at: [n(-w * 0.32), n(-w * 0.22), -n(w * 0.11)] },
      { geo: wheel, at: [n(w * 0.32), n(-w * 0.22), -n(w * 0.11)] },
    ]);
  },
  bicicleta: (s) => {
    const w = s ?? 120;
    const wheel = `torus(major=${n(w * 0.22)}, minor=3, segs=32) | rot(1.5708,0,0)`;
    return unionParts(wheel, [
      { geo: wheel, at: [n(w * 0.44), 0, 0] },
      { geo: `box(${n(w * 0.5)},4,4)`, at: [n(w * 0.22), 0, n(w * 0.05)] },
      { geo: `box(4,4,${n(w * 0.4)})`, at: [n(w * 0.1), 0, n(w * 0.2)] },
      { geo: `box(${n(w * 0.16)},4,4) | rot(0,0,0.5)`, at: [n(-w * 0.05), 0, n(w * 0.35)] },
    ]);
  },
  submarino: (s) => {
    const d = s ?? 160;
    return unionList([
      `cylinder(${n(d * 0.14)}, ${n(d * 0.75)}, segs=24) | rot(1.5708,0,0)`,
      `sphere(${n(d * 0.14)}, segs=24) | scale(1.6,1,1)${move(d * 0.48, 0, 0)}`,
      `sphere(${n(d * 0.14)}, segs=24) | scale(1.6,1,1)${move(-d * 0.48, 0, 0)}`,
      `box(${n(d * 0.3)},4,${n(d * 0.05)})${move(0, d * 0.16, d * 0.12)}`,
    ]);
  },
  yate: (s) => {
    const w = s ?? 140;
    return unionParts(`box(${w},${n(w * 0.3)},${n(w * 0.14)})${move(0, 0, -w * 0.04)}`, [
      { geo: `box(${n(w * 0.3)},${n(w * 0.2)},${n(w * 0.16)})`, at: [n(-w * 0.2), 0, n(w * 0.1)] },
      { geo: `cylinder(4,${n(w * 0.5)}, segs=8)`, at: [n(w * 0.3), 0, n(w * 0.25)] },
    ]);
  },

  // --- electrónica ---
  television: (s) => {
    const w = s ?? 120;
    return unionParts(`box(${w},${n(w * 0.08)},${n(w * 0.7)})${move(0, 0, n(w * 0.3))}`, [
      { geo: `box(${n(w * 0.04)},${n(w * 0.02)},${n(w * 0.6)})`, at: [0, n(w * 0.05), n(w * 0.3)] },
      { geo: `box(${n(w * 0.3)},${n(w * 0.05)},${n(w * 0.04)})`, at: [0, 0, -n(w * 0.12)] },
    ]);
  },
  laptop: (s) => {
    const w = s ?? 80;
    return unionParts(`box(${w},${n(w * 0.65)},4)`, [
      { geo: `box(${w},4,${n(w * 0.65)}) | rot(-0.35,0,0)`, at: [0, n(-w * 0.34), n(w * 0.36)] },
    ]);
  },
  monitor: (s) => SMALL_BUILDERS.television!(s, null),
  teclado: (s) => {
    const w = s ?? 100;
    return `box(${w},${n(w * 0.4)},5)`;
  },
  parlante: (s) => {
    const d = s ?? 60;
    return unionParts(`cylinder(${n(d / 2)},${n(d * 0.6)}, segs=32)`, [
      {
        geo: `cone(${n(d * 0.18)},${n(d * 0.1)},${n(d * 0.05)}, segs=20)`,
        at: [0, 0, n(d * 0.33)],
      },
    ]);
  },
  microfono: (s) => {
    const h = s ?? 100;
    return unionParts(`cylinder(3,${h}, segs=10)`, [
      { geo: `sphere(${n(h * 0.12)}, segs=20)`, at: [0, 0, n(h * 0.55)] },
      { geo: `cylinder(${n(h * 0.06)},${n(h * 0.04)}, segs=16)`, at: [0, 0, -n(h * 0.52)] },
    ]);
  },
  camara: (s) => {
    const w = s ?? 60;
    return unionParts(`box(${w},${n(w * 0.7)},${n(w * 0.45)})`, [
      {
        geo: `cylinder(${n(w * 0.18)},${n(w * 0.12)}, segs=20) | rot(1.5708,0,0)`,
        at: [0, n(w * 0.38), 0],
      },
      {
        geo: `box(${n(w * 0.25)},${n(w * 0.15)},${n(w * 0.12)})`,
        at: [n(-w * 0.3), n(-w * 0.4), n(w * 0.05)],
      },
    ]);
  },
  drone: (s) => {
    const w = s ?? 60;
    const arm = `box(${n(w * 0.55)},4,3)`;
    const rotor = `cylinder(8,2, segs=12)`;
    return unionParts(`box(${n(w * 0.25)},${n(w * 0.18)},${n(w * 0.08)})`, [
      { geo: arm, at: [n(w * 0.35), n(w * 0.15), 0] },
      { geo: arm, at: [n(-w * 0.35), n(-w * 0.15), 0] },
      { geo: arm, at: [n(w * 0.35), n(-w * 0.15), 0] },
      { geo: arm, at: [n(-w * 0.35), n(w * 0.15), 0] },
      { geo: rotor, at: [n(w * 0.6), n(w * 0.25), 4] },
      { geo: rotor, at: [n(-w * 0.6), n(-w * 0.25), 4] },
      { geo: rotor, at: [n(w * 0.6), n(-w * 0.25), 4] },
      { geo: rotor, at: [n(-w * 0.6), n(w * 0.25), 4] },
    ]);
  },
  auriculares: (s) => {
    const d = s ?? 80;
    return unionList([
      `torus(major=${n(d * 0.3)}, minor=${n(d * 0.09)}, segs=32) | rot(1.5708,0,0)${move(0, d * 0.15, d * 0.1)}`,
      `cylinder(${n(d * 0.12)},${n(d * 0.08)}, segs=20) | rot(0,1.5708,0)${move(-d * 0.28, d * 0.15, 0)}`,
      `cylinder(${n(d * 0.12)},${n(d * 0.08)}, segs=20) | rot(0,1.5708,0)${move(d * 0.28, d * 0.15, 0)}`,
    ]);
  },

  // --- arquitectura extra / objetos ---
  edificio: (s) => {
    const h = s ?? 200;
    return unionParts(`box(${n(h * 0.45)},${n(h * 0.35)},${h})`, [
      { geo: `box(${n(h * 0.06)},${n(h * 0.06)},${n(h * 0.15)})`, at: [0, 0, n(h * 0.55)] },
      { geo: `box(${n(h * 0.1)},4,${n(h * 0.05)})`, at: [0, n(h * 0.18), -n(h * 0.1)] },
    ]);
  },
  torre: (s) => SMALL_BUILDERS.edificio!(s, null),
  rascacielos: (s) => SMALL_BUILDERS.edificio!(s, null),
  faro: (s) => {
    const h = s ?? 180;
    return unionParts(`cylinder(${n(h * 0.12)}, ${n(h * 0.75)}, segs=24)${move(0, 0, -h * 0.1)}`, [
      { geo: `cone(${n(h * 0.14)}, 2, ${n(h * 0.15)}, segs=16)`, at: [0, 0, n(h * 0.42)] },
      { geo: `sphere(${n(h * 0.07)}, segs=16)`, at: [0, 0, n(h * 0.38)] },
      { geo: `cylinder(${n(h * 0.3)}, ${n(h * 0.08)}, segs=24)`, at: [0, 0, -n(h * 0.38)] },
    ]);
  },
  molino: (s) => {
    const h = s ?? 160;
    const blade = `box(4,${n(h * 0.4)},${n(h * 0.12)})`;
    return unionParts(`cylinder(${n(h * 0.18)}, ${n(h * 0.7)}, segs=12)${move(0, 0, -h * 0.1)}`, [
      { geo: blade, at: [0, n(h * 0.28), n(h * 0.42)] },
      { geo: `${blade} | rot(0,0,1.5708)`, at: [0, n(h * 0.28), n(h * 0.42)] },
      { geo: `${blade} | rot(0,0,3.14159)`, at: [0, n(h * 0.28), n(h * 0.42)] },
      { geo: `${blade} | rot(0,0,4.71239)`, at: [0, n(h * 0.28), n(h * 0.42)] },
      { geo: `cone(${n(h * 0.22)}, 2, ${n(h * 0.15)}, segs=12)`, at: [0, 0, n(h * 0.42)] },
    ]);
  },
  carpa: (s) => {
    const w = s ?? 120;
    return unionParts(`box(${w},${n(w * 0.8)},${n(w * 0.5)})${move(0, 0, -w * 0.1)}`, [
      { geo: `roof(${w},${n(w * 0.85)},${n(w * 0.4)}, style="gable")`, at: [0, 0, n(w * 0.15)] },
    ]);
  },
  iglu: (s) =>
    `sphere(${n((s ?? 80) / 2)}, segs=32) | scale(1,1,0.75) | move(0,0,-${n((s ?? 80) * 0.1)})`,
  campana: (s) => {
    const d = s ?? 50;
    return unionParts(
      `cone(${n(d / 2)},${n(d * 0.15)},${n(d * 0.8)}, segs=24) | rot(3.14159,0,0)`,
      [{ geo: `sphere(${n(d * 0.08)}, segs=12)`, at: [0, 0, -n(d * 0.45)] }]
    );
  },
  martillo: (s) => {
    const h = s ?? 120;
    return unionParts(`cylinder(4,${n(h * 0.75)}, segs=10)`, [
      { geo: `box(${n(h * 0.3)},${n(h * 0.12)},${n(h * 0.12)})`, at: [0, 0, n(h * 0.4)] },
    ]);
  },
  hueso: (s) => {
    const d = s ?? 80;
    return `limb([(${n(-d / 2)},0,${n(d * 0.08)},${n(d * 0.08)}),(${n(d / 2)},0,${n(-d * 0.08)},${n(d * 0.08)})], k=0.4)`;
  },
  calavera: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d * 0.38)}, segs=28) | scale(0.9,1,1.1)${move(0, 0, d * 0.1)}`, [
      { geo: `box(${n(d * 0.4)},${n(d * 0.25)},${n(d * 0.18)})`, at: [0, 0, -n(d * 0.22)] },
      { geo: `sphere(${n(d * 0.07)}, segs=12)`, at: [n(-d * 0.13), n(d * 0.28), n(d * 0.18)] },
      { geo: `sphere(${n(d * 0.07)}, segs=12)`, at: [n(d * 0.13), n(d * 0.28), n(d * 0.18)] },
    ]);
  },

  // --- animales extra ---
  pajaro: (s) => {
    const d = s ?? 50;
    return unionParts(`sphere(${n(d * 0.35)}, segs=24) | scale(1.3,0.9,0.9)`, [
      { geo: `sphere(${n(d * 0.18)}, segs=16)`, at: [n(d * 0.4), 0, n(d * 0.15)] },
      {
        geo: `cone(${n(d * 0.06)},1,${n(d * 0.15)}, segs=8) | rot(0,1.5708,0)`,
        at: [n(d * 0.55), 0, n(d * 0.12)],
      },
      {
        geo: `box(${n(d * 0.35)},2,${n(d * 0.2)}) | rot(0,0,0.4)`,
        at: [n(-d * 0.1), n(d * 0.2), 0],
      },
      {
        geo: `box(${n(d * 0.35)},2,${n(d * 0.2)}) | rot(0,0,-0.4)`,
        at: [n(-d * 0.1), n(-d * 0.2), 0],
      },
      {
        geo: `cone(${n(d * 0.12)},1,${n(d * 0.25)}, segs=8) | rot(0,-1.5708,0)`,
        at: [n(-d * 0.55), 0, 0],
      },
    ]);
  },
  conejo: (s) => {
    const d = s ?? 50;
    return unionParts(`sphere(${n(d * 0.32)}, segs=24)`, [
      { geo: `sphere(${n(d * 0.2)}, segs=20)`, at: [0, 0, n(d * 0.32)] },
      { geo: `cylinder(3,${n(d * 0.45)}, segs=8)`, at: [n(-d * 0.07), 0, n(d * 0.62)] },
      { geo: `cylinder(3,${n(d * 0.45)}, segs=8)`, at: [n(d * 0.07), 0, n(d * 0.62)] },
      { geo: `sphere(${n(d * 0.08)}, segs=10)`, at: [n(-d * 0.3), 0, -n(d * 0.1)] },
    ]);
  },
  oso: (s) => {
    const d = s ?? 100;
    return unionParts(`sphere(${n(d * 0.32)}, segs=24)`, [
      { geo: `sphere(${n(d * 0.22)}, segs=20)`, at: [0, 0, n(d * 0.35)] },
      { geo: `sphere(${n(d * 0.08)}, segs=10)`, at: [n(-d * 0.14), 0, n(d * 0.52)] },
      { geo: `sphere(${n(d * 0.08)}, segs=10)`, at: [n(d * 0.14), 0, n(d * 0.52)] },
      { geo: `sphere(${n(d * 0.07)}, segs=10)`, at: [0, n(d * 0.18), n(d * 0.3)] },
    ]);
  },
  elefante: (s) => {
    const d = s ?? 150;
    return unionParts(`sphere(${n(d * 0.3)}, segs=28) | scale(1.4,1,1.1)`, [
      { geo: `sphere(${n(d * 0.2)}, segs=24)`, at: [n(d * 0.5), 0, n(d * 0.15)] },
      {
        geo: `sphere(${n(d * 0.16)}, segs=20) | scale(0.3,1,1)`,
        at: [n(d * 0.58), n(d * 0.22), n(d * 0.15)],
      },
      {
        geo: `sphere(${n(d * 0.16)}, segs=20) | scale(0.3,1,1)`,
        at: [n(d * 0.58), n(-d * 0.22), n(d * 0.15)],
      },
      {
        geo: `limb([(${n(d * 0.55)},0,${n(d * 0.1)},${n(d * 0.05)}),(${n(d * 0.65)},0,${n(-d * 0.05)},${n(d * 0.04)}),(${n(d * 0.7)},0,${n(-d * 0.2)},${n(d * 0.03)})], k=0.2)`,
      },
      {
        geo: `cylinder(${n(d * 0.06)},${n(d * 0.4)}, segs=10)`,
        at: [n(-d * 0.45), n(d * 0.15), -n(d * 0.35)],
      },
      {
        geo: `cylinder(${n(d * 0.06)},${n(d * 0.4)}, segs=10)`,
        at: [n(-d * 0.45), n(-d * 0.15), -n(d * 0.35)],
      },
      {
        geo: `cylinder(${n(d * 0.06)},${n(d * 0.4)}, segs=10)`,
        at: [n(d * 0.35), n(d * 0.18), -n(d * 0.35)],
      },
      {
        geo: `cylinder(${n(d * 0.06)},${n(d * 0.4)}, segs=10)`,
        at: [n(d * 0.35), n(-d * 0.18), -n(d * 0.35)],
      },
    ]);
  },
  jirafa: (s) => {
    const d = s ?? 200;
    return unionParts(
      `sphere(${n(d * 0.16)}, segs=24) | scale(1.3,0.9,1)${move(0, 0, -d * 0.05)}`,
      [
        { geo: `cylinder(${n(d * 0.05)},${n(d * 0.5)}, segs=10)`, at: [0, 0, n(d * 0.3)] },
        { geo: `sphere(${n(d * 0.1)}, segs=16)`, at: [0, n(d * 0.08), n(d * 0.58)] },
        { geo: `cylinder(2,${n(d * 0.1)}, segs=6)`, at: [n(-d * 0.04), n(d * 0.08), n(d * 0.68)] },
        { geo: `cylinder(2,${n(d * 0.1)}, segs=6)`, at: [n(d * 0.04), n(d * 0.08), n(d * 0.68)] },
        {
          geo: `cylinder(${n(d * 0.05)},${n(d * 0.35)}, segs=8)`,
          at: [n(-d * 0.18), n(d * 0.1), -n(d * 0.3)],
        },
        {
          geo: `cylinder(${n(d * 0.05)},${n(d * 0.35)}, segs=8)`,
          at: [n(-d * 0.18), n(-d * 0.1), -n(d * 0.3)],
        },
        {
          geo: `cylinder(${n(d * 0.05)},${n(d * 0.35)}, segs=8)`,
          at: [n(d * 0.18), n(d * 0.1), -n(d * 0.3)],
        },
        {
          geo: `cylinder(${n(d * 0.05)},${n(d * 0.35)}, segs=8)`,
          at: [n(d * 0.18), n(-d * 0.1), -n(d * 0.3)],
        },
      ]
    );
  },
  caballo: (s) => {
    const d = s ?? 160;
    return unionParts(`box(${n(d * 0.5)},${n(d * 0.22)},${n(d * 0.24)})${move(0, 0, -d * 0.05)}`, [
      {
        geo: `box(${n(d * 0.14)},${n(d * 0.16)},${n(d * 0.4)}) | rot(0,0,-0.5)`,
        at: [n(d * 0.28), 0, n(d * 0.18)],
      },
      {
        geo: `box(${n(d * 0.16)},${n(d * 0.18)},${n(d * 0.12)})`,
        at: [n(d * 0.38), 0, n(d * 0.4)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.28)}, segs=8)`,
        at: [n(-d * 0.28), 0, -n(d * 0.3)],
      },
      {
        geo: `cylinder(${n(d * 0.035)},${n(d * 0.35)}, segs=8)`,
        at: [n(-d * 0.15), n(d * 0.12), -n(d * 0.33)],
      },
      {
        geo: `cylinder(${n(d * 0.035)},${n(d * 0.35)}, segs=8)`,
        at: [n(-d * 0.15), n(-d * 0.12), -n(d * 0.33)],
      },
      {
        geo: `cylinder(${n(d * 0.035)},${n(d * 0.35)}, segs=8)`,
        at: [n(d * 0.15), n(d * 0.12), -n(d * 0.33)],
      },
      {
        geo: `cylinder(${n(d * 0.035)},${n(d * 0.35)}, segs=8)`,
        at: [n(d * 0.15), n(-d * 0.12), -n(d * 0.33)],
      },
    ]);
  },
  unicornio: (s) => {
    const base = SMALL_BUILDERS.caballo!(s, null);
    const d = s ?? 160;
    return `${base} | add(cone(4,0.5,${n(d * 0.15)}, segs=8), at=(${n(d * 0.42)},0,${n(d * 0.52)}))`;
  },
  mono: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d * 0.28)}, segs=24)`, [
      { geo: `sphere(${n(d * 0.2)}, segs=20)`, at: [0, 0, n(d * 0.3)] },
      {
        geo: `limb([(${n(d * 0.1)},0,${n(d * 0.1)},${n(d * 0.04)}),(${n(d * 0.2)},0,${n(d * 0.25)},${n(d * 0.035)}),(${n(d * 0.28)},0,${n(d * 0.4)},${n(d * 0.03)})], k=0.1)`,
      },
      {
        geo: `cylinder(${n(d * 0.05)},${n(d * 0.3)}, segs=8) | rot(0,0,0.6)`,
        at: [n(-d * 0.15), 0, n(d * 0.15)],
      },
      {
        geo: `cylinder(${n(d * 0.05)},${n(d * 0.3)}, segs=8) | rot(0,0,-0.6)`,
        at: [n(d * 0.15), 0, n(d * 0.15)],
      },
    ]);
  },
  foca: (s) => {
    const d = s ?? 120;
    return unionParts(`sphere(${n(d * 0.3)}, segs=24) | scale(1.5,0.9,0.9)`, [
      { geo: `sphere(${n(d * 0.16)}, segs=20)`, at: [n(d * 0.45), 0, n(d * 0.1)] },
      { geo: `sphere(${n(d * 0.05)}, segs=10)`, at: [n(d * 0.58), n(d * 0.08), n(d * 0.18)] },
      { geo: `sphere(${n(d * 0.05)}, segs=10)`, at: [n(d * 0.58), n(-d * 0.08), n(d * 0.18)] },
    ]);
  },
  pinguino: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d * 0.25)}, segs=24) | scale(0.9,0.9,1.4)`, [
      {
        geo: `sphere(${n(d * 0.16)}, segs=20) | scale(0.8,0.8,1)`,
        at: [0, n(d * 0.14), n(d * 0.1)],
      },
      {
        geo: `cone(4,1,${n(d * 0.12)}, segs=8) | rot(0,-1.5708,0)`,
        at: [0, n(d * 0.3), n(d * 0.28)],
      },
      { geo: `box(${n(d * 0.06)},${n(d * 0.02)},${n(d * 0.3)})`, at: [n(-d * 0.25), 0, 0] },
      { geo: `box(${n(d * 0.06)},${n(d * 0.02)},${n(d * 0.3)})`, at: [n(d * 0.25), 0, 0] },
    ]);
  },
  lagarto: (s) => {
    const d = s ?? 80;
    return unionParts(`box(${n(d * 0.4)},${n(d * 0.14)},${n(d * 0.12)})`, [
      { geo: `sphere(${n(d * 0.09)}, segs=16)`, at: [n(d * 0.24), 0, n(d * 0.04)] },
      {
        geo: `limb([(${n(d * 0.2)},0,0,${n(d * 0.05)}),(${n(d * 0.4)},0,${n(-d * 0.05)},${n(d * 0.04)}),(${n(d * 0.55)},0,${n(-d * 0.12)},${n(d * 0.02)})], k=0.2)`,
      },
      {
        geo: `cylinder(${n(d * 0.02)},${n(d * 0.25)}, segs=6) | rot(0,0,1.5708)`,
        at: [n(-d * 0.15), n(d * 0.08), n(d * 0.05)],
      },
      {
        geo: `cylinder(${n(d * 0.02)},${n(d * 0.25)}, segs=6) | rot(0,0,1.5708)`,
        at: [n(-d * 0.15), n(-d * 0.08), n(d * 0.05)],
      },
    ]);
  },
  rana: (s) => {
    const d = s ?? 60;
    return unionParts(`sphere(${n(d * 0.3)}, segs=24) | scale(1.2,1,0.8)`, [
      { geo: `sphere(${n(d * 0.18)}, segs=18)`, at: [0, n(d * 0.15), n(d * 0.12)] },
      { geo: `sphere(${n(d * 0.05)}, segs=10)`, at: [n(-d * 0.1), n(d * 0.28), n(d * 0.24)] },
      { geo: `sphere(${n(d * 0.05)}, segs=10)`, at: [n(d * 0.1), n(d * 0.28), n(d * 0.24)] },
      { geo: `sphere(${n(d * 0.1)}, segs=12)`, at: [n(-d * 0.35), 0, -n(d * 0.1)] },
      { geo: `sphere(${n(d * 0.1)}, segs=12)`, at: [n(d * 0.35), 0, -n(d * 0.1)] },
      { geo: `sphere(${n(d * 0.1)}, segs=12)`, at: [n(-d * 0.2), n(d * 0.3), -n(d * 0.15)] },
      { geo: `sphere(${n(d * 0.1)}, segs=12)`, at: [n(d * 0.2), n(d * 0.3), -n(d * 0.15)] },
    ]);
  },
  tortuga: (s) => {
    const d = s ?? 80;
    return unionParts(`sphere(${n(d * 0.32)}, segs=24) | scale(1.2,1,0.6)`, [
      { geo: `sphere(${n(d * 0.14)}, segs=16)`, at: [n(d * 0.4), 0, 0] },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.15)}, segs=8)`,
        at: [n(-d * 0.35), n(d * 0.15), -n(d * 0.15)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.15)}, segs=8)`,
        at: [n(-d * 0.35), n(-d * 0.15), -n(d * 0.15)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.15)}, segs=8)`,
        at: [n(d * 0.3), n(d * 0.18), -n(d * 0.15)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.15)}, segs=8)`,
        at: [n(d * 0.3), n(-d * 0.18), -n(d * 0.15)],
      },
    ]);
  },
  serpiente: (s) => {
    const d = s ?? 150;
    return `limb([(${n(-d / 2)},0,${n(d * 0.15)},${n(d * 0.09)}),(${n(-d * 0.15)},${n(d * 0.1)},0,${n(d * 0.1)}),(${n(d * 0.2)},${n(d * 0.05)},${n(d * 0.1)},${n(d * 0.08)}),(${n(d / 2)},0,0,${n(d * 0.05)})], k=0.25)`;
  },
  hormiga: (s) => {
    const d = s ?? 40;
    return unionList([
      `sphere(${n(d * 0.22)}, segs=16)${move(n(-d * 0.35), 0, 0)}`,
      `sphere(${n(d * 0.18)}, segs=16)${move(0, 0, 0)}`,
      `sphere(${n(d * 0.14)}, segs=14)${move(n(d * 0.35), 0, n(d * 0.05))}`,
      `sphere(${n(d * 0.05)}, segs=10)${move(n(d * 0.45), n(d * 0.08), n(d * 0.12))}`,
      `sphere(${n(d * 0.05)}, segs=10)${move(n(d * 0.45), n(-d * 0.08), n(d * 0.12))}`,
    ]);
  },
  abeja: (s) => {
    const d = s ?? 40;
    return unionParts(`sphere(${n(d * 0.25)}, segs=20) | scale(1.4,1,1)`, [
      { geo: `sphere(${n(d * 0.12)}, segs=14)`, at: [n(d * 0.32), 0, n(d * 0.05)] },
      {
        geo: `box(${n(d * 0.3)},2,${n(d * 0.25)}) | rot(0,0,0.5)`,
        at: [n(-d * 0.05), n(d * 0.15), n(d * 0.1)],
      },
      {
        geo: `box(${n(d * 0.3)},2,${n(d * 0.25)}) | rot(0,0,-0.5)`,
        at: [n(-d * 0.05), n(-d * 0.15), n(d * 0.1)],
      },
      {
        geo: `cone(${n(d * 0.05)},1,${n(d * 0.1)}, segs=6) | rot(0,3.14159,0)`,
        at: [n(-d * 0.38), 0, 0],
      },
    ]);
  },
  arana: (s) => {
    const d = s ?? 50;
    const legs: Part[] = [];
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? 1 : -1;
      const k = i % 2;
      legs.push({
        geo: `limb([(${n(d * 0.1)},${n(side * d * 0.08)},0,${n(d * 0.015)}),(${n(d * 0.3)},${n(side * d * 0.3)},${n(k * d * 0.08 - d * 0.04)},${n(d * 0.012)})], k=0.15)`,
      });
    }
    return unionParts(`sphere(${n(d * 0.2)}, segs=18)`, [
      { geo: `sphere(${n(d * 0.12)}, segs=14)`, at: [0, 0, n(d * 0.18)] },
      ...legs,
    ]);
  },
  escarabajo: (s) => {
    const d = s ?? 40;
    return unionParts(`sphere(${n(d * 0.25)}, segs=20) | scale(1.3,1,0.8)`, [
      { geo: `sphere(${n(d * 0.1)}, segs=12)`, at: [n(d * 0.28), 0, 0] },
      {
        geo: `cylinder(${n(d * 0.015)},${n(d * 0.2)}, segs=6) | rot(0,0,1.5708)`,
        at: [n(-d * 0.15), n(d * 0.1), n(d * 0.05)],
      },
      {
        geo: `cylinder(${n(d * 0.015)},${n(d * 0.2)}, segs=6) | rot(0,0,1.5708)`,
        at: [n(-d * 0.15), n(-d * 0.1), n(d * 0.05)],
      },
    ]);
  },
  libelula: (s) => {
    const d = s ?? 60;
    return unionParts(`cylinder(3,${n(d * 0.9)}, segs=8) | rot(1.5708,0,0)`, [
      { geo: `box(${n(d * 0.5)},2,${n(d * 0.3)})`, at: [0, n(d * 0.15), n(d * 0.05)] },
      { geo: `box(${n(d * 0.5)},2,${n(d * 0.3)})`, at: [0, n(-d * 0.15), n(d * 0.05)] },
      { geo: `sphere(${n(d * 0.08)}, segs=10)`, at: [n(d * 0.48), n(d * 0.06), 0] },
      { geo: `sphere(${n(d * 0.08)}, segs=10)`, at: [n(d * 0.48), n(-d * 0.06), 0] },
    ]);
  },

  // --- fantasía / personas extra ---
  dragon: (s) => {
    const d = s ?? 180;
    return unionParts(`sphere(${n(d * 0.2)}, segs=24) | scale(1.5,1,1)`, [
      { geo: `sphere(${n(d * 0.12)}, segs=18)`, at: [n(d * 0.3), 0, n(d * 0.15)] },
      { geo: `cone(3,0.5,${n(d * 0.1)}, segs=6)`, at: [n(d * 0.38), n(d * 0.06), n(d * 0.28)] },
      { geo: `cone(3,0.5,${n(d * 0.1)}, segs=6)`, at: [n(d * 0.38), n(-d * 0.06), n(d * 0.28)] },
      {
        geo: `box(${n(d * 0.4)},2,${n(d * 0.35)}) | rot(0,0,0.5)`,
        at: [n(-d * 0.05), n(d * 0.3), n(d * 0.15)],
      },
      {
        geo: `box(${n(d * 0.4)},2,${n(d * 0.35)}) | rot(0,0,-0.5)`,
        at: [n(-d * 0.05), n(-d * 0.3), n(d * 0.15)],
      },
      {
        geo: `limb([(${n(d * 0.2)},0,0,${n(d * 0.04)}),(${n(d * 0.4)},0,${n(-d * 0.1)},${n(d * 0.03)}),(${n(d * 0.55)},0,${n(-d * 0.2)},${n(d * 0.02)})], k=0.15)`,
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.3)}, segs=8)`,
        at: [n(-d * 0.15), n(d * 0.1), -n(d * 0.25)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.3)}, segs=8)`,
        at: [n(-d * 0.15), n(-d * 0.1), -n(d * 0.25)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.3)}, segs=8)`,
        at: [n(d * 0.15), n(d * 0.1), -n(d * 0.25)],
      },
      {
        geo: `cylinder(${n(d * 0.04)},${n(d * 0.3)}, segs=8)`,
        at: [n(d * 0.15), n(-d * 0.1), -n(d * 0.25)],
      },
    ]);
  },
  angel: () =>
    `${`human(height=1.7) | scale(100,100,100)`} | add(box(8,35,50) | rot(0,0,0.5), at=(-20,0,80)) | add(box(8,35,50) | rot(0,0,-0.5), at=(20,0,80))`,
  hada: () => `human(height=1.3) | scale(100,100,100)`,
  duende: () => `human(height=1.2) | scale(100,100,100)`,
  gnomo: () => `human(height=1.1) | scale(100,100,100)`,
  enano: () => `human(height=1.3) | scale(100,100,100)`,
  vampiro: () =>
    `${`human(height=1.8) | scale(100,100,100)`} | add(box(70,8,90) | rot(0,0,0.15), at=(0,-18,-20))`,
  zombi: () => `human(height=1.75) | scale(100,100,100)`,
  momia: () => `human(height=1.7) | scale(100,100,100)`,
  pirata: () =>
    `${`human(height=1.75) | scale(100,100,100)`} | add(cylinder(28,12, segs=16), at=(0,0,165))`,
  mago: () =>
    `${`human(height=1.7) | scale(100,100,100)`} | add(cone(30,8,45, segs=16), at=(0,0,185))`,
  bruja: () => SMALL_BUILDERS.mago!(null, null),
  brujo: () => SMALL_BUILDERS.mago!(null, null),
  astronauta: () =>
    `${`human(height=1.7) | scale(100,100,100)`} | add(sphere(32, segs=20) | scale(1,1,1.15), at=(0,0,175))`,
  esqueleto: (s) => SMALL_BUILDERS.calavera!(s, null),
  vaca: (s) => {
    const d = s ?? 160;
    return unionParts(`box(${n(d * 0.55)},${n(d * 0.3)},${n(d * 0.32)})${move(0, 0, -d * 0.05)}`, [
      {
        geo: `box(${n(d * 0.2)},${n(d * 0.24)},${n(d * 0.24)})`,
        at: [n(d * 0.35), 0, n(d * 0.12)],
      },
      { geo: `cone(4,1,${n(d * 0.12)}, segs=6)`, at: [n(d * 0.4), n(d * 0.1), n(d * 0.3)] },
      { geo: `cone(4,1,${n(d * 0.12)}, segs=6)`, at: [n(d * 0.4), n(-d * 0.1), n(d * 0.3)] },
      {
        geo: `cylinder(${n(d * 0.045)},${n(d * 0.3)}, segs=8)`,
        at: [n(-d * 0.22), n(d * 0.12), -n(d * 0.32)],
      },
      {
        geo: `cylinder(${n(d * 0.045)},${n(d * 0.3)}, segs=8)`,
        at: [n(-d * 0.22), n(-d * 0.12), -n(d * 0.32)],
      },
      {
        geo: `cylinder(${n(d * 0.045)},${n(d * 0.3)}, segs=8)`,
        at: [n(d * 0.22), n(d * 0.12), -n(d * 0.32)],
      },
      {
        geo: `cylinder(${n(d * 0.045)},${n(d * 0.3)}, segs=8)`,
        at: [n(d * 0.22), n(-d * 0.12), -n(d * 0.32)],
      },
    ]);
  },
};

// ---------- keyword → shape ----------

const KEYWORDS: Array<{ shape: string; words: string[] }> = [
  // texto / marca
  { shape: 'logo', words: ['logo', 'logotipo', 'isologo'] },
  { shape: 'placa', words: ['placa', 'cartel', 'letrero', 'insignia', 'pin', 'broche', 'chapa'] },
  {
    shape: 'texto',
    words: ['texto', 'letras', 'escribir', 'diga', 'escribi', 'escritura', 'tipografia'],
  },
  // electro / utilitarios
  { shape: 'telefono', words: ['telefono', 'celular', 'smartphone', 'movil', 'phone'] },
  { shape: 'reloj', words: ['reloj', 'watch', 'cronometro'] },
  { shape: 'anteojos', words: ['anteojos', 'lentes', 'gafas', 'oculos'] },
  { shape: 'llave', words: ['llave', 'key'] },
  { shape: 'candado', words: ['candado', 'lock', 'candado'] },
  { shape: 'medalla', words: ['medalla', 'medallon', 'roseton'] },
  { shape: 'trofeo', words: ['trofeo', 'premio', 'campeonato', 'medalla de oro'] },
  { shape: 'moneda', words: ['moneda', 'coin', 'billete', 'dinero', 'pesos'] },
  // joyas
  { shape: 'anillo', words: ['anillo', 'sortija', 'alianza'] },
  { shape: 'collar', words: ['collar', ' gargantilla', ' gargantilla'] },
  { shape: 'pulsera', words: ['pulsera', 'brazalete'] },
  { shape: 'aro', words: ['aro', 'argolla', 'bangle', 'argollas'] },
  { shape: 'diadema', words: ['diadema', 'tiara'] },
  { shape: 'corona', words: ['corona', 'crown'] },
  // vajilla / cocina
  { shape: 'botella', words: ['botella', 'bottle', 'vino', 'wine'] },
  { shape: 'vaso', words: ['vaso', 'copa de vidrio', 'copon', 'jarra', 'jarra'] },
  { shape: 'taza', words: ['taza', 'mug', 'copa', 'chalice'] },
  { shape: 'plato', words: ['plato', 'plate', 'fuente', 'bandeja'] },
  { shape: 'refrigerador', words: ['refrigerador', 'heladera', 'fridge', 'freezer', 'nevera'] },
  { shape: 'microondas', words: ['microondas', 'microwave', 'horno', 'oven'] },
  { shape: 'lavarropas', words: ['lavarropas', 'washing', 'lavadora'] },
  { shape: 'caja_fuerte', words: ['caja fuerte', 'safe'] },
  // muebles / hogar
  { shape: 'cama', words: ['cama', 'bed', 'litera'] },
  { shape: 'sofa', words: ['sofa', 'couch', 'sillon', 'chaise'] },
  { shape: 'mesa', words: ['mesa', 'table', 'escritorio', 'desk', 'tablero', 'mesita'] },
  { shape: 'silla', words: ['silla', 'chair', 'asiento', 'taburete', 'banqueta'] },
  { shape: 'lampara', words: ['lampara', 'lamp', 'aplique', 'lustre', 'lampara de pie'] },
  { shape: 'velador', words: ['velador', 'lamparita'] },
  { shape: 'estante', words: ['estante', 'shelf', 'repisa', 'librero', 'biblioteca', 'alacena'] },
  { shape: 'escalera', words: ['escalera', 'stairs', 'escalon', 'staircase'] },
  // arquitectura / exterior
  { shape: 'puente', words: ['puente', 'bridge'] },
  { shape: 'arco', words: ['arco', 'arch'] },
  { shape: 'muro', words: ['muro', 'pared', 'wall', 'paredon'] },
  { shape: 'puerta', words: ['puerta', 'door', 'porton', 'portal'] },
  { shape: 'ventana', words: ['ventana', 'window', 'vidriera'] },
  { shape: 'columna', words: ['columna', 'column', 'pilar', 'post', 'poste'] },
  { shape: 'casa', words: ['casa', 'house', 'hogar', 'vivienda', 'cottage'] },
  { shape: 'cabaña', words: ['cabana', 'cabin', 'rancho'] },
  { shape: 'castillo', words: ['castillo', 'castle', 'palacio'] },
  { shape: 'montana', words: ['montana', 'hill', 'cerro'] },
  { shape: 'volcan', words: ['volcan', 'volcano'] },
  { shape: 'isla', words: ['isla', 'island'] },
  // vehículos
  { shape: 'barco', words: ['barco', 'boat', 'buque', 'velero', 'ship', 'canoa'] },
  { shape: 'avion', words: ['avion', 'airplane', 'aeroplano', 'plane', 'helicoptero', 'jet'] },
  { shape: 'cohete', words: ['cohete', 'rocket', 'nave espacial'] },
  // escritura / objetos de escritorio
  { shape: 'lapiz', words: ['lapiz', 'pencil', 'crayon'] },
  { shape: 'lapicera', words: ['lapicera', 'birome', 'pluma', 'boligrafo'] },
  { shape: 'libro', words: ['libro', 'book', 'cuaderno', 'notebook'] },
  // armas / fantasia
  { shape: 'espada', words: ['espada', 'sable', 'katana', 'sword', 'daga', 'puñal', 'cuchillo'] },
  { shape: 'escudo', words: ['escudo', 'shield', 'broquel', 'emblema'] },
  { shape: 'corazon', words: ['corazon', 'heart', 'amor'] },
  { shape: 'estrella', words: ['estrella', 'star', 'asterisco'] },
  { shape: 'cruz', words: ['cruz', 'cross', 'crucifijo'] },
  { shape: 'flecha', words: ['flecha', 'arrow', 'saeta'] },
  { shape: 'huevo', words: ['huevo', 'egg'] },
  { shape: 'cometa', words: ['cometa', 'kite'] },
  { shape: 'paraguas', words: ['paraguas', 'umbrella'] },
  { shape: 'globo', words: ['globo', 'balloon'] },
  // naturaleza
  { shape: 'sol', words: ['sol', 'sun'] },
  { shape: 'luna', words: ['luna', 'moon', 'satelite', 'satellite'] },
  { shape: 'nube', words: ['nube', 'cloud'] },
  { shape: 'arbol', words: ['arbol', 'tree', 'roble', 'arbolito'] },
  { shape: 'pino', words: ['pino', 'pine tree'] },
  { shape: 'arbusto', words: ['arbusto', 'planta', 'plant', 'bonsai'] },
  { shape: 'cactus', words: ['cactus', 'suculenta'] },
  // animales
  { shape: 'pez', words: ['pez', 'fish', 'pescado', 'salmon'] },
  { shape: 'mariposa', words: ['mariposa', 'butterfly'] },
  { shape: 'sirena', words: ['sirena', 'mermaid'] },
  { shape: 'delfin', words: ['delfin', 'dolphin'] },
  { shape: 'ballena', words: ['ballena', 'whale'] },
  { shape: 'tiburon', words: ['tiburon', 'shark'] },
  { shape: 'pulpo', words: ['pulpo', 'octopus'] },
  { shape: 'medusa', words: ['medusa', 'jellyfish'] },
  { shape: 'caracol', words: ['caracol', 'snail'] },
  { shape: 'gato', words: ['gato', 'cat', 'minino', 'michi', 'felino'] },
  { shape: 'gatito', words: ['gatito', 'kitten'] },
  { shape: 'perro', words: ['perro', 'dog', 'perrito', 'can'] },
  { shape: 'cachorro', words: ['cachorro', 'puppy', 'perrito'] },
  { shape: 'dinosaurio', words: ['dinosaurio', 'dino', 'rex', 'braquiosaurio', 'triceratops'] },
  { shape: 'fantasma', words: ['fantasma', 'ghost', 'boo'] },
  // personas (al final: "soldado" etc. caen acá por keyword 'persona' abajo)
  { shape: 'robot', words: ['robot', 'androide'] },
  { shape: 'alien', words: ['alien', 'extraterrestre', 'marciano', 'ufo'] },
  {
    shape: 'persona',
    words: [
      'persona',
      'humano',
      'human',
      'figure',
      'figura',
      'muneco',
      'muñeco',
      'vikingo',
      'soldado',
      'ninja',
      'superheroe',
      'superman',
      'guerrero',
      'caballero',
      'princesa',
      'principe',
      'reina',
      'rey',
      'doctor',
      'medico',
      'enfermera',
      'enfermero',
      'bombero',
      'policia',
      'oficial',
      'chef',
      'cocinero',
      'panadero',
      'programador',
      'developer',
      'ingeniero',
      'cientifico',
      'detective',
      'boxeador',
      'luchador',
      'surfista',
      'bailarin',
      'maestro',
      'profesor',
      'abogado',
      'juez',
      'militar',
      'marinero',
      'piloto',
      'capitan',
      'guardia',
      'granjero',
      'pescador',
      'cazador',
      'espia',
      'agente',
      'alumno',
      'estudiante',
      'entrenador',
      'arbitro',
      'periodista',
      'fotografo',
      'artista',
      'musico',
      'cantante',
      'actor',
      'vendedor',
      'mesero',
      'mesera',
      'cajero',
      'jardinero',
      'albañil',
      'carpintero',
      'mecanico',
      'electricista',
      'plomero',
      'pastelero',
      'carnicero',
      'pescadero',
      'verdulero',
      'florista',
      'barbero',
      'peluquero',
      'masajista',
      'yoga',
      'meditador',
    ],
  },
  // vehículos
  {
    shape: 'auto',
    words: [
      'auto',
      'carro',
      'coche',
      'car',
      'vehiculo',
      'camioneta',
      'suv',
      'camion',
      'truck',
      'taxi',
      'moto',
      'motocicleta',
      'scooter',
      'cuatriciclo',
      'tractor',
      'bulldozer',
    ],
  },
  { shape: 'bicicleta', words: ['bicicleta', 'bike', 'bici', 'cycling', 'monociclo'] },
  { shape: 'submarino', words: ['submarino', 'submarine', 'sumergible'] },
  { shape: 'yate', words: ['yate', 'yacht'] },
  // electrónica
  { shape: 'television', words: ['television', 'tele', 'tv', 'monitor', 'pantalla', 'televisor'] },
  { shape: 'laptop', words: ['laptop', 'computadora', 'pc', 'portatil'] },
  { shape: 'teclado', words: ['teclado', 'keyboard'] },
  { shape: 'parlante', words: ['parlante', 'bocina', 'speaker', 'altavoz'] },
  { shape: 'microfono', words: ['microfono', 'microphone', 'mic'] },
  { shape: 'camara', words: ['camara', 'camera', 'fotografia', 'fotocamera', 'filmadora'] },
  { shape: 'drone', words: ['drone', 'quadcopter', 'dron', 'uav'] },
  {
    shape: 'auriculares',
    words: ['auriculares', 'headphones', 'auricular', 'headset', 'audifonos'],
  },
  // arquitectura / objetos extra
  {
    shape: 'edificio',
    words: ['edificio', 'building', 'rascacielos', 'skyscraper', 'torre', 'tower'],
  },
  { shape: 'faro', words: ['faro', 'lighthouse', 'baliza'] },
  { shape: 'molino', words: ['molino', 'windmill', 'aspa'] },
  { shape: 'carpa', words: ['carpa', 'tent', 'tienda de campana', 'camping'] },
  { shape: 'iglu', words: ['iglu', 'igloo'] },
  { shape: 'campana', words: ['campana', 'bell', 'campanilla'] },
  { shape: 'martillo', words: ['martillo', 'hammer'] },
  { shape: 'hueso', words: ['hueso', 'bone'] },
  { shape: 'calavera', words: ['calavera', 'skull', 'craneo'] },
  // animales extra
  {
    shape: 'pajaro',
    words: [
      'pajaro',
      'bird',
      'paloma',
      'dove',
      'gorrion',
      'sparrow',
      'aguila',
      'eagle',
      'halcon',
      'hawk',
      'buho',
      'lechuza',
      'owl',
      'loro',
      'parrot',
      'tucan',
      'flamenco',
      'cisne',
      'swan',
      'pato',
      'duck',
      'ganso',
      'goose',
      'gallina',
      'chicken',
      'pollo',
      'pavo',
      'codorniz',
    ],
  },
  { shape: 'conejo', words: ['conejo', 'rabbit', 'liebre', 'bunny', 'conejito'] },
  { shape: 'oso', words: ['oso', 'bear', 'osito', 'panda'] },
  { shape: 'elefante', words: ['elefante', 'elephant'] },
  { shape: 'jirafa', words: ['jirafa', 'giraffe'] },
  {
    shape: 'caballo',
    words: ['caballo', 'horse', 'yegua', 'cebra', 'zebra', 'burro', 'donkey', 'mula', 'pony'],
  },
  { shape: 'unicornio', words: ['unicornio', 'unicorn'] },
  {
    shape: 'mono',
    words: ['mono', 'monkey', 'gorila', 'gorilla', 'chimpance', 'orangutan', 'changuito'],
  },
  { shape: 'foca', words: ['foca', 'seal', 'morsa', 'walrus', 'leon marino'] },
  { shape: 'pinguino', words: ['pinguino', 'penguin'] },
  { shape: 'lagarto', words: ['lagarto', 'lizard', 'iguana', 'camaleon', 'chameleon', 'gecko'] },
  { shape: 'rana', words: ['rana', 'frog', 'sapo', 'toad'] },
  { shape: 'tortuga', words: ['tortuga', 'turtle'] },
  { shape: 'serpiente', words: ['serpiente', 'snake', 'culebra', 'vibora', 'boa'] },
  { shape: 'hormiga', words: ['hormiga', 'ant'] },
  { shape: 'abeja', words: ['abeja', 'bee', 'avispa', 'wasp', 'luciernaga'] },
  { shape: 'arana', words: ['arana', 'spider', 'tarantula'] },
  { shape: 'escarabajo', words: ['escarabajo', 'beetle', 'mariquita', 'ladybug', 'coccinela'] },
  { shape: 'libelula', words: ['libelula', 'dragonfly'] },
  {
    shape: 'vaca',
    words: [
      'vaca',
      'cow',
      'toro',
      'bull',
      'cerdo',
      'pig',
      'oveja',
      'sheep',
      'cabra',
      'goat',
      'cordero',
      'chancho',
    ],
  },
  // fantasía extra
  { shape: 'dragon', words: ['dragon'] },
  { shape: 'angel', words: ['angel', 'angelito'] },
  { shape: 'hada', words: ['hada', 'fairy', 'hadas'] },
  { shape: 'duende', words: ['duende'] },
  { shape: 'gnomo', words: ['gnomo', 'gnome'] },
  { shape: 'enano', words: ['enano', 'dwarf'] },
  { shape: 'vampiro', words: ['vampiro', 'vampire', 'dracula'] },
  { shape: 'zombi', words: ['zombi', 'zombie', 'muerto viviente'] },
  { shape: 'momia', words: ['momia', 'mummy'] },
  { shape: 'pirata', words: ['pirata', 'pirate', 'corsario'] },
  { shape: 'mago', words: ['mago', 'wizard', 'hechicero'] },
  { shape: 'bruja', words: ['bruja', 'witch', 'sorceress'] },
  { shape: 'brujo', words: ['brujo', 'warlock'] },
  { shape: 'astronauta', words: ['astronauta', 'astronaut', 'cosmonauta'] },
  { shape: 'esqueleto', words: ['esqueleto', 'skeleton'] },
  // formas / genéricos (antes que frutas/flores: "caja naranja" = caja color naranja)
  {
    shape: 'caja',
    words: [
      'caja',
      'box',
      'cubo',
      'cube',
      'cajon',
      'cofre',
      'baul',
      'maletin',
      'portafolio',
      'mochila',
      'bolso',
      'cartera',
      'monedero',
    ],
  },
  {
    shape: 'esfera',
    words: ['esfera', 'sphere', 'pelota', 'ball', 'bola', 'globo terrique', 'canica', 'billare'],
  },
  {
    shape: 'cilindro',
    words: ['cilindro', 'cylinder', 'caño', 'cano', 'barril', 'tambor', 'carrete'],
  },
  { shape: 'cono', words: ['cono', 'cone', 'conito', 'embudo', 'cono de transito'] },
  { shape: 'toro', words: ['torus', 'dona', 'donut', 'rosca', 'argolla de neumatico'] },
  { shape: 'piramide', words: ['piramide', 'pyramid'] },
  { shape: 'tubo', words: ['tubo', 'pipe', 'cañeria', 'tuberia', 'honda', 'manguera', 'cable'] },
  { shape: 'sombrero', words: ['sombrero', 'hat', 'gorra', 'boina'] },
  { shape: 'casco', words: ['casco', 'helmet'] },
  // frutas / flores al final: solo matchean si nada más reconoció la forma
  { shape: 'flor', words: ['flor', 'flower', 'margarita', 'jazmin', 'lirio', 'rosa', 'rosas'] },
  { shape: 'manzana', words: ['manzana', 'apple', 'manzanita'] },
  { shape: 'pera', words: ['pera', 'pear'] },
  { shape: 'uva', words: ['uva', 'uvas', 'grape', 'racimo'] },
  { shape: 'platano', words: ['platano', 'banana'] },
  { shape: 'naranja', words: ['naranja', 'naranjas', 'orange', 'naranjita'] },
];

// Engranaje: keyword propia → spec verificada del preset original.
const GEAR_WORDS = ['engranaje', 'gear', 'rueda dentada', 'pinon', 'piñon', 'engranar', 'cog'];

// ---------- API ----------

/**
 * Compila un prompt en lenguaje natural a un script byebut-sculpt-Pipe.
 * Devuelve null si no reconoce ninguna forma.
 */
export function compileSculptSpec(prompt: string): CompiledSculptSpec | null {
  const text = stripAccents(prompt.trim());
  if (!text) return null;

  const sizeMm = extractSizeMm(text);
  const embeddedText = extractText(text);

  const gearHit = GEAR_WORDS.some((w) => text.includes(stripAccents(w)));
  const match = gearHit ? { shape: 'engranaje', word: 'engranaje' } : matchShape(text);
  if (!match) return null;

  const shapeWord = match.word;
  const finish = parseFinish(text, shapeWord, match.shape);

  let geometry: string;
  if (match.shape === 'engranaje') {
    geometry = `gear(teeth=24, module=1.67, height=10, pressure_angle=20)`;
  } else {
    const builder = BUILDERS[match.shape] ?? SMALL_BUILDERS[match.shape];
    if (!builder) return null;
    try {
      geometry = builder(sizeMm, embeddedText);
    } catch {
      return null;
    }
  }

  const spec = `units("mm")\n${geometry}\n  | ${matExpr(finish)}`;
  return { spec, shape: match.shape, sizeMm };
}

function matchShape(text: string): { shape: string; word: string } | null {
  for (const entry of KEYWORDS) {
    for (const w of entry.words) {
      const needle = stripAccents(w.trim());
      if (!needle) continue;
      const re = needle.includes(' ')
        ? new RegExp(needle.replace(/\s+/g, '\\s+'), 'i')
        : new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(text)) return { shape: entry.shape, word: needle };
    }
  }
  return null;
}
