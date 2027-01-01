/**
 * Studio Master Flow v2 — Generación real con Pollinations.ai + ffmpeg
 *
 * - Imágenes: Pollinations.ai (Stable Diffusion, gratis)
 * - Videos: Secuencia de frames Pollinations.ai → ffmpeg MP4
 * - 3D: kernel3d (primitivas paramétricas)
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const OUTPUT_DIR = path.join(__dirname, '../../generated-output-v2');
const SIDECAR_KEY =
  process.env.SIDECAR_API_KEY || '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const KERNEL3D_URL = 'http://127.0.0.1:8083/api/v1/media/kernel3d/generate';

// ============================================================
// PROMPTS
// ============================================================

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

const IMAGES = [
  'Futuristic family dashboard UI showing carbon footprint tree with circular charts, dark theme, neon accents, professional SaaS design',
  'Barbershop appointment booking app interface with visual calendar, vibrant colors, intuitive slot selection, mobile app mockup',
  'Family screen time control panel with bar charts, green/red zones, parental dashboard, modern UI design',
  'School management system dashboard with student grades, attendance tracking, teacher portal, clean educational interface',
  'Healthcare patient portal with medical records, appointment booking, prescription view, clean clinical UI',
  'Premium landing page for AI app generator studio, gradient violet/emerald, modern typography, CTA buttons',
  'Mobile crypto wallet app mockup showing balance, transaction history, price charts, dark fintech design',
  'Enterprise analytics dashboard with real-time metrics, heatmaps, prediction charts, data visualization',
  'Gamification interface with XP progress bars, achievement badges, leaderboard, colorful game UI elements',
  'ESG sustainability portal with carbon meters, certification badges, environmental reports, green theme',
];

const VIDEOS = [
  {
    name: 'onboarding-gamificado',
    prompts: [
      'Logo animation reveal, ByeBut brand, dark background, glowing particles',
      'Avatar character explaining app features, friendly 3D character, modern style',
      'Six vertical cards appearing: family, school, healthcare, enterprise, government, gaming',
      'XP points popping up animation, gamification elements, confetti',
      'Final CTA screen "Start Building" with gradient background, call to action button',
    ],
    duration: 5,
  },
  {
    name: 'demo-app-turnos',
    prompts: [
      'User opening appointment booking app on smartphone, clean interface',
      'Calendar view showing available time slots, user selecting appointment',
      'Confirmation screen with booking details, success animation',
      'Business owner dashboard showing todays appointments, analytics',
      'End screen with app store download buttons',
    ],
    duration: 5,
  },
  {
    name: 'tour-dashboard-familiar',
    prompts: [
      'Family dashboard overview, screen time metrics, colorful charts',
      'XP and gamification progress bars, child achievements display',
      'ByeTokens wallet balance, transaction history, crypto elements',
      'Carbon footprint tracker with tree visualization, eco metrics',
      'Report export screen, PDF download button, family summary',
    ],
    duration: 5,
  },
  {
    name: 'presentacion-studio',
    prompts: [
      'Prompt input field with natural language text, AI processing animation',
      'Blueprint visualization showing entities, endpoints, pages structure',
      'Code generation screen with Next.js, Express, Rust files appearing',
      'Verification pipeline running typecheck, lint, tests with green checks',
      'Deploy button click, Vercel logo, success confirmation, live URL',
    ],
    duration: 5,
  },
  {
    name: 'anuncio-healthcare',
    prompts: [
      'Telemedicine video call interface, doctor and patient on screen',
      'Digital prescription view, medication list, dosage instructions',
      'Appointment reminder notification, calendar integration',
      'Patient health dashboard with vitals, history charts',
      'Mobile app store showcase, healthcare app icon, download CTA',
    ],
    duration: 5,
  },
];

const MODELS_3D = [
  {
    name: 'avatar-base',
    primitive: { type: 'cylinder', radius: 0.3, height: 1.8, segments: 32 },
    format: 'glb',
    description: 'Avatar humanoide base',
  },
  {
    name: 'smart-tv',
    primitive: { type: 'box3d', width: 1.2, depth: 0.1, height: 0.7 },
    format: 'glb',
    description: 'Smart TV',
  },
  {
    name: 'solar-panel',
    primitive: { type: 'box3d', width: 1.0, depth: 0.05, height: 1.6 },
    format: 'glb',
    description: 'Panel solar',
  },
  {
    name: 'game-character',
    primitive: { type: 'sphere', radius: 0.5, stacks: 16, slices: 32 },
    format: 'glb',
    description: 'Personaje gamificado',
  },
  {
    name: 'smart-building',
    primitive: { type: 'box3d', width: 10, depth: 10, height: 30 },
    format: 'glb',
    description: 'Edificio inteligente',
  },
];

// ============================================================
// HELPERS
// ============================================================

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function generateImagePollinations(
  prompt: string,
  width = 1024,
  height = 1024,
  retries = 3
): Promise<Buffer> {
  const encodedPrompt = encodeURIComponent(prompt);
  const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&nologo=true&seed=${Math.floor(Math.random() * 1000000)}`;

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const response = await fetch(url);
      if (response.status === 402) {
        // Rate limited — wait and retry
        const waitMs = (attempt + 1) * 5000;
        console.log(`  ⏳ Rate limited, waiting ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      if (!response.ok) throw new Error(`Pollinations HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (err) {
      if (attempt === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw new Error('Pollinations rate limit exceeded');
}

async function generateVideoFromFrames(
  framesDir: string,
  outputPath: string,
  fps = 2,
  duration = 5
): Promise<void> {
  // framesDir should contain frame-001.jpg, frame-002.jpg, etc.
  const frameCount = fs.readdirSync(framesDir).filter((f) => f.endsWith('.jpg')).length;
  const totalFrames = Math.ceil(duration * fps);

  // Pad frames to match duration
  const files = fs
    .readdirSync(framesDir)
    .filter((f) => f.endsWith('.jpg'))
    .sort();
  const lastFrame = files[files.length - 1];
  for (let i = files.length; i < totalFrames; i++) {
    fs.copyFileSync(
      path.join(framesDir, lastFrame),
      path.join(framesDir, `frame-${String(i + 1).padStart(3, '0')}.jpg`)
    );
  }

  const cmd = `ffmpeg -y -framerate ${fps} -i "${framesDir}/frame-%03d.jpg" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "${outputPath}"`;
  execSync(cmd, { stdio: 'pipe' });
}

async function generate3DModel(model: any): Promise<any> {
  const response = await fetch(KERNEL3D_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Key': SIDECAR_KEY },
    body: JSON.stringify({
      name: model.name,
      primitive: model.primitive,
      format: model.format,
      tier: 'free',
    }),
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  return response.json();
}

async function generateApp(app: any): Promise<any> {
  // Import and use the existing GeneratorEngine
  const { interpretPrompt } = await import('../services/promptInterpreter');
  const { GeneratorEngine } = await import('../services/generatorEngine');

  const result = await interpretPrompt(app.prompt);
  const blueprint = result.blueprint;
  const files = GeneratorEngine.generateFromBlueprint(blueprint);

  const appDir = path.join(OUTPUT_DIR, 'apps', sanitizeFilename(app.name));
  ensureDir(appDir);

  for (const [filePath, content] of Object.entries(files)) {
    const fullPath = path.join(appDir, filePath);
    ensureDir(path.dirname(fullPath));
    fs.writeFileSync(fullPath, content as string);
  }

  return { name: app.name, files: Object.keys(files).length, dir: appDir };
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  console.log('=== STUDIO MASTER FLOW v2 ===');
  console.log(`Output: ${OUTPUT_DIR}\n`);

  ensureDir(OUTPUT_DIR);

  const results: any = { apps: [], images: [], videos: [], models3d: [] };

  // Phase 1: Apps
  console.log('--- PHASE 1: Full-Stack Apps ---');
  for (const app of APPS) {
    console.log(`\n=== Generating App: ${app.name} ===`);
    try {
      const result = await generateApp(app);
      results.apps.push({ success: true, ...result });
      console.log(`✅ ${result.files} files → ${result.dir}`);
    } catch (err: any) {
      results.apps.push({ success: false, error: err.message });
      console.log(`❌ Failed: ${err.message}`);
    }
  }

  // Phase 2: Images
  console.log('\n--- PHASE 2: Images (Pollinations.ai) ---');
  ensureDir(path.join(OUTPUT_DIR, 'images'));
  for (let i = 0; i < IMAGES.length; i++) {
    const prompt = IMAGES[i];
    console.log(`\n=== Image ${i + 1}/10 ===`);
    console.log(`Prompt: ${prompt.substring(0, 60)}...`);
    try {
      const buffer = await generateImagePollinations(prompt, 1024, 1024);
      const filename = `image-${String(i + 1).padStart(2, '0')}.png`;
      const filePath = path.join(OUTPUT_DIR, 'images', filename);
      fs.writeFileSync(filePath, buffer);
      results.images.push({ success: true, prompt, file: filename, size: buffer.length });
      console.log(`✅ ${filename} (${(buffer.length / 1024).toFixed(1)} KB)`);
      // Delay between requests to avoid rate limiting
      await new Promise((r) => setTimeout(r, 3000));
    } catch (err: any) {
      results.images.push({ success: false, prompt, error: err.message });
      console.log(`❌ Failed: ${err.message}`);
    }
  }

  // Phase 3: Videos
  console.log('\n--- PHASE 3: Videos (Pollinations.ai + ffmpeg) ---');
  ensureDir(path.join(OUTPUT_DIR, 'videos'));
  for (let i = 0; i < VIDEOS.length; i++) {
    const video = VIDEOS[i];
    console.log(`\n=== Video ${i + 1}/5: ${video.name} ===`);
    try {
      const framesDir = path.join(OUTPUT_DIR, 'videos', video.name, 'frames');
      ensureDir(framesDir);

      // Generate frames
      for (let j = 0; j < video.prompts.length; j++) {
        const framePrompt = video.prompts[j];
        console.log(`  Frame ${j + 1}/${video.prompts.length}: ${framePrompt.substring(0, 50)}...`);
        const buffer = await generateImagePollinations(framePrompt, 1280, 720);
        const framePath = path.join(framesDir, `frame-${String(j + 1).padStart(3, '0')}.jpg`);
        fs.writeFileSync(framePath, buffer);
        await new Promise((r) => setTimeout(r, 2000)); // delay between frames
      }

      // Assemble video
      const outputPath = path.join(OUTPUT_DIR, 'videos', `${video.name}.mp4`);
      await generateVideoFromFrames(framesDir, outputPath, 1, video.duration);

      const stats = fs.statSync(outputPath);
      results.videos.push({
        success: true,
        name: video.name,
        file: `${video.name}.mp4`,
        size: stats.size,
      });
      console.log(`✅ ${video.name}.mp4 (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
    } catch (err: any) {
      results.videos.push({ success: false, name: video.name, error: err.message });
      console.log(`❌ Failed: ${err.message}`);
    }
  }

  // Phase 4: 3D Models
  console.log('\n--- PHASE 4: 3D Models (kernel3d) ---');
  ensureDir(path.join(OUTPUT_DIR, 'models-3d'));
  for (const model of MODELS_3D) {
    console.log(`\n=== 3D Model: ${model.name} ===`);
    try {
      const result = await generate3DModel(model);
      const glbPath = path.join(OUTPUT_DIR, 'models-3d', `${model.name}.glb`);
      if (result.download_base64) {
        fs.writeFileSync(glbPath, Buffer.from(result.download_base64, 'base64'));
      }
      const jsonPath = path.join(OUTPUT_DIR, 'models-3d', `${model.name}.json`);
      fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2));
      results.models3d.push({ success: true, name: model.name, file: `${model.name}.glb` });
      console.log(`✅ ${model.name}.glb`);
    } catch (err: any) {
      results.models3d.push({ success: false, name: model.name, error: err.message });
      console.log(`❌ Failed: ${err.message}`);
    }
  }

  // Summary
  console.log('\n=== SUMMARY ===');
  console.log(`Apps: ${results.apps.filter((a: any) => a.success).length}/3`);
  console.log(`Images: ${results.images.filter((i: any) => i.success).length}/10`);
  console.log(`Videos: ${results.videos.filter((v: any) => v.success).length}/5`);
  console.log(`3D Models: ${results.models3d.filter((m: any) => m.success).length}/5`);

  fs.writeFileSync(path.join(OUTPUT_DIR, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\nResults saved to: ${OUTPUT_DIR}/results.json`);
}

main().catch(console.error);
