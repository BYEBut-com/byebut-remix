/**
 * Studio 3D E2E — Generación secuencial de modelos compuestos + verificación.
 *
 * Prueba cada modelo contra el endpoint kernel3d/generate del media sidecar
 * y verifica: GLB magic bytes, watertight, dimensiones reales en mm,
 * vertex/face counts, latencia. Reporta PASS/FAIL por modelo.
 */

import fs from 'fs';
import path from 'path';

const SIDECAR_KEY =
  process.env.SIDECAR_API_KEY || '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const KERNEL3D_URL = 'http://127.0.0.1:8083/api/v1/media/kernel3d/generate';
const OUTPUT_DIR = path.join(__dirname, '../../generated-output-v2/models-3d');

// ============================================================
// MODELOS COMPUESTOS (unidades: mm)
// ============================================================

const MODELS = [
  {
    name: 'avatar-humanoide',
    description:
      'Avatar humanoide ~1700mm: piernas, torso hollow-box, brazos articulados, cabeza esférica',
    expected_min_height_mm: 1500,
    primitive: {
      type: 'composite',
      parts: [
        // Pelvis/cadera
        {
          name: 'pelvis',
          primitive: { type: 'cylinder', radius: 110, height: 120, segments: 24 },
          translate: [0, 0, 780],
        },
        // Piernas
        {
          name: 'leg_l',
          primitive: { type: 'cylinder', radius: 70, height: 780, segments: 24 },
          translate: [-95, 0, 0],
        },
        {
          name: 'leg_r',
          primitive: { type: 'cylinder', radius: 70, height: 780, segments: 24 },
          translate: [95, 0, 0],
        },
        // Rodillas (esferas en unión pierna-torso)
        {
          name: 'knee_l',
          primitive: { type: 'sphere', radius: 75, stacks: 10, slices: 16 },
          translate: [-95, 0, 800],
        },
        {
          name: 'knee_r',
          primitive: { type: 'sphere', radius: 75, stacks: 10, slices: 16 },
          translate: [95, 0, 800],
        },
        // Torso (hollow box = pecho con volumen)
        {
          name: 'torso',
          primitive: {
            type: 'hollow_box',
            width: 340,
            depth: 210,
            height: 480,
            wall_thickness: 25,
          },
          translate: [0, 0, 900],
        },
        // Hombros
        {
          name: 'shoulder_l',
          primitive: { type: 'sphere', radius: 85, stacks: 10, slices: 16 },
          translate: [-205, 0, 1330],
        },
        {
          name: 'shoulder_r',
          primitive: { type: 'sphere', radius: 85, stacks: 10, slices: 16 },
          translate: [205, 0, 1330],
        },
        // Brazos (cilindros rotados hacia afuera)
        {
          name: 'arm_l',
          primitive: { type: 'cylinder', radius: 48, height: 560, segments: 20 },
          translate: [-250, 0, 1280],
          rotate_deg: [0, 0, 12],
        },
        {
          name: 'arm_r',
          primitive: { type: 'cylinder', radius: 48, height: 560, segments: 20 },
          translate: [250, 0, 1280],
          rotate_deg: [0, 0, -12],
        },
        // Manos (esferas pequeñas al final de brazos)
        {
          name: 'hand_l',
          primitive: { type: 'sphere', radius: 60, stacks: 8, slices: 14 },
          translate: [-300, 0, 1000],
        },
        {
          name: 'hand_r',
          primitive: { type: 'sphere', radius: 60, stacks: 8, slices: 14 },
          translate: [300, 0, 1000],
        },
        // Cuello + cabeza
        {
          name: 'neck',
          primitive: { type: 'cylinder', radius: 55, height: 100, segments: 16 },
          translate: [0, 0, 1390],
        },
        {
          name: 'head',
          primitive: { type: 'sphere', radius: 145, stacks: 14, slices: 22 },
          translate: [0, 0, 1530],
        },
      ],
    },
  },
  {
    name: 'smart-tv-55',
    description: 'Smart TV 55" ~1400×800×250mm: pantalla, bisel, cuello, pie trapezoidal, botones',
    expected_min_height_mm: 600,
    primitive: {
      type: 'composite',
      parts: [
        // Panel principal
        {
          name: 'panel',
          primitive: { type: 'box3d', width: 1400, depth: 70, height: 800 },
          translate: [0, 0, 350],
        },
        // Bisel frontal (marco fino delante)
        {
          name: 'bezel_top',
          primitive: { type: 'box3d', width: 1420, depth: 12, height: 30 },
          translate: [0, -45, 1120],
        },
        {
          name: 'bezel_bottom',
          primitive: { type: 'box3d', width: 1420, depth: 12, height: 30 },
          translate: [0, -45, 340],
        },
        {
          name: 'bezel_left',
          primitive: { type: 'box3d', width: 30, depth: 12, height: 800 },
          translate: [-710, -45, 350],
        },
        {
          name: 'bezel_right',
          primitive: { type: 'box3d', width: 30, depth: 12, height: 800 },
          translate: [710, -45, 350],
        },
        // Pantalla (inset más oscuro/pequeño)
        {
          name: 'screen',
          primitive: { type: 'box3d', width: 1300, depth: 8, height: 720 },
          translate: [0, -52, 390],
        },
        // Cuello del stand
        {
          name: 'neck',
          primitive: { type: 'box3d', width: 120, depth: 100, height: 180 },
          translate: [0, 60, 180],
        },
        // Pie trapezoidal (extruded polygon en planta)
        {
          name: 'foot',
          primitive: {
            type: 'extruded_polygon',
            points: [
              [-300, -150],
              [300, -150],
              [200, 150],
              [-200, 150],
            ],
            height: 25,
          },
          translate: [0, 0, 0],
        },
        // Botones laterales (3 cilindros chicos)
        {
          name: 'btn_power',
          primitive: { type: 'cylinder', radius: 12, height: 8, segments: 12 },
          translate: [650, -80, 700],
          rotate_deg: [90, 0, 0],
        },
        {
          name: 'btn_vol',
          primitive: { type: 'cylinder', radius: 12, height: 8, segments: 12 },
          translate: [650, -80, 660],
          rotate_deg: [90, 0, 0],
        },
        {
          name: 'btn_ch',
          primitive: { type: 'cylinder', radius: 12, height: 8, segments: 12 },
          translate: [650, -80, 620],
          rotate_deg: [90, 0, 0],
        },
      ],
    },
  },
  {
    name: 'solar-panel-2kwh',
    description:
      'Panel solar ~2000×1000×80mm: panel, marco perimetral, 2 patas articuladas, caja de conexión',
    expected_min_height_mm: 40,
    primitive: {
      type: 'composite',
      parts: [
        // Panel principal (lámina fina)
        {
          name: 'panel',
          primitive: { type: 'box3d', width: 2000, depth: 1000, height: 40 },
          translate: [0, 0, 60],
        },
        // Marco perimetral (4 barras)
        {
          name: 'frame_front',
          primitive: { type: 'box3d', width: 2020, depth: 40, height: 60 },
          translate: [0, -500, 60],
        },
        {
          name: 'frame_back',
          primitive: { type: 'box3d', width: 2020, depth: 40, height: 60 },
          translate: [0, 500, 60],
        },
        {
          name: 'frame_left',
          primitive: { type: 'box3d', width: 40, depth: 1000, height: 60 },
          translate: [-1000, 0, 60],
        },
        {
          name: 'frame_right',
          primitive: { type: 'box3d', width: 40, depth: 1000, height: 60 },
          translate: [1000, 0, 60],
        },
        // Celdas solares (grid de boxes finos — 4×2)
        {
          name: 'cell_1',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [-700, -250, 102],
        },
        {
          name: 'cell_2',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [0, -250, 102],
        },
        {
          name: 'cell_3',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [700, -250, 102],
        },
        {
          name: 'cell_4',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [-700, 250, 102],
        },
        {
          name: 'cell_5',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [0, 250, 102],
        },
        {
          name: 'cell_6',
          primitive: { type: 'box3d', width: 450, depth: 400, height: 8 },
          translate: [700, 250, 102],
        },
        // Patas de soporte (2 boxes inclinados)
        {
          name: 'leg_front',
          primitive: { type: 'box3d', width: 80, depth: 80, height: 400 },
          translate: [-600, -350, 0],
          rotate_deg: [25, 0, 0],
        },
        {
          name: 'leg_back',
          primitive: { type: 'box3d', width: 80, depth: 80, height: 400 },
          translate: [-600, 350, 0],
          rotate_deg: [-25, 0, 0],
        },
        {
          name: 'leg_front2',
          primitive: { type: 'box3d', width: 80, depth: 80, height: 400 },
          translate: [600, -350, 0],
          rotate_deg: [25, 0, 0],
        },
        {
          name: 'leg_back2',
          primitive: { type: 'box3d', width: 80, depth: 80, height: 400 },
          translate: [600, 350, 0],
          rotate_deg: [-25, 0, 0],
        },
        // Caja de conexión (junction box)
        {
          name: 'junction',
          primitive: { type: 'box3d', width: 150, depth: 100, height: 60 },
          translate: [800, 0, 105],
        },
      ],
    },
  },
  {
    name: 'game-character-hero',
    description:
      'Personaje heroico estilizado ~450mm: cuerpo cápsula, cabeza con visor, brazos, piernas, detalles',
    expected_min_height_mm: 350,
    primitive: {
      type: 'composite',
      parts: [
        // Botas/piernas
        {
          name: 'boot_l',
          primitive: { type: 'box3d', width: 90, depth: 140, height: 60 },
          translate: [-70, 20, 0],
        },
        {
          name: 'boot_r',
          primitive: { type: 'box3d', width: 90, depth: 140, height: 60 },
          translate: [70, 20, 0],
        },
        {
          name: 'leg_l',
          primitive: { type: 'cylinder', radius: 45, height: 180, segments: 16 },
          translate: [-70, 0, 60],
        },
        {
          name: 'leg_r',
          primitive: { type: 'cylinder', radius: 45, height: 180, segments: 16 },
          translate: [70, 0, 60],
        },
        // Cinturón
        {
          name: 'belt',
          primitive: { type: 'torus', r_major: 90, r_minor: 18, u_seg: 20, v_seg: 8 },
          translate: [0, 0, 240],
          rotate_deg: [90, 0, 0],
        },
        // Torso (cápsula: cilindro + esfera arriba)
        {
          name: 'chest',
          primitive: { type: 'cylinder', radius: 110, height: 160, segments: 20 },
          translate: [0, 0, 250],
        },
        {
          name: 'chest_top',
          primitive: { type: 'sphere', radius: 105, stacks: 10, slices: 18 },
          translate: [0, 0, 410],
        },
        // Brazos (hombro esfera + brazo cilindro + puño)
        {
          name: 'shoulder_l',
          primitive: { type: 'sphere', radius: 55, stacks: 8, slices: 14 },
          translate: [-135, 0, 380],
        },
        {
          name: 'shoulder_r',
          primitive: { type: 'sphere', radius: 55, stacks: 8, slices: 14 },
          translate: [135, 0, 380],
        },
        {
          name: 'arm_l',
          primitive: { type: 'cylinder', radius: 38, height: 150, segments: 14 },
          translate: [-160, 0, 320],
          rotate_deg: [0, 0, 20],
        },
        {
          name: 'arm_r',
          primitive: { type: 'cylinder', radius: 38, height: 150, segments: 14 },
          translate: [160, 0, 320],
          rotate_deg: [0, 0, -20],
        },
        {
          name: 'fist_l',
          primitive: { type: 'sphere', radius: 45, stacks: 8, slices: 12 },
          translate: [-185, 0, 230],
        },
        {
          name: 'fist_r',
          primitive: { type: 'sphere', radius: 45, stacks: 8, slices: 12 },
          translate: [185, 0, 230],
        },
        // Cabeza + visor
        {
          name: 'head',
          primitive: { type: 'sphere', radius: 85, stacks: 12, slices: 20 },
          translate: [0, 0, 490],
        },
        {
          name: 'visor',
          primitive: { type: 'box3d', width: 130, depth: 30, height: 35 },
          translate: [0, -75, 500],
        },
        // Antena/backpack detail
        {
          name: 'antenna',
          primitive: { type: 'cylinder', radius: 8, height: 80, segments: 8 },
          translate: [0, 40, 560],
        },
        {
          name: 'antenna_tip',
          primitive: { type: 'sphere', radius: 15, stacks: 6, slices: 10 },
          translate: [0, 40, 645],
        },
      ],
    },
  },
  {
    name: 'smart-building-tower',
    description: 'Torre inteligente ~30000mm: podio, torre hollow-box, antena, parapeto, entrada',
    expected_min_height_mm: 20000,
    primitive: {
      type: 'composite',
      parts: [
        // Podio/base
        {
          name: 'podium',
          primitive: { type: 'box3d', width: 40000, depth: 40000, height: 2000 },
          translate: [0, 0, 0],
        },
        // Torre principal (hollow box = fachada con hueco)
        {
          name: 'tower',
          primitive: {
            type: 'hollow_box',
            width: 24000,
            depth: 24000,
            height: 26000,
            wall_thickness: 500,
          },
          translate: [0, 0, 2000],
        },
        // Setbacks (2 niveles más pequeños)
        {
          name: 'tier2',
          primitive: {
            type: 'hollow_box',
            width: 16000,
            depth: 16000,
            height: 4000,
            wall_thickness: 400,
          },
          translate: [0, 0, 28000],
        },
        {
          name: 'tier3',
          primitive: {
            type: 'hollow_box',
            width: 8000,
            depth: 8000,
            height: 3000,
            wall_thickness: 300,
          },
          translate: [0, 0, 32000],
        },
        // Antena principal
        {
          name: 'antenna_mast',
          primitive: { type: 'cylinder', radius: 150, height: 8000, segments: 16 },
          translate: [0, 0, 35000],
        },
        {
          name: 'antenna_tip',
          primitive: { type: 'sphere', radius: 400, stacks: 10, slices: 16 },
          translate: [0, 0, 43200],
        },
        // Antenas secundarias
        {
          name: 'antenna2',
          primitive: { type: 'cylinder', radius: 80, height: 4000, segments: 12 },
          translate: [3000, 3000, 35000],
        },
        {
          name: 'antenna3',
          primitive: { type: 'cylinder', radius: 80, height: 5000, segments: 12 },
          translate: [-3000, -3000, 35000],
        },
        // Parapeto roof (4 barras finas)
        {
          name: 'parapet_f',
          primitive: { type: 'box3d', width: 24200, depth: 200, height: 800 },
          translate: [0, -12100, 28000],
        },
        {
          name: 'parapet_b',
          primitive: { type: 'box3d', width: 24200, depth: 200, height: 800 },
          translate: [0, 12100, 28000],
        },
        {
          name: 'parapet_l',
          primitive: { type: 'box3d', width: 200, depth: 24000, height: 800 },
          translate: [-12100, 0, 28000],
        },
        {
          name: 'parapet_r',
          primitive: { type: 'box3d', width: 200, depth: 24000, height: 800 },
          translate: [12100, 0, 28000],
        },
        // Entrada (canopy + 2 columnas)
        {
          name: 'canopy',
          primitive: { type: 'box3d', width: 8000, depth: 4000, height: 400 },
          translate: [0, -14000, 3000],
        },
        {
          name: 'col_l',
          primitive: { type: 'cylinder', radius: 200, height: 3000, segments: 16 },
          translate: [-2500, -13500, 0],
        },
        {
          name: 'col_r',
          primitive: { type: 'cylinder', radius: 200, height: 3000, segments: 16 },
          translate: [2500, -13500, 0],
        },
      ],
    },
  },
];

// ============================================================
// VERIFICACIÓN
// ============================================================

interface ModelResult {
  name: string;
  success: boolean;
  vertices?: number;
  faces?: number;
  watertight?: boolean;
  bbox_mm?: number[];
  bytes?: number;
  latency_us?: number;
  glb_valid?: boolean;
  checks: { name: string; pass: boolean; detail: string }[];
  error?: string;
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

async function generateModel(model: (typeof MODELS)[0]): Promise<ModelResult> {
  const checks: { name: string; pass: boolean; detail: string }[] = [];
  const result: ModelResult = { name: model.name, success: false, checks };

  try {
    const response = await fetch(KERNEL3D_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Key': SIDECAR_KEY },
      body: JSON.stringify({
        name: model.name,
        primitive: model.primitive,
        format: 'glb',
        strict: true,
        color_rgba: [0.3, 0.6, 0.9, 1.0],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`HTTP ${response.status}: ${text.substring(0, 200)}`);
    }

    const data = await response.json();
    result.vertices = data.evaluation?.metrics?.vertex_count;
    result.faces = data.evaluation?.metrics?.face_count;
    result.watertight = data.evaluation?.metrics?.is_watertight;
    result.bbox_mm = data.evaluation?.metrics?.bbox_size_mm;
    result.bytes = data.byte_size;
    result.latency_us = data.evaluation?.latency_us;

    // Verify GLB magic bytes
    if (data.download_base64) {
      const glbBuffer = Buffer.from(data.download_base64, 'base64');
      result.glb_valid = glbBuffer.length > 20 && glbBuffer.slice(0, 4).toString() === 'glTF';
      ensureDir(OUTPUT_DIR);
      fs.writeFileSync(path.join(OUTPUT_DIR, `${model.name}.glb`), glbBuffer);
      fs.writeFileSync(path.join(OUTPUT_DIR, `${model.name}.json`), JSON.stringify(data, null, 2));
    }

    // Checks
    checks.push({
      name: 'endpoint_success',
      pass: data.success === true,
      detail: `success=${data.success}`,
    });
    checks.push({
      name: 'watertight',
      pass: result.watertight === true,
      detail: `open_edges/nm check → watertight=${result.watertight}`,
    });
    checks.push({
      name: 'glb_magic',
      pass: result.glb_valid === true,
      detail: `glTF header = ${result.glb_valid}`,
    });
    checks.push({
      name: 'vertex_count',
      pass: (result.vertices ?? 0) > 100,
      detail: `${result.vertices} verts`,
    });
    checks.push({
      name: 'height_scale',
      pass: (result.bbox_mm?.[2] ?? 0) >= model.expected_min_height_mm,
      detail: `height=${result.bbox_mm?.[2]?.toFixed(0)}mm (min ${model.expected_min_height_mm})`,
    });
    checks.push({
      name: 'latency',
      pass: (result.latency_us ?? Infinity) < 5_000_000,
      detail: `${((result.latency_us ?? 0) / 1000).toFixed(1)}ms`,
    });

    result.success = checks.every((c) => c.pass);
  } catch (err: any) {
    result.error = err.message;
    checks.push({ name: 'request', pass: false, detail: err.message });
  }

  return result;
}

async function main() {
  console.log('=== STUDIO 3D E2E — Modelos compuestos ===\n');
  ensureDir(OUTPUT_DIR);

  const results: ModelResult[] = [];

  for (const model of MODELS) {
    console.log(`\n=== ${model.name} ===`);
    console.log(`  ${model.description}`);
    const result = await generateModel(model);
    results.push(result);

    const status = result.success ? '✅ PASS' : '❌ FAIL';
    console.log(
      `  ${status} | verts=${result.vertices} faces=${result.faces} watertight=${result.watertight} h=${result.bbox_mm?.[2]?.toFixed(0)}mm`
    );
    for (const c of result.checks) {
      console.log(`    ${c.pass ? '✓' : '✗'} ${c.name}: ${c.detail}`);
    }
    if (result.error) console.log(`    error: ${result.error}`);
  }

  // Summary
  const passed = results.filter((r) => r.success).length;
  console.log(`\n=== RESUMEN: ${passed}/${MODELS.length} modelos PASS ===`);

  fs.writeFileSync(path.join(OUTPUT_DIR, 'e2e-results.json'), JSON.stringify(results, null, 2));
  console.log(`Resultados: ${OUTPUT_DIR}/e2e-results.json`);
}

main().catch(console.error);
