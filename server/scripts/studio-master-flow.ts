/**
 * Studio Master Flow — Ejecuta todas las verticales
 * 3 apps full-stack, 10 imágenes, 5 videos, 5 modelos 3D
 */

import { interpretPrompt } from '../services/promptInterpreter.js';
import { GeneratorEngine } from '../services/generatorEngine.js';
import { logger } from '../services/logger.js';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = join(process.cwd(), '..', 'generated-output');

// Prompts para las 3 apps full-stack
const APPS = [
  {
    name: 'Family Dashboard',
    prompt:
      'Dashboard familiar que unifique screen time, XP, ByeTokens y huella de carbono. Auth para padres, gráficos de tendencia, exportar reportes PDF, búsqueda de actividad histórica.',
    domain: 'family',
  },
  {
    name: 'School Management',
    prompt:
      'Sistema de gestión escolar con registro de estudiantes, calificaciones, asistencia, comunicación con padres, reportes automáticos y portal de tareas.',
    domain: 'school',
  },
  {
    name: 'Healthcare Portal',
    prompt:
      'Portal de salud con reservas de turnos médicos, historial de pacientes, prescripciones digitales, telemedicina y recordatorios de medicación.',
    domain: 'healthcare',
  },
];

// Prompts para las 10 imágenes
const IMAGES = [
  'Dashboard futurista mostrando árbol digital de huella de carbono familiar con gráficos circulares de consumo energético por dispositivo',
  'Interfaz de app de turnos para peluquería con calendario visual, colores vibrantes y estilo glassmorphism',
  'Panel de control de screen time familiar con gráficos de barras, colores verde/rojo y alertas visuales',
  'Sistema de gestión escolar con dashboard de estudiantes, calificaciones en tiempo real y reportes visuales',
  'Portal de salud con interfaz médica limpia, reserva de turnos intuitiva y historial de pacientes',
  'Landing page de ByeBut Studio con diseño premium, gradientes violeta/emerald y CTAs llamativos',
  'Mockup de app móvil de wallet crypto con balance, transacciones y gráfico de precios',
  'Dashboard de analytics empresarial con métricas en tiempo real, heatmaps y predicciones',
  'Interfaz de gamificación con XP, badges, leaderboard y desafíos visuales',
  'Portal de ESG con medidores de carbono, certificaciones y reportes de sostenibilidad',
];

// Prompts para los 5 videos
const VIDEOS = [
  'Onboarding gamificado de 30 segundos: logo ByeBut animado, avatar explicando 6 verticales, transiciones fluidas, XP popping up, CTA final',
  'Demo de app de turnos: usuario reserva turno, recibe confirmación, panel del dueño muestra agenda del día',
  'Tour del dashboard familiar: screen time, XP, ByeTokens, huella de carbono con animaciones de datos',
  'Presentación de ByeBut Studio: prompt → blueprint → código → verificación → deploy en timelapse',
  'Anuncio de vertical Healthcare: telemedicina, recetas digitales, recordatorios con estilo cinematográfico',
];

// Modelos 3D usando primitivas del kernel3d
const MODELS_3D = [
  {
    name: 'avatar-base',
    primitive: { type: 'cylinder', radius: 0.3, height: 1.8, segments: 32 },
    format: 'glb',
    description: 'Avatar humanoide base (cilindro como placeholder)',
  },
  {
    name: 'smart-tv',
    primitive: { type: 'box3d', width: 1.2, depth: 0.1, height: 0.7 },
    format: 'glb',
    description: 'Smart TV (box como placeholder)',
  },
  {
    name: 'solar-panel',
    primitive: { type: 'box3d', width: 1.0, depth: 0.05, height: 1.6 },
    format: 'glb',
    description: 'Panel solar (box como placeholder)',
  },
  {
    name: 'game-character',
    primitive: { type: 'sphere', radius: 0.5, stacks: 16, slices: 32 },
    format: 'glb',
    description: 'Personaje gamificado (esfera como placeholder)',
  },
  {
    name: 'smart-building',
    primitive: { type: 'box3d', width: 10, depth: 10, height: 30 },
    format: 'glb',
    description: 'Edificio inteligente (box alto como placeholder)',
  },
];

async function generateApp(app: (typeof APPS)[0]) {
  console.log(`\n=== Generating App: ${app.name} ===`);

  try {
    const interpretation = await interpretPrompt(app.prompt, {
      region: 'latam',
      style: 'premium',
    });

    console.log(`✅ Interpret: ${interpretation.blueprint.name}`);
    console.log(
      `   Pages: ${interpretation.blueprint.pages.length}, Endpoints: ${interpretation.blueprint.endpoints.length}`
    );

    const files = await GeneratorEngine.generateFromBlueprint(interpretation.blueprint);
    console.log(`✅ Generate: ${files.size} files`);

    // Guardar en directorio
    const appDir = join(OUTPUT_DIR, 'apps', app.name.toLowerCase().replace(/\s+/g, '-'));
    mkdirSync(appDir, { recursive: true });

    files.forEach((content, path) => {
      const filePath = join(appDir, path);
      mkdirSync(join(filePath, '..'), { recursive: true });
      writeFileSync(filePath, content);
    });

    console.log(`✅ Saved to: ${appDir}`);
    return { success: true, app, files: files.size };
  } catch (error) {
    console.error(`❌ Failed:`, error);
    return { success: false, app, error };
  }
}

const SIDECAR_KEY =
  process.env.SIDECAR_API_KEY || '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const MEDIA_SIDECAR_URL = 'http://127.0.0.1:8083';

async function generateImage(prompt: string, index: number) {
  console.log(`\n=== Generating Image ${index + 1}/10 ===`);
  console.log(`Prompt: ${prompt.substring(0, 80)}...`);

  try {
    const response = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/media/generate-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
      },
      body: JSON.stringify({
        prompt,
        width: 1920,
        height: 1080,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }

    const data = await response.json();
    console.log(`✅ Image generated: ${JSON.stringify(data).substring(0, 100)}...`);
    return { success: true, prompt, data };
  } catch (error) {
    console.error(`❌ Image failed:`, error);
    return { success: false, prompt, error };
  }
}

async function generateVideo(prompt: string, index: number) {
  console.log(`\n=== Generating Video ${index + 1}/5 ===`);
  console.log(`Prompt: ${prompt.substring(0, 80)}...`);

  try {
    const response = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/media/generate-video`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
      },
      body: JSON.stringify({
        prompt,
        duration: 30,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }

    const data = await response.json();
    console.log(`✅ Video generated: ${JSON.stringify(data).substring(0, 100)}...`);
    return { success: true, prompt, data };
  } catch (error) {
    console.error(`❌ Video failed:`, error);
    return { success: false, prompt, error };
  }
}

async function generateModel3D(model: (typeof MODELS_3D)[0]) {
  console.log(`\n=== Generating 3D Model: ${model.name} ===`);
  console.log(`Primitive: ${JSON.stringify(model.primitive).substring(0, 80)}...`);

  try {
    const response = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/media/kernel3d/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
      },
      body: JSON.stringify({
        name: model.name,
        primitive: model.primitive,
        format: model.format,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }

    const data = await response.json();
    console.log(`✅ 3D Model generated: ${JSON.stringify(data).substring(0, 150)}...`);
    return { success: true, model, data };
  } catch (error) {
    console.error(`❌ 3D Model failed:`, error);
    return { success: false, model, error };
  }
}

async function main() {
  console.log('=== STUDIO MASTER FLOW ===\n');
  console.log(`Output directory: ${OUTPUT_DIR}`);
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const results = {
    apps: [] as any[],
    images: [] as any[],
    videos: [] as any[],
    models3d: [] as any[],
  };

  // 1. Generate 3 full-stack apps
  console.log('\n--- PHASE 1: Full-Stack Apps ---');
  for (const app of APPS) {
    const result = await generateApp(app);
    results.apps.push(result);
  }

  // 2. Generate 10 images
  console.log('\n--- PHASE 2: Images ---');
  for (let i = 0; i < IMAGES.length; i++) {
    const result = await generateImage(IMAGES[i], i);
    results.images.push(result);
  }

  // 3. Generate 5 videos
  console.log('\n--- PHASE 3: Videos ---');
  for (let i = 0; i < VIDEOS.length; i++) {
    const result = await generateVideo(VIDEOS[i], i);
    results.videos.push(result);
  }

  // 4. Generate 5 3D models
  console.log('\n--- PHASE 4: 3D Models ---');
  for (const model of MODELS_3D) {
    const result = await generateModel3D(model);
    results.models3d.push(result);
  }

  // Summary
  console.log('\n=== SUMMARY ===');
  console.log(`Apps: ${results.apps.filter((r) => r.success).length}/${APPS.length}`);
  console.log(`Images: ${results.images.filter((r) => r.success).length}/${IMAGES.length}`);
  console.log(`Videos: ${results.videos.filter((r) => r.success).length}/${VIDEOS.length}`);
  console.log(`3D Models: ${results.models3d.filter((r) => r.success).length}/${MODELS_3D.length}`);

  // Save results
  const resultsPath = join(OUTPUT_DIR, 'results.json');
  writeFileSync(resultsPath, JSON.stringify(results, null, 2));
  console.log(`\nResults saved to: ${resultsPath}`);
}

main().catch(console.error);
