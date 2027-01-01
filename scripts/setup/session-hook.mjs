#!/usr/bin/env node
/**
 * session-hook.mjs — Hooks de ciclo de sesión ByeBut (SessionStart + Stop).
 *
 * Configurado en .devin/hooks.v1.json. Recibe el payload del hook por stdin.
 *
 * SessionStart → inyecta additionalContext recordando correr `npm run
 *   session:check` (preflight) antes de iterar, y registra el inicio de la
 *   sesión en .local-runtime/session-hooks/ para trazabilidad.
 *
 * Stop → cierra con EVIDENCIA, no con honor system. session-proof.mjs lee
 *   el event stream del observer y verifica que la sesión haya corrido una
 *   verificación (test/typecheck/docs:verify/...) posterior al último write.
 *   Sin writes que califiquen → pasa limpio. Con writes sin verify → bloquea
 *   UNA vez (stop_hook_active + marker .closed) con los checks sugeridos.
 *   Si el proof no puede computarse (stream ilegible) → fallback al
 *   checklist legacy. Default SESSION_PROOF=warn (solo logging — el gate
 *   nunca genera fricción salvo que se pida explícito); =block habilita
 *   el bloqueo; =off lo apaga del todo.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSessionProof, persistSessionArtifacts } from '../agent-observer/session-proof.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const STATE_DIR = join(ROOT, '.local-runtime', 'session-hooks');

function readStdin() {
  return new Promise((resolveOk) => {
    let data = '';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        resolveOk(JSON.parse(data || '{}'));
      } catch {
        resolveOk({});
      }
    };
    process.stdin.on('data', (c) => (data += c));
    process.stdin.on('end', finish);
    // Fallback para invocación manual sin stdin: no colgar el hook.
    setTimeout(finish, 3000).unref();
  });
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj));
}

/** started_at registrado en SessionStart para esta sesión (si existe). */
function sessionStartedAt(sessionId) {
  try {
    const f = join(STATE_DIR, `${sessionId}.json`);
    if (!existsSync(f)) return null;
    return JSON.parse(readFileSync(f, 'utf8')).started_at ?? null;
  } catch {
    return null;
  }
}

/**
 * Evidencia liviana para el recordatorio de cierre. Todo best-effort con
 * timeouts cortos: el hook tiene 5s totales y la evidencia nunca debe
 * impedir el block.
 */
function gatherEvidence(sessionId) {
  const ev = {};
  const startedAt = sessionStartedAt(sessionId);
  if (startedAt) {
    const t0 = Date.parse(startedAt);
    try {
      const st = statSync(join(ROOT, 'docs', 'STATE.md'));
      ev.stateMdTouched = st.mtimeMs > t0;
    } catch {
      /* noop */
    }
  }
  // git status puede ser lento en este repo — 3s de cap, si no, se omite.
  try {
    const res = spawnSync('git', ['status', '--porcelain'], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
    });
    if (res.status === 0 && typeof res.stdout === 'string') {
      const lines = res.stdout.split('\n').filter(Boolean);
      ev.dirtyFiles = lines.length;
      ev.dirtySample = lines.slice(0, 5).map((l) => l.slice(3).trim()).join(', ');
      // Si la sesión tocó frontend de landing-next, el cierre debe pedir
      // smoke visual/browser además de typecheck (loop verificable DOM).
      ev.touchedFrontend = lines.some((l) => /landing-next[\\/]src[\\/]/.test(l));
    }
  } catch {
    /* noop */
  }
  return ev;
}

const payload = await readStdin();
const event = payload.hook_event_name;
const sessionId = payload.session_id ?? 'unknown';

if (event === 'SessionStart') {
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(
      join(STATE_DIR, `${sessionId}.json`),
      JSON.stringify({ session_id: sessionId, source: payload.source ?? null, started_at: new Date().toISOString() })
    );
  } catch {
    /* noop — el hook nunca debe romper la sesión */
  }
  out({
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext:
        'ByeBut session-start: antes de iterar código corré `npm run session:check` ' +
        '(preflight: pm2, 9 sidecars, web, Postgres/Redis, Compass/Escuadra, claims, legal-gate). ' +
        'Para saber qué atacar primero en la sesión corré `npm run session:next` ' +
        '(plan priorizado: infra → claims rotos → legal → Compass/Escuadra → PENDIENTES). ' +
        'Exit 1 = críticos caídos; el output indica cómo levantarlos. ' +
        'Al cerrar la sesión el hook verifica evidencia real del event stream ' +
        '(writes sin verify posterior = block con checks sugeridos). Si no ' +
        'aplica, respondé una línea y frená — el próximo stop pasa.',
    },
  });
  process.exit(0);
}

if (event === 'Stop') {
  // stop_hook_active=true significa que ya bloqueamos una vez en este turno:
  // dejamos pasar el stop para no loopear.
  if (payload.stop_hook_active) process.exit(0);

  // Si la sesión ya registró su recordatorio de cierre, no molestar.
  const marker = join(STATE_DIR, `${sessionId}.closed`);
  if (existsSync(marker)) process.exit(0);

  try {
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(marker, new Date().toISOString());
  } catch {
    /* noop */
  }

  const ev = gatherEvidence(sessionId);

  // Session-proof: veredicto basado en el event stream real. Se computa
  // siempre que el modo no sea 'off' — en 'warn' solo queda registrado.
  const proofMode = (process.env.SESSION_PROOF || 'warn').toLowerCase();
  let proof = null;
  if (proofMode !== 'off' && sessionId !== 'unknown') {
    try {
      proof = computeSessionProof(sessionId);
      try {
        writeFileSync(
          join(STATE_DIR, `${sessionId}.proof.json`),
          JSON.stringify(proof, null, 2)
        );
        persistSessionArtifacts(proof);
      } catch {
        /* noop — el artefacto de auditoría nunca bloquea */
      }
    } catch {
      proof = null; // stream ilegible → fallback al checklist legacy
    }
  }
  if (proofMode === 'warn') process.exit(0);

  if (proof && proof.verdict === 'pass') process.exit(0);

  if (proof && proof.verdict === 'block') {
    out({
      decision: 'block',
      reason:
        `${proof.reason} ` +
        `Además: si cambió estado volátil (sidecars, puertos, features) actualizá docs/STATE.md; ` +
        `si hubo conocimiento reusable destilalo (byebut-knowledge-distill); ` +
        `si tocaste infra corré npm run session:check.`,
    });
    process.exit(0);
  }

  const evidence =
    (typeof ev.dirtyFiles === 'number'
      ? ` Evidencia: ${ev.dirtyFiles} archivo(s) sin commitear` +
        (ev.dirtySample ? ` (ej: ${ev.dirtySample})` : '') +
        (ev.stateMdTouched === false ? '; docs/STATE.md SIN tocar desde el inicio de la sesión' : '') +
        (ev.stateMdTouched === true ? '; docs/STATE.md ya fue actualizado' : '') +
        '.'
      : '') ||
    (ev.stateMdTouched === false ? ' docs/STATE.md SIN tocar desde el inicio de la sesión.' : '');

  out({
    decision: 'block',
    reason:
      'Postflight ByeBut — antes de cerrar verificá: ' +
      '(1) corriste el test/typecheck más específico del cambio; ' +
      '(2) si cambió estado volátil (sidecars, puertos, features, conteos) actualizaste docs/STATE.md; ' +
      '(3) si la sesión produjo conocimiento reusable (root causes, contratos, técnicas) lo destilaste a la battery canónica (skill byebut-knowledge-distill); ' +
      '(4) si tocaste infra/servicios corriste `npm run session:check` de nuevo;' +
      (ev.touchedFrontend
        ? ' (5) tocaste landing-next/src — corré smoke browser/Playwright del flujo afectado o verificá la ruta con browser_preview antes de declarar el frontend OK.'
        : ' (5) si el cambio es de frontend, verificá la ruta afectada en browser (smoke visual).') +
      evidence +
      ' Si nada de esto aplica, respondé en una línea y frená — el próximo stop pasa.',
  });
  process.exit(0);
}

// Eventos no manejados (SessionEnd, etc.): no-op.
process.exit(0);
