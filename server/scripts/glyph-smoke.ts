/**
 * BYEGlyph smoke E2E — nivel servicio (sin HTTP/auth).
 * Cubre: issue → verify → consume → re-consume → payload inline/store →
 * rotating + cadena cp → tamper → meta. Escribe el glyph en
 * .glyph-smoke.out para probar /verify y /payload vía HTTP.
 *
 * Uso: npx tsx server/scripts/glyph-smoke.ts   (desde la raíz del repo)
 */
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import {
  issueGlyph,
  verifyGlyph,
  consumeGlyph,
  getPayload,
  issueRotatingGlyph,
  getGlyphMeta,
} from '../services/glyphService.js';

const out = (k: string, v: unknown) => console.log(k, JSON.stringify(v));

const main = async () => {
  const { glyph, claims } = await issueGlyph({
    kind: 'delegation',
    scope: 'subagents:execute',
    summary: 'smoke e2e',
    payload: { agent: 'GlyphSmokeAgent', nonce: 'n1' },
    ttlSeconds: 600,
  });
  out('ISSUED', { id: claims.id, len: glyph.length });
  writeFileSync('.glyph-smoke.out', JSON.stringify({ glyph, id: claims.id }));

  const v1 = await verifyGlyph(glyph);
  out('VERIFY', { valid: v1.valid, usable: v1.usable, reason: v1.reason, consumed: v1.consumed });

  const c1 = await consumeGlyph(glyph, 'smoke');
  out('CONSUME1', { consumed: c1.consumed, reason: c1.reason });
  const c2 = await consumeGlyph(glyph, 'smoke');
  out('CONSUME2_reuse', { consumed: c2.consumed, reason: c2.reason });
  const v2 = await verifyGlyph(glyph);
  out('VERIFY_POST_BURN', { valid: v2.valid, usable: v2.usable, consumed: v2.consumed });

  const rot = await issueRotatingGlyph({ scope: 'smoke:scope', windowSecs: 30 });
  out('ROTATING', {
    id: rot.claims.id,
    win: [rot.windowStart, rot.windowEnd],
    cp: rot.claims.cp ?? null,
  });
  const rot2 = await issueRotatingGlyph({ scope: 'smoke:scope', windowSecs: 30 });
  out('ROTATING_chain', { ok: rot2.claims.cp === rot.claims.id, cp: rot2.claims.cp });

  const parts = glyph.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Generated glyph has an invalid format');
  }
  const tampered = `${parts[0]}.${parts[1].slice(0, -2)}XX.${parts[2]}`;
  const v3 = await verifyGlyph(tampered);
  out('TAMPER', { valid: v3.valid, reason: v3.reason });

  const big = { blob: 'x'.repeat(900) };
  const { claims: c3 } = await issueGlyph({
    kind: 'attestation',
    scope: 'smoke:big',
    payload: big,
    ttlSeconds: 300,
  });
  const pay2 = await getPayload(c3.id);
  out('REMOTE_PAYLOAD', {
    ok: !!pay2 && typeof pay2 === 'object' && 'blob' in (pay2 as object),
    pr: c3.pr ?? 'inline',
  });

  const meta = await getGlyphMeta(claims.id);
  out('META', { status: meta?.status, kind: meta?.kind });
};

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('FATAL', e);
    process.exit(1);
  });
