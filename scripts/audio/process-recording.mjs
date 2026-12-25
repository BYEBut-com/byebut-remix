#!/usr/bin/env node
/**
 * process-recording.mjs — Transcribe WAV recordings via rust-sidecar Whisper.
 *
 * Usage:
 *   node scripts/audio/process-recording.mjs <wav-file> [--chunk-seconds 10] [--out-dir knowledge/audio-transcripts]
 *
 * - Parses 16-bit PCM WAV (mono/stereo, any sample rate — resamples to 16kHz).
 * - Chunks into <= chunkSeconds segments (Whisper truncates at 30s anyway).
 * - POSTs each chunk to :8080/api/v1/speech/transcribe (x-sidecar-key).
 * - Writes <name>.transcript.json (segments with timestamps) and <name>.transcript.md.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const SIDECAR_URL = process.env.SIDECAR_URL || 'http://127.0.0.1:8080';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY;

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? process.argv[i + 1] : fallback;
}

const wavPath = process.argv[2];
if (!wavPath || !existsSync(wavPath)) {
  console.error('Usage: node scripts/audio/process-recording.mjs <wav-file> [--chunk-seconds N] [--out-dir DIR]');
  process.exit(1);
}
if (!SIDECAR_KEY) {
  console.error('SIDECAR_API_KEY env var required');
  process.exit(1);
}

const chunkSeconds = parseFloat(arg('--chunk-seconds', '10'));
const outDir = arg('--out-dir', 'knowledge/audio-transcripts');
mkdirSync(outDir, { recursive: true });

// ─── WAV parsing ────────────────────────────────────────────────────────────
function parseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Not a RIFF/WAVE file');
  }
  let offset = 12;
  let fmt = null;
  let dataOffset = null;
  let dataLen = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: buf.readUInt16LE(offset + 8),
        channels: buf.readUInt16LE(offset + 10),
        sampleRate: buf.readUInt32LE(offset + 12),
        bitsPerSample: buf.readUInt16LE(offset + 22),
      };
    } else if (id === 'data') {
      dataOffset = offset + 8;
      dataLen = size;
    }
    offset += 8 + size + (size % 2);
  }
  if (!fmt || dataOffset === null) throw new Error('Missing fmt/data chunk');
  if (fmt.audioFormat !== 1) throw new Error(`Unsupported WAV format ${fmt.audioFormat} (need PCM)`);
  if (fmt.bitsPerSample !== 16) throw new Error(`Unsupported bit depth ${fmt.bitsPerSample} (need 16)`);
  return { fmt, dataOffset, dataLen };
}

function wavToMono16k(buf, info) {
  const { fmt, dataOffset, dataLen } = info;
  const bytesPerSample = fmt.bitsPerSample / 8;
  const frameSize = bytesPerSample * fmt.channels;
  const numFrames = Math.floor(dataLen / frameSize);
  const mono = new Float32Array(numFrames);
  for (let i = 0; i < numFrames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const idx = dataOffset + i * frameSize + c * bytesPerSample;
      sum += buf.readInt16LE(idx) / 32768;
    }
    mono[i] = sum / fmt.channels;
  }
  // Resample to 16kHz (linear interpolation)
  if (fmt.sampleRate === 16000) return { samples: mono, sampleRate: 16000 };
  const ratio = fmt.sampleRate / 16000;
  const outLen = Math.floor(numFrames / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i * ratio;
    const i0 = Math.floor(src);
    const frac = src - i0;
    const a = mono[i0] ?? 0;
    const b = mono[Math.min(i0 + 1, numFrames - 1)] ?? 0;
    out[i] = a + (b - a) * frac;
  }
  return { samples: out, sampleRate: 16000 };
}

// ─── Transcription ──────────────────────────────────────────────────────────
async function transcribeChunk(samples, sampleRate) {
  // Round to 5 decimals: keeps ~66dB SNR (inaudible for STT) while halving JSON size
  const rounded = Array.from(samples, s => Math.round(s * 100000) / 100000);
  const body = JSON.stringify({ samples: rounded, sample_rate: sampleRate, channels: 1 });
  const res = await signedFetch(`${SIDECAR_URL}/api/v1/speech/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sidecar-key': SIDECAR_KEY },
    body,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  if (!json.success) throw new Error(json.error || 'transcription failed');
  return json.text;
}

// ─── Main ───────────────────────────────────────────────────────────────────
const name = basename(wavPath).replace(/\.wav$/i, '');
const buf = readFileSync(wavPath);
const info = parseWav(buf);
console.log(`[wav] ${name}: ${info.fmt.sampleRate}Hz ${info.fmt.channels}ch ${info.fmt.bitsPerSample}bit, ${(info.dataLen / 1e6).toFixed(1)}MB data`);

const { samples, sampleRate } = wavToMono16k(buf, info);
const totalSeconds = samples.length / sampleRate;
const chunkSamples = Math.floor(chunkSeconds * sampleRate);
const numChunks = Math.ceil(samples.length / chunkSamples);
console.log(`[resample] ${samples.length} samples @ ${sampleRate}Hz = ${totalSeconds.toFixed(1)}s → ${numChunks} chunks of ${chunkSeconds}s`);

const segments = [];
const startedAt = Date.now();
for (let i = 0; i < numChunks; i++) {
  const start = i * chunkSamples;
  const end = Math.min(start + chunkSamples, samples.length);
  const chunk = samples.subarray(start, end);
  const t0 = Date.now();
  try {
    const text = await transcribeChunk(chunk, sampleRate);
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    segments.push({ index: i, start_s: +(start / sampleRate).toFixed(2), end_s: +(end / sampleRate).toFixed(2), text });
    console.log(`[chunk ${i + 1}/${numChunks}] ${elapsed}s → "${text.slice(0, 80)}${text.length > 80 ? '…' : ''}"`);
  } catch (e) {
    console.error(`[chunk ${i + 1}/${numChunks}] FAILED: ${e.message}`);
    segments.push({ index: i, start_s: +(start / sampleRate).toFixed(2), end_s: +(end / sampleRate).toFixed(2), text: '', error: e.message });
  }
}

const transcript = segments.map(s => s.text).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const result = {
  source: name,
  source_file: wavPath,
  sample_rate: sampleRate,
  duration_seconds: +totalSeconds.toFixed(2),
  chunks: numChunks,
  chunk_seconds: chunkSeconds,
  transcribed_at: new Date().toISOString(),
  processing_seconds: +((Date.now() - startedAt) / 1000).toFixed(1),
  segments,
  transcript,
};

const jsonPath = join(outDir, `${name}.transcript.json`);
const mdPath = join(outDir, `${name}.transcript.md`);
writeFileSync(jsonPath, JSON.stringify(result, null, 2));

const md = [
  `# Transcript: ${name}`,
  ``,
  `- **Fuente**: \`${wavPath}\``,
  `- **Duración**: ${totalSeconds.toFixed(1)}s (${Math.floor(totalSeconds / 60)}m ${Math.round(totalSeconds % 60)}s)`,
  `- **Chunks**: ${numChunks} × ${chunkSeconds}s`,
  `- **Transcripto**: ${result.transcribed_at} (${result.processing_seconds}s de proceso)`,
  `- **Chars**: ${transcript.length}`,
  ``,
  `## Transcripción completa`,
  ``,
  transcript || '_(sin texto reconocido)_',
  ``,
  `## Segmentos`,
  ``,
  ...segments.map(s => `**[${s.start_s}s → ${s.end_s}s]** ${s.text || `_(error: ${s.error})_`}`),
].join('\n');
writeFileSync(mdPath, md);

console.log(`\n[done] ${numChunks} chunks en ${result.processing_seconds}s`);
console.log(`[out] ${jsonPath}`);
console.log(`[out] ${mdPath}`);
console.log(`[text] ${transcript.length} chars`);
