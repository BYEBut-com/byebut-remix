#!/usr/bin/env node
/**
 * gen-debate.mjs — Generador de debates audio propios (NotebookLM Audio
 * Overview, pero local y absorbible).
 *
 * Pipeline:
 *   fuentes (md/txt) → LLM (:8092, protocolo Ollama) → guion JSON
 *   → Piper TTS × 2 voces → WAV por turno → ffmpeg concat → MP3
 *
 * El guion JSON ES el transcript — se puede destilar directo a
 * session_learnings.jsonl sin pasar por Whisper (ventaja vs NotebookLM).
 *
 * Uso:
 *   node scripts/debate/gen-debate.mjs --sources docs/A.md docs/B.md \
 *     --topic "¿Qué le falta a ByeBut para ser producción-grade?" \
 *     --out debates/2026-12-16-gaps
 *
 * Opciones:
 *   --sources <files...>   Archivos fuente (md/txt). Requerido salvo --topic-only.
 *   --topic "..."          Tema del debate (default: derivado de fuentes).
 *   --persona-a "Nombre — postura"  Default: "Atenea — defiende lo que funciona y el potencial"
 *   --persona-b "Nombre — postura"  Default: "Némesis — escéptica, ataca gaps y errores"
 *   --turns N              Cantidad de turnos (default 20, rango 8-40)
 *   --model NAME           Modelo :8092 (default gemini-flash-lite-latest)
 *   --voice-a VOICE        Voz B (default edge: es-UY-ValentinaNeural / piper: es_AR-daniela-high)
 *   --voice-b VOICE        Voz B (default edge: es-UY-MateoNeural / piper: es_ES-davefx-medium)
 *   --tts-engine ENGINE    edge (neural, default) | piper (local)
 *   --llm-url URL          Default http://127.0.0.1:8092
 *   --no-tts               Solo genera script.json + transcript.md
 *   --from-script FILE     Salta el LLM: usa un script.json existente (re-voice)
 *   --live                 Inyecta datos vivos del swarm (/capacity del autonomous-sidecar)
 *   --sidecar-url URL      Default: prueba :9084 y :8084 (blue-green)
 *   --sidecar-key KEY      Default: env SIDECAR_API_KEY o .env del repo
 *   --emit-jsonl           Destila el debate a session_learnings.jsonl (canonical battery)
 *   --extract-actions      Extrae acciones concretas del guion → actions.json + ledger
 *   --pendientes           Además appendiza los items a docs/PENDIENTES.md
 *   --gap-ms N             Silencio entre turnos (default 400)
 *
 * Salidas en --out (default debates/<ts>-<slug>):
 *   script.json       guion estructurado (la fuente de verdad)
 *   transcript.md     legible humano
 *   audio/turno_*.wav un wav por turno
 *   debate.mp3        audio final
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const PIPER_BIN = process.env.BYEBUT_PIPER_BIN || join(ROOT, 'tools/piper/piper/piper.exe');
const PIPER_DATA = join(ROOT, 'tools/piper/piper/espeak-ng-data');
const VOICES_DIR = join(ROOT, 'tools/piper/voices');

// ─── args ────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function argVal(flag, dflt) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : dflt;
}
function argList(flag) {
  const i = args.indexOf(flag);
  if (i < 0) return [];
  const out = [];
  for (let j = i + 1; j < args.length && !args[j].startsWith('--'); j++) out.push(args[j]);
  return out;
}

const SOURCES = argList('--sources').map((f) => resolve(f));
const TOPIC = argVal('--topic', null);
const PERSONA_A = argVal('--persona-a', 'Atenea — defiende lo que funciona, el potencial y el diseño');
const PERSONA_B = argVal('--persona-b', 'Némesis — escéptica implacable: ataca gaps, errores, deuda y riesgos');
const TURNS = Math.max(8, Math.min(40, parseInt(argVal('--turns', '20'), 10) || 20));
const MODEL = argVal('--model', 'gemini-flash-lite-latest');
const LLM_URL = argVal('--llm-url', 'http://127.0.0.1:8092');
const TTS_ENGINE = argVal('--tts-engine', 'edge'); // edge = neural (edge-tts py), piper = local
// Defaults por engine: edge usa voces neurales uruguayas (ritmo natural);
// piper usa las locales (daniela F + davefx M).
const VOICE_A = argVal('--voice-a', TTS_ENGINE === 'edge' ? 'es-UY-ValentinaNeural' : 'es_AR-daniela-high');
// davefx-medium (es_ES): ritmo casi idéntico a daniela-high (5.04s vs 4.89s
// en frase test) — claude-high sonaba 25% más lento/robótico.
const VOICE_B = argVal('--voice-b', TTS_ENGINE === 'edge' ? 'es-UY-MateoNeural' : 'es_ES-davefx-medium');
const FROM_SCRIPT = argVal('--from-script', null);
const LIVE = args.includes('--live');
const SIDECAR_URLS = (argVal('--sidecar-url', 'http://127.0.0.1:9084,http://127.0.0.1:8084')).split(',');
const SIDECAR_KEY = argVal('--sidecar-key', null)
  || process.env.SIDECAR_API_KEY
  || (() => { try { const m = readFileSync(join(ROOT, '.env'), 'utf8').match(/^SIDECAR_API_KEY=(.+)$/m); return m ? m[1].trim() : null; } catch { return null; } })();
const NO_TTS = args.includes('--no-tts');
const EMIT_JSONL = args.includes('--emit-jsonl');
const EXTRACT_ACTIONS = args.includes('--extract-actions');
const TO_PENDIENTES = args.includes('--pendientes');
const GAP_MS = parseInt(argVal('--gap-ms', '400'), 10) || 400;

if (!SOURCES.length && !TOPIC && !args.includes('--from-script')) {
  console.error('Falta --sources, --topic o --from-script. Ver header del script.');
  process.exit(2);
}

// ─── fuentes ─────────────────────────────────────────────────────────
const MAX_SOURCE_CHARS = 60_000; // por archivo — head+tail si excede
function readSource(f) {
  const raw = readFileSync(f, 'utf8');
  const label = basename(f);
  if (raw.length <= MAX_SOURCE_CHARS) return `### ${label}\n${raw}`;
  const head = raw.slice(0, MAX_SOURCE_CHARS * 0.6);
  const tail = raw.slice(-MAX_SOURCE_CHARS * 0.4);
  return `### ${label} (truncado head+tail)\n${head}\n\n[...truncado...]\n\n${tail}`;
}
const sourcesText = SOURCES.map(readSource).join('\n\n---\n\n');

const slug = (TOPIC || SOURCES.map((f) => basename(f)).join('-'))
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'debate';
const OUT_DIR = resolve(argVal('--out', join('debates', `${new Date().toISOString().slice(0, 10)}-${slug}`)));
const AUDIO_DIR = join(OUT_DIR, 'audio');
mkdirSync(AUDIO_DIR, { recursive: true });

// ─── datos vivos del swarm (/capacity) ──────────────────────────────
async function fetchLiveCapacity() {
  for (const base of SIDECAR_URLS) {
    try {
      const res = await signedFetch(`${base}/api/v1/subagents/capacity`, {
        headers: SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {},
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const j = await res.json();
      const agents = Array.isArray(j.agents) ? j.agents : [];
      if (!agents.length) continue;
      const scored = agents
        .filter((a) => (a.executions ?? a.total ?? 0) > 0 || (a.capacity_pct_attributable ?? a.capacity_pct) != null)
        .sort((a, b) => (a.capacity_pct_attributable ?? 999) - (b.capacity_pct_attributable ?? 999));
      const worst = scored.slice(0, 12);
      const best = scored.slice(-5).reverse();
      const fmt = (a) => {
        const cap = a.capacity_pct_attributable ?? a.capacity_pct;
        const parts = [`capacidad=${cap != null ? cap.toFixed(0) + '%' : 'n/d'}`];
        if (a.agent_faults != null) parts.push(`agent_faults=${a.agent_faults}`);
        if (a.executions != null) parts.push(`exec=${a.executions}`);
        if (a.success_rate_attributable != null) parts.push(`sr_attr=${(a.success_rate_attributable * 100).toFixed(0)}%`);
        if (a.failure_scopes) {
          const fs = Object.entries(a.failure_scopes).map(([k, v]) => `${k}:${v}`).join(',');
          if (fs) parts.push(`scopes[${fs}]`);
        }
        return `- ${a.agent}: ${parts.join(' | ')}`;
      };
      return [
        `SNAPSHOT VIVO del event hub (autonomous-sidecar, ${j.timestamp || 'ahora'}):`,
        `Agentes con datos: ${j.agents_with_data ?? '?'}/${j.agents_registered ?? agents.length} registrados. Total eventos: ${j.total_events ?? '?'}.`,
        `Peores capacidad (atribuible al agente):`,
        ...worst.map(fmt),
        `Mejores:`,
        ...best.map(fmt),
      ].join('\n');
    } catch { /* probar siguiente puerto */ }
  }
  return null;
}

const speakerNameA = PERSONA_A.split('—')[0].trim();
const speakerNameB = PERSONA_B.split('—')[0].trim();
let liveDataText = null;
let briefingText = '';
let themes = [];

// ─── briefing compartido (síntesis de fuentes + datos vivos) ─────────
function buildBriefingPrompt() {
  return `Sos el analista de un debate audio estructurado por TEMAS. Producí un JSON con dos campos:

{"briefing":"...","themes":[{"title":"...","focus":"..."}]}

- briefing: ~900-1200 palabras para dos debatientes — hechos duros, números concretos, contradicciones, gaps y deudas. Tono: datos, no opinión. Incluí una sección "TENSIÓN CENTRAL".
- themes: 3 o 4 temas ORDENADOS del más importante al menor. Cada tema es un frente de debate concreto con su "focus" (qué aspecto específica discutir). Los temas deben cubrir el briefing completo sin solaparse.
${LIVE ? '- En el briefing agregá la sección "DATOS VIVOS DEL SISTEMA" con el snapshot provisto (métricas reales de esta hora — citables en el debate).\n' : ''}
TEMA GENERAL: ${TOPIC || 'lo que revelen las fuentes'}

FUENTES:
${sourcesText || '(sin fuentes — usá conocimiento general y marcá incertidumbre)'}
${LIVE ? `\nDATOS VIVOS (inyectados, verificar contra esto):\n${liveDataText || '(no disponible)'}` : ''}

Devolvé SOLO JSON válido, sin fences.`;
}

// ─── prompt por turno (generación reactiva) ──────────────────────────
function turnPrompt(turnIdx, transcriptSoFar, forcedSpeaker, theme, closing) {
  const speakerLock = forcedSpeaker ? ` DEBÉS hablar como ${forcedSpeaker}.` : '';
  const themeBlock = theme
    ? `\nTEMA ACTUAL DEL DEBATE (${theme.title}): ${theme.focus}\nEl debate está organizado por temas — este es el frente que están atacando ahora. Referite a él, no saltes a otros temas.`
    : '';
  const closingBlock = closing === 'propose'
    ? `\nCIERRE DE TEMA — TE TOCA PROPONER LA SÍNTESIS (50-90 palabras): resumí conciso el estado de la discusión de este tema, proponé la SOLUCIÓN concreta (qué debería hacer el sistema) y una idea innovadora si aparece. Tu rival va a responder después — dejale lugar para aceptar, enmendar o contra-proponer.`
    : closing === 'respond'
    ? `\nCIERRE DE TEMA — TE TOCA RESPONDER LA SÍNTESIS (30-70 palabras): aceptá la propuesta de tu rival, enmendala con una condición, o contra-proponé. TIENE que quedar claro el acuerdo o el punto de disenso final sobre este tema — es el cierre, no puede quedar abierto.`
    : '';
  return `Sos el director de un debate audio REAL entre dos personas. No es un guion: es diálogo vivo.

PERSONA A (${speakerNameA}): ${PERSONA_A}
PERSONA B (${speakerNameB}): ${PERSONA_B}
TEMA GENERAL: ${TOPIC || 'lo que revelen las fuentes'}
${themeBlock}
BRIEFING COMPARTIDO (la única verdad que ambos conocen):
${briefingText}

TRANSCRIPT HASTA AHORA:
${transcriptSoFar || '(nadie habló todavía — te toca abrir vos)'}

Generá el SIGUIENTE turno (turno ${turnIdx + 1} de ${TURNS}).${speakerLock}${closingBlock}

REGLAS DE DIÁLOGO VIVO:
- Texto HABLADO rioplatense: 15-80 palabras (80-100 si es cierre de tema). Muletillas naturales ("mirá", "a ver", "esperá").
- VARIÁ LA ENERGÍA: turno de análisis tranquilo, réplica seca y corta, pregunta genuina, concesión, ironía. PROHIBIDO que todos los turnos sean gritos de protesta — como máximo 1 de cada 3 puede abrir con "¡", "che" o "pará". Un buen debate tiene silencios de tono también: "eso no me cierra del todo".
- PROHIBIDO repetir la misma muletilla de apertura ("Mmm", "Ajá", "A ver", "Mirá") en turnos consecutivos — el modelo tiende a fixarse en una. Si el turno anterior abrió con muletilla, este arranca directo al contenido.
- REACCIONÁ a lo último que dijo el otro: interrumpí, pedí que repita, citá SU frase exacta para refutarla, cambiá de opinión si te convencieron, o descubrí que tenías un dato mal.
- Podés divagar un segundo y volver ("ah, y otra cosa que me acabo de acordar...").
- PROHIBIDO sonar a que leyó un documento: nada de enumeraciones, "primero... segundo...", ni conclusiones de informe (salvo en los cierres de tema).
- Citá números/datos del briefing o datos vivos cuando sumen, pero no siempre — a veces la réplica es puramente lógica.
- Si tu rival dijo algo débil, atacalo. Si dijo algo fuerte, concedelo y subí la parada. Estén atentos a OPORTUNIDADES: si aparece una idea de solución o innovación, aprovechala.
- Nada de "como IA" ni meta-comentarios.

Devolvé SOLO JSON válido: {"speaker":"A"|"B","text":"..."}`;
}

// ─── LLM call (Ollama-compatible /api/chat) ──────────────────────────
async function llmChat(messages, { timeoutMs = 240_000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${LLM_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages,
        stream: false,
        options: { num_predict: 8192, temperature: 0.8 },
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`llm http ${res.status}`);
    const j = await res.json();
    return j.message?.content ?? '';
  } finally {
    clearTimeout(t);
  }
}

function extractJson(text) {
  // Quita fences ```json ... ``` y busca el primer objeto balanceado.
  let t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/,'').trim();
  const start = t.indexOf('{');
  if (start < 0) throw new Error('LLM no devolvió JSON');
  // balanceo simple de llaves para no cortar en strings internos
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (esc) { esc = false; continue; }
    if (c === '\\' && inStr) { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) throw new Error('JSON truncado');
  let jsonText = t.slice(start, end + 1);
  // Modelos chicos a veces emiten escapes \uXXXX rotos (\u0, \uZZZ).
  // Un \u no seguido de 4 hex rompe JSON.parse — lo degradamos a 'u'.
  jsonText = jsonText.replace(/\\u(?![0-9a-fA-F]{4})/g, 'u');
  try {
    return JSON.parse(jsonText);
  } catch (e) {
    throw new Error(`JSON.parse: ${e.message}`);
  }
}

// ─── piper TTS ───────────────────────────────────────────────────────
// Piper a veces crashea con "X is not a single codepoint" en textos
// largos (bug conocido de espeak-ng). Estrategia: intento directo;
// si falla, split por oraciones y sintetizo cada una a wav parcial.
async function piperTurn(voiceName, text, outWav) {
  try {
    await piper(voiceName, text, outWav);
    return;
  } catch (e) {
    console.warn(`\n[debate] piper falló en turno largo (${e.message.slice(0, 80)}) — reintentando por oraciones`);
  }
  const sentences = text.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) || [text];
  const parts = [];
  for (let i = 0; i < sentences.length; i++) {
    const w = outWav.replace(/\.wav$/, `_p${i}.wav`);
    await piper(voiceName, sentences[i].trim(), w);
    parts.push(w);
  }
  const list = outWav.replace(/\.wav$/, '_parts.txt');
  writeFileSync(list, parts.map((w) => `file '${w.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'pcm_s16le', outWav]);
}

// edge-tts (Microsoft neural, voces es-UY/es-AR): salida mp3 directa.
// Requiere `pip install edge-tts`. Voces neurales = mucho más naturales
// que piper; es-UY-* da acento uruguayo real para ambos sexos.
function edgeTts(voice, text, outMp3) {
  return new Promise((res, rej) => {
    const child = spawn('python', ['-m', 'edge_tts', '--voice', voice, '--text', text.normalize('NFC'), '--write-media', outMp3], { windowsHide: true });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', rej);
    child.on('close', (code) => (code === 0 ? res() : rej(new Error(`edge-tts exit ${code}: ${err.slice(0, 300)}`))));
  });
}

// Punto único de síntesis por turno según engine.
// piper → wav; edge → mp3. Mismo nombre base, extensión distinta.
async function ttsTurn(voice, text, outBase) {
  if (TTS_ENGINE === 'edge') {
    await edgeTts(voice, text, `${outBase}.mp3`);
    return `${outBase}.mp3`;
  }
  const wav = `${outBase}.wav`;
  await piperTurn(voice, text, wav);
  return wav;
}

function piper(voiceName, text, outWav) {
  return new Promise((res, rej) => {
    const model = join(VOICES_DIR, `${voiceName}.onnx`);
    if (!existsSync(model)) return rej(new Error(`voz no encontrada: ${model}`));
    const child = spawn(PIPER_BIN, [
      '--model', model,
      '--output_file', outWav,
      '--espeak_data', PIPER_DATA,
      '--length_scale', '1.05',
      '--sentence_silence', '0.18',
    ], { windowsHide: true });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', rej);
    child.on('close', (code) => (code === 0 ? res() : rej(new Error(`piper exit ${code}: ${err.slice(0, 300)}`))));
    child.stdin.write(text.normalize('NFC'));
    child.stdin.end();
  });
}

function ffmpeg(args) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}: ${err.slice(0, 300)}`))));
  });
}

// ─── main ────────────────────────────────────────────────────────────
console.log(`[debate] tts=${TTS_ENGINE} modelo=${MODEL} turns=${TURNS} out=${OUT_DIR}`);
console.log(`[debate] A=${PERSONA_A.split('—')[0].trim()} (${VOICE_A})  B=${PERSONA_B.split('—')[0].trim()} (${VOICE_B})`);

let script;
if (FROM_SCRIPT) {
  script = JSON.parse(readFileSync(resolve(FROM_SCRIPT), 'utf8'));
  console.log(`[debate] guion cargado desde ${FROM_SCRIPT} (sin LLM)`);
} else {
  // 1) Datos vivos del swarm (si --live)
  if (LIVE) {
    process.stdout.write('[debate] trayendo /capacity del swarm...');
    liveDataText = await fetchLiveCapacity();
    console.log(liveDataText ? ' OK' : ' no disponible');
  }
  // 2) Briefing compartido + temas (UNA llamada, JSON)
  process.stdout.write('[debate] generando briefing + temas...');
  const rawBriefing = await llmChat([
    { role: 'system', content: `Sos el analista de un debate audio. Run ${new Date().toISOString()}. Devolvé SOLO JSON válido, sin fences.` },
    { role: 'user', content: buildBriefingPrompt() },
  ]);
  let parsed = null;
  try { parsed = extractJson(rawBriefing); } catch { /* fallback: texto plano */ }
  if (parsed && typeof parsed.briefing === 'string' && parsed.briefing.trim()) {
    briefingText = parsed.briefing.trim();
    themes = Array.isArray(parsed.themes) ? parsed.themes.filter((t) => t && t.title).slice(0, 4) : [];
  } else {
    briefingText = rawBriefing.trim();
  }
  writeFileSync(join(OUT_DIR, 'briefing.txt'), briefingText + (themes.length ? '\n\nTEMAS:\n' + themes.map((t, i) => `${i + 1}. ${t.title} — ${t.focus}`).join('\n') : ''));
  if (!themes.length) themes = [{ title: TOPIC || 'Debate general', focus: TOPIC || 'el tema central del material' }];
  // Cap de temas: cada uno necesita >=4 turnos (2+ intercambio + cierre)
  themes = themes.slice(0, Math.max(1, Math.floor(TURNS / 4)));
  console.log(` ${briefingText.length} chars, ${themes.length} temas`);

  // 3) Generación reactiva por bloques de tema. Cada bloque cierra con
  //    2 turnos de síntesis: propuesta de conclusión+solución y respuesta
  //    que deja acuerdo o disenso explícito.
  script = { title: TOPIC || `Debate: ${SOURCES.map((f) => basename(f)).join(', ') || slug}`, topic: TOPIC || '', turns: [], themes: themes.map((t) => t.title) };
  const LEADING_NAME_PRE = /^[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ]*){0,2}:\s*/;
  const baseTurns = Math.floor(TURNS / themes.length);
  const remTurns = TURNS % themes.length;
  const plan = themes
    .map((theme, idx) => ({ theme, turns: baseTurns + (idx < remTurns ? 1 : 0) }))
    .filter((p) => p.turns >= 3);
  const planTotal = plan.reduce((s, p) => s + p.turns, 0);
  if (planTotal < TURNS && plan.length) plan[plan.length - 1].turns += TURNS - planTotal;

  let turnNo = 0;
  let emptyStreak = 0;
  const other = (sp) => (sp === 'A' ? 'B' : 'A');
  const lastSpeaker = () => (script.turns.length ? script.turns[script.turns.length - 1].speaker : null);

  async function genTurn(theme, closing) {
    const transcriptSoFar = script.turns
      .map((t) => `${t.speaker === 'B' ? speakerNameB : speakerNameA}: ${t.text}`)
      .join('\n');
    const forced = lastSpeaker() ? other(lastSpeaker()) : 'A';
    const idx = turnNo;
    const rawTurn = await llmChat([
      { role: 'system', content: `Sos el director de un debate audio. Run ${new Date().toISOString()}. Devolvé SOLO el JSON del próximo turno.` },
      { role: 'user', content: turnPrompt(idx, transcriptSoFar, forced, theme, closing) },
    ], { timeoutMs: 120_000 });
    writeFileSync(join(OUT_DIR, `llm_turn_${String(idx + 1).padStart(2, '0')}.txt`), rawTurn);
    try {
      return extractJson(rawTurn);
    } catch (e) {
      console.warn(`\n[debate] turno ${idx + 1}: JSON inválido (${e.message}) — reintento`);
      const retry = await llmChat([
        { role: 'system', content: 'Respondé SOLO con JSON válido {"speaker":"A"|"B","text":"..."}, sin fences.' },
        { role: 'user', content: turnPrompt(idx, transcriptSoFar, forced, theme, closing) },
      ], { timeoutMs: 120_000 });
      return extractJson(retry);
    }
  }

  for (const { theme, turns: themeTurns } of plan) {
    console.log(`\n[debate] tema: ${theme.title}`);
    for (let j = 0; j < themeTurns; j++) {
      const closing = j === themeTurns - 2 ? 'propose' : j === themeTurns - 1 ? 'respond' : null;
      let turn = null;
      for (let attempt = 0; attempt < 3 && !turn; attempt++) {
        try {
          const t = await genTurn(theme, closing);
          // Speaker forzado por alternancia — el modelo a veces devuelve
          // el mismo speaker dos veces seguidas ignorando la instrucción.
          const forcedSp = lastSpeaker() ? other(lastSpeaker()) : 'A';
          const speaker = forcedSp;
          const text = String(t.text || '').replace(/\*\*/g, '').replace(LEADING_NAME_PRE, '').trim();
          if (text) turn = { speaker, text, kind: closing || 'exchange' };
        } catch (e) {
          console.warn(`\n[debate] turno ${turnNo + 1} falló (${e.message.slice(0, 80)})`);
        }
      }
      if (!turn) { console.warn('\n[debate] turno irrecuperable — sigo con el próximo'); continue; }
      if (++emptyStreak >= 6) { console.warn('\n[debate] demasiados turnos fallidos — corto'); break; }
      emptyStreak = 0;
      turnNo++;
      script.turns.push({ ...turn, theme: theme?.title });
      process.stdout.write(`\r[debate] turno ${turnNo} (${turn.speaker}${closing ? '·cierre' : ''})`);
    }
  }
  console.log('');
}
if (!Array.isArray(script.turns) || !script.turns.length) {
  console.error('[debate] el guion no tiene turns[]');
  process.exit(1);
}
script.turns = script.turns.filter((t) => t && typeof t.text === 'string' && t.text.trim());
// Limpieza de texto hablado: el LLM a veces mete "Nombre:" o markdown
// dentro del turno — eso se leería en voz alta y ensucia el transcript.
const LEADING_NAME = /^[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ]*){0,2}:\s*/;
for (const t of script.turns) {
  t.text = t.text.replace(/\*\*/g, '').replace(LEADING_NAME, '').trim();
}
// Dedup de muletillas de apertura: si un opener ("Mmm...", "Ajá,", "A ver,")
// aparece en >50% de los turnos, se elimina de los turnos alternos.
{
  const OPENER = /^(mmm+|ajá|aja|a ver|mirá|mira|che|pará|bueno|sí|no|claro|exacto|perfecto|entiendo)[,.!…\s]+/i;
  const counts = {};
  for (const t of script.turns) {
    const m = t.text.match(OPENER);
    if (m) counts[m[1].toLowerCase()] = (counts[m[1].toLowerCase()] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] > script.turns.length * 0.5) {
    const re = new RegExp(`^${top[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[,.!…\\s]+`, 'i');
    let seen = 0;
    for (const t of script.turns) {
      if (re.test(t.text)) {
        seen++;
        if (seen % 2 === 0) t.text = t.text.replace(re, '').trim(); // deja 1 de cada 2
      }
    }
    console.log(`[debate] muletilla "${top[0]}" en ${top[1]}/${script.turns.length} turnos — diluida`);
  }
  // Capitalizar el primer carácter (el dedup puede dejar minúscula)
  for (const t of script.turns) {
    t.text = t.text.charAt(0).toUpperCase() + t.text.slice(1);
  }
}
console.log(`[debate] guion: ${script.turns.length} turnos — "${script.title || script.topic || ''}"`);

// transcript.md siempre — con headers de tema y marca de cierres
const nameOf = (t) => (t.speaker === 'B' ? speakerNameB : speakerNameA);
let md = [`# ${script.title || 'Debate'}\n`, `> Tema: ${script.topic || TOPIC || ''}\n`,
  `> ${PERSONA_A}  vs  ${PERSONA_B}\n`, ''].join('\n');
let lastTheme = null;
for (const t of script.turns) {
  if (t.theme && t.theme !== lastTheme) { md += `\n## ${t.theme}\n\n`; lastTheme = t.theme; }
  const tag = t.kind && t.kind !== 'exchange' ? ' ✦' : '';
  md += `**${nameOf(t)}**${tag}: ${t.text.trim()}\n\n`;
}
writeFileSync(join(OUT_DIR, 'transcript.md'), md);
writeFileSync(join(OUT_DIR, 'script.json'), JSON.stringify(script, null, 2));

// Destilación directa: el guion JSON es el transcript — sin Whisper.
if (EMIT_JSONL) {
  const JSONL = join(ROOT, '.agents/training/canonical/self_generated/session_learnings.jsonl');
  const speakerA = PERSONA_A.split('—')[0].trim();
  const speakerB = PERSONA_B.split('—')[0].trim();
  const debateText = script.turns
    .map((t) => `${t.speaker === 'B' ? speakerB : speakerA}: ${t.text.trim()}`)
    .join('\n')
    .slice(0, 12_000);
  const record = {
    task_id: `debate_${Date.now()}`,
    domain: `debate:${slug}`,
    input: {
      query: `Debate audio: ${script.title || script.topic || TOPIC || slug}`,
      context: {
        source: 'debate_generator',
        files: SOURCES.map((f) => f.replace(ROOT + '/', '')),
        out_dir: OUT_DIR.replace(ROOT + '/', ''),
        participants: [speakerA, speakerB],
      },
    },
    expected_output: `Debate generado localmente (A=${speakerA} vs B=${speakerB}).\n\n${debateText}`,
    confidence: 0.8,
    source: 'agent:debate-generator',
    metadata: {
      type: 'debate_distill',
      distilled_by: 'gen-debate.mjs',
      provenance: {
        origin: 'agent:debate-generator',
        hops: [
          { step: 'llm_script', detail: `model=${MODEL} turns=${script.turns.length}`, at: new Date().toISOString() },
          { step: 'tts', detail: `engine=${TTS_ENGINE} voices=${VOICE_A}+${VOICE_B}`, at: new Date().toISOString() },
          { step: 'grounded_in', detail: SOURCES.map((f) => basename(f)).join(', '), at: new Date().toISOString() },
        ],
      },
    },
  };
  mkdirSync(join(JSONL, '..'), { recursive: true });
  appendFileSync(JSONL, JSON.stringify(record) + '\n');
  console.log(`[debate] destilado → ${JSONL.replace(ROOT + '/', '')}`);
}

// Extracción de acciones: el debate analiza → esto produce TRABAJO.
// Cada objeción/acuerdo/conclusión se convierte en un ítem concreto con
// prioridad, evidencia textual y agente sugerido del swarm.
if (EXTRACT_ACTIONS) {
  const transcriptForActions = script.turns
    .map((t) => `[${t.theme || 'general'}${t.kind && t.kind !== 'exchange' ? '/' + t.kind : ''}] ${nameOf(t)}: ${t.text}`)
    .join('\n');
  const actionsPrompt = `Sos el jefe de proyecto de ByeBut. Del siguiente debate entre ${speakerNameA} y ${speakerNameB} (sobre ${script.title || TOPIC || 'el sistema'}), extraé las ACCIONES CONCRETAS que el equipo debería ejecutar.

DEBATE:
${transcriptForActions}

REGLAS:
- Solo acciones verificables y concretas: bugs a fixear, gaps a cerrar, métricas a instrumentar, tests a escribir, decisiones a tomar. NO vaguedades ("mejorar la calidad").
- Máximo 12 acciones, ordenadas por impacto. Si dos turnos dicen lo mismo, una sola acción.
- priority: P0 = bloquea producción / P1 = importante este ciclo / P2 = deuda técnica / P3 = mejora.
- kind: fix | feature | investigate | validate | decide.
- suggested_agent: el agente del swarm más apropiado (CodeGenerationAgent, AutoRepairAgent, ObservabilityAgent, SecurityAgent, TestExecutionAgent, ImprovementDiscoveryAgent, PredictionsAgent, WiringAuditAgent, RepoInspectorAgent, DocsVerifierAgent, etc.) o "humano" si requiere decisión de negocio.
- evidence: cita textual corta del debate que motiva la acción.

Devolvé SOLO JSON válido:
{"actions":[{"title":"...","detail":"qué hacer concretamente","priority":"P0|P1|P2|P3","kind":"...","theme":"...","evidence":"...","suggested_agent":"..."}]}`;

  process.stdout.write('[debate] extrayendo acciones del debate...');
  const rawActions = await llmChat([
    { role: 'system', content: `Sos el jefe de proyecto de ByeBut. Run ${new Date().toISOString()}. Devolvé SOLO JSON válido.` },
    { role: 'user', content: actionsPrompt },
  ], { timeoutMs: 180_000 });
  let actions = null;
  try { actions = extractJson(rawActions); } catch (e) {
    console.warn(` JSON inválido (${e.message}) — reintento`);
    const retry = await llmChat([
      { role: 'system', content: 'Respondé SOLO con JSON válido {"actions":[...]}, sin fences.' },
      { role: 'user', content: actionsPrompt },
    ], { timeoutMs: 180_000 });
    actions = extractJson(retry);
  }
  const items = (actions?.actions || []).filter((a) => a && a.title);
  const payload = {
    debate: script.title || script.topic || slug,
    out_dir: OUT_DIR.replace(ROOT + '/', ''),
    generated_at: new Date().toISOString(),
    participants: [speakerNameA, speakerNameB],
    actions: items,
  };
  writeFileSync(join(OUT_DIR, 'actions.json'), JSON.stringify(payload, null, 2));
  // Ledger canónico cross-debate: una línea por acción, dedup por título normalizado
  const LEDGER = join(ROOT, '.agents/data/debate_actions.jsonl');
  mkdirSync(join(LEDGER, '..'), { recursive: true });
  for (const a of items) {
    appendFileSync(LEDGER, JSON.stringify({
      task_id: `dba_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      source_debate: payload.debate,
      out_dir: payload.out_dir,
      status: 'pending',
      ...a,
      extracted_at: payload.generated_at,
    }) + '\n');
  }
  console.log(` ${items.length} acciones → actions.json + debate_actions.jsonl`);

  if (TO_PENDIENTES && items.length) {
    const PEND = join(ROOT, 'docs/PENDIENTES.md');
    const section = `\n\n## Acciones destiladas del debate "${payload.debate}" (${payload.generated_at.slice(0, 10)})\n\n` +
      items.map((a, i) => `${i + 1}. **[${a.priority || 'P2'}·${a.kind || 'investigate'}]** ${a.title} — ${a.detail || ''} _(evidencia: "${(a.evidence || '').slice(0, 120)}" · agente sugerido: ${a.suggested_agent || 'humano'})_`).join('\n') + '\n';
    appendFileSync(PEND, section);
    console.log(` [debate] ${items.length} items agregados a docs/PENDIENTES.md`);
  }
}

if (NO_TTS) {
  console.log('[debate] --no-tts: solo guion generado.');
  process.exit(0);
}

// TTS por turno + silencio entre turnos.
// edge → mp3 24kHz stereo-ish; piper → wav 22050 mono. El concat re-encodea
// a 22050 mono igual, así que la mezcla de formatos por turno no importa
// siempre que el SILENCIO sea del mismo contenedor que los turnos.
const EXT = TTS_ENGINE === 'edge' ? 'mp3' : 'wav';
const audioParts = [];
const silenceFile = join(AUDIO_DIR, `_silence.${EXT}`);
if (TTS_ENGINE === 'edge') {
  await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(GAP_MS / 1000), '-c:a', 'libmp3lame', '-q:a', '4', silenceFile]);
} else {
  await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=22050:cl=mono', '-t', String(GAP_MS / 1000), '-c:a', 'pcm_s16le', silenceFile]);
}

for (let i = 0; i < script.turns.length; i++) {
  const t = script.turns[i];
  const voice = t.speaker === 'B' ? VOICE_B : VOICE_A;
  const base = join(AUDIO_DIR, `turno_${String(i + 1).padStart(2, '0')}_${t.speaker}`);
  const file = await ttsTurn(voice, t.text.trim(), base);
  audioParts.push(file, silenceFile);
  process.stdout.write(`\r[debate] tts ${i + 1}/${script.turns.length}`);
}
console.log('');

// concat → mp3
const listFile = join(AUDIO_DIR, 'concat.txt');
writeFileSync(listFile, audioParts.map((w) => `file '${w.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
const mp3 = join(OUT_DIR, 'debate.mp3');
await ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-ar', '22050', '-ac', '1', '-c:a', 'libmp3lame', '-q:a', '4', mp3]);
console.log(`[debate] LISTO → ${mp3}`);
console.log(`[debate] guion: ${join(OUT_DIR, 'script.json')}  transcript: ${join(OUT_DIR, 'transcript.md')}`);
