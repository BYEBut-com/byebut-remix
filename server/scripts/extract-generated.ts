/**
 * Extrae imágenes, videos y modelos 3D de results.json a archivos reales.
 */

import fs from 'fs';
import path from 'path';

const RESULTS_FILE = path.join(__dirname, '../../generated-output/results.json');
const OUTPUT_DIR = path.join(__dirname, '../../generated-output');

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function saveBase64Image(base64Data: string, filename: string) {
  const dir = path.join(OUTPUT_DIR, 'images');
  ensureDir(dir);
  // Extraer el base64 del data URL
  const base64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(base64, 'base64');
  const filePath = path.join(dir, `${filename}.png`);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

function saveJson(data: any, dir: string, filename: string) {
  ensureDir(dir);
  const filePath = path.join(dir, `${filename}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  return filePath;
}

async function main() {
  console.log('=== EXTRACTING GENERATED CONTENT ===\n');

  const results = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf-8'));

  // Apps
  console.log('--- APPS ---');
  for (const app of results.apps || []) {
    if (app.success) {
      const appDir = path.join(OUTPUT_DIR, 'apps', app.app.name.toLowerCase().replace(/\s+/g, '-'));
      console.log(`✅ ${app.app.name}: ${app.files} files → ${appDir}`);
    }
  }

  // Images
  console.log('\n--- IMAGES ---');
  let imgCount = 0;
  for (const img of results.images || []) {
    if (img.success && img.data?.image_base64) {
      imgCount++;
      const filename = `image-${imgCount.toString().padStart(2, '0')}`;
      const filePath = saveBase64Image(img.data.image_base64, filename);
      console.log(`✅ Image ${imgCount}: ${filename}.png`);
    }
  }

  // Videos
  console.log('\n--- VIDEOS ---');
  let vidCount = 0;
  for (const vid of results.videos || []) {
    if (vid.success) {
      vidCount++;
      const filename = `video-${vidCount.toString().padStart(2, '0')}`;
      const filePath = saveJson(vid.data, path.join(OUTPUT_DIR, 'videos'), filename);
      console.log(`✅ Video ${vidCount}: ${filename}.json`);
    }
  }

  // 3D Models
  console.log('\n--- 3D MODELS ---');
  let modelCount = 0;
  for (const model of results.models3d || []) {
    if (model.success) {
      modelCount++;
      const filename = `model-${modelCount.toString().padStart(2, '0')}-${model.name || 'model'}`;
      const filePath = saveJson(model.data, path.join(OUTPUT_DIR, 'models-3d'), filename);
      console.log(`✅ Model ${modelCount}: ${filename}.json`);
    }
  }

  console.log('\n=== EXTRACTION COMPLETE ===');
  console.log(`\nOutput directory: ${OUTPUT_DIR}`);
}

main().catch(console.error);
