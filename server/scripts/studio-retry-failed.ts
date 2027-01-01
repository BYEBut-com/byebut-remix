/**
 * Studio Master Flow — Retry de items fallidos
 * Reintenta las imágenes y videos que fallaron por socket errors.
 */

import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const SIDECAR_KEY =
  process.env.SIDECAR_API_KEY || '518b0f82c152455217a54c3522f4defd5b58ff10a55d9e6f85746783aefda4de';
const MEDIA_SIDECAR = 'http://127.0.0.1:8083';
const OUTPUT_DIR = path.join(__dirname, '../../generated-output');

const FAILED_IMAGES = [
  'Interfaz de app de turnos para peluqueria con calendario visual, colores vibrantes, reserva de turnos intuitiva',
];

const FAILED_VIDEOS = [
  'Presentacion de ByeBut Studio: prompt a blueprint a codigo a verificacion a deploy one-click en 15 segundos',
];

function curlPost(url: string, body: any): any {
  const bodyStr = JSON.stringify(body);
  const tmpFile = path.join(process.cwd(), 'temp-request.json');
  const outFile = path.join(process.cwd(), 'temp-response.json');
  fs.writeFileSync(tmpFile, bodyStr);

  const result = spawnSync(
    'curl',
    [
      '-s',
      '-X',
      'POST',
      url,
      '-H',
      'Content-Type: application/json',
      '-H',
      `X-Sidecar-Key: ${SIDECAR_KEY}`,
      '--data-binary',
      '@temp-request.json',
      '--max-time',
      '120',
      '-o',
      'temp-response.json',
    ],
    { cwd: process.cwd(), encoding: 'utf-8' }
  );

  try {
    fs.unlinkSync(tmpFile);
  } catch {}

  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`curl exit ${result.status}: ${result.stderr}`);

  const output = fs.readFileSync(outFile, 'utf-8');
  fs.unlinkSync(outFile);
  return JSON.parse(output);
}

async function generateImage(prompt: string, filename: string): Promise<any> {
  const data = curlPost(`${MEDIA_SIDECAR}/api/v1/media/generate-image`, {
    prompt,
    width: 1024,
    height: 1024,
  });
  const dir = path.join(OUTPUT_DIR, 'images');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${filename}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  return data;
}

async function generateVideo(prompt: string, filename: string): Promise<any> {
  const data = curlPost(`${MEDIA_SIDECAR}/api/v1/media/generate-video`, {
    prompt,
    duration: 5,
    resolution: '720p',
  });
  const dir = path.join(OUTPUT_DIR, 'videos');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${filename}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  return data;
}

async function main() {
  console.log('=== STUDIO RETRY: Items fallidos ===\n');

  // Retry images
  console.log('--- Retrying Images ---');
  for (let i = 0; i < FAILED_IMAGES.length; i++) {
    const prompt = FAILED_IMAGES[i];
    console.log(`\nRetrying Image ${i + 1}/${FAILED_IMAGES.length}: ${prompt.substring(0, 60)}...`);
    try {
      const result = await generateImage(prompt, `retry-image-${i + 1}`);
      console.log(`✅ Image OK: ${result.id}`);
    } catch (err: any) {
      console.log(`❌ Image failed: ${err.message}`);
    }
  }

  // Retry videos
  console.log('\n--- Retrying Videos ---');
  for (let i = 0; i < FAILED_VIDEOS.length; i++) {
    const prompt = FAILED_VIDEOS[i];
    console.log(`\nRetrying Video ${i + 1}/${FAILED_VIDEOS.length}: ${prompt.substring(0, 60)}...`);
    try {
      const result = await generateVideo(prompt, `retry-video-${i + 1}`);
      console.log(`✅ Video OK: ${result.id}`);
    } catch (err: any) {
      console.log(`❌ Video failed: ${err.message}`);
    }
  }

  console.log('\n=== RETRY COMPLETE ===');
}

main().catch(console.error);
