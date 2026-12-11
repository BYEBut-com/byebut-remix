import { describe, it, expect, beforeAll, vi } from 'vitest';

// Sin Redis real en tests: getRedisClient → null fuerza el path de memoria
// single-process (que es lo que el servicio usa como fallback degradado).
vi.mock('../lib/redis.js', () => ({
  getRedisClient: () => null,
}));

// auditLog pega a Supabase — fuera de scope para tests unitarios del glyph.
vi.mock('./auditLogger.js', () => ({
  auditLog: vi.fn(async () => undefined),
}));

import {
  issueGlyph,
  verifyGlyph,
  consumeGlyph,
  getPayload,
  getGlyphIssuer,
} from './glyphService.js';

// glyphService usa identidad en .agents/data/glyph/issuer-key.json y
// stores Redis→memoria. En tests no hay REDIS_URL → cae a memoria
// single-process, que es suficiente para ejercitar la lógica.

const DELEGATION = {
  kind: 'delegation' as const,
  scope: 'subagents:execute',
  summary: 'autoriza ejecución de SecurityAgent sobre fixture X',
};

describe('GlyphService', () => {
  beforeAll(() => {
    // La identidad se autogenera en el primer issue — nada que preparar.
    expect(getGlyphIssuer().nodeId).toHaveLength(16);
  });

  it('issue → verify roundtrip válido', async () => {
    const { glyph, claims } = await issueGlyph({
      ...DELEGATION,
      payload: { task_id: 't-1', agent: 'SecurityAgent' },
    });
    expect(glyph.startsWith('BYG1.')).toBe(true);
    expect(claims.id).toMatch(/^[0-9a-f]{32}$/);
    expect(claims.su).toBe(true); // delegation default single-use

    const v = await verifyGlyph(glyph);
    expect(v.valid).toBe(true);
    expect(v.claims?.kind).toBe('delegation');
    expect(v.claims?.scope).toBe('subagents:execute');
    expect(v.consumed).toBe(false);
    expect(v.usable).toBe(true);
  });

  it('id es determinístico y recomput-able offline', async () => {
    const { claims } = await issueGlyph({
      kind: 'attestation',
      scope: 'test:scope',
      ttlSeconds: 0,
    });
    // Mismo claims (menos iat) → misma regla de id. Verificamos que el id
    // del glyph emitido coincide con sha256 del segmento zeroed — eso ya lo
    // hace verifyGlyph; acá chequeamos que dos issues distintos no colisionan.
    // iat tiene resolución de segundos — forzamos diferencia con summary
    // para que el test no dependa del timing.
    const { claims: c2 } = await issueGlyph({
      kind: 'attestation',
      scope: 'test:scope',
      summary: 'segundo',
      ttlSeconds: 0,
    });
    expect(claims.id).not.toBe(c2.id);
  });

  it('rechaza glyph manipulado (firma inválida)', async () => {
    const { glyph } = await issueGlyph({ ...DELEGATION });
    const parts = glyph.split('.');
    // Alterar el payload segment sin tocar la firma
    const forged = `BYG1.${parts[1].slice(0, -2)}XX.${parts[2]}`;
    const v = await verifyGlyph(forged);
    expect(v.valid).toBe(false);
    expect(['id_mismatch', 'bad_signature', 'bad_payload_encoding']).toContain(v.reason);
  });

  it('rechaza prefijo/formato inválido', async () => {
    expect((await verifyGlyph('hola')).valid).toBe(false);
    expect((await verifyGlyph('BYG1.aaa')).valid).toBe(false);
    expect((await verifyGlyph('')).valid).toBe(false);
  });

  it('single-use: consume una vez OK, segunda vez already_consumed', async () => {
    const { glyph } = await issueGlyph({ ...DELEGATION });
    const first = await consumeGlyph(glyph, 'test-agent');
    expect(first.consumed).toBe(true);

    const second = await consumeGlyph(glyph, 'test-agent');
    expect(second.consumed).toBe(false);
    expect(second.reason).toBe('already_consumed');

    // verify distingue validez de usabilidad: el glyph sigue
    // siendo auténtico (valid:true) pero ya no usable (su consumido).
    const v = await verifyGlyph(glyph);
    expect(v.valid).toBe(true);
    expect(v.usable).toBe(false);
    expect(v.reason).toBe('already_consumed');
    expect(v.consumed).toBe(true);
  });

  it('credential NO es single-use por default: consume devuelve not_single_use', async () => {
    const { glyph, claims } = await issueGlyph({
      kind: 'credential',
      scope: 'cert:esg-2026',
      summary: 'certificado ESG',
      ttlSeconds: 0,
    });
    expect(claims.su).toBe(false);
    const v = await verifyGlyph(glyph);
    expect(v.valid).toBe(true);
    const c = await consumeGlyph(glyph);
    expect(c.consumed).toBe(false);
    expect(c.reason).toBe('not_single_use');
  });

  it('glifo expirado es inválido', async () => {
    const { glyph } = await issueGlyph({
      kind: 'presence',
      scope: 'checkin:tv-01',
      ttlSeconds: -1, // ya vencido al emitir? exp=now-1
    });
    // ttlSeconds=-1 pasa el guard de ruta pero el service hace now+min(-1,..)
    // → exp en el pasado → expired
    const v = await verifyGlyph(glyph);
    expect(v.valid).toBe(false);
    expect(v.reason).toBe('expired');
  });

  it('payload inline viaja en el glyph; payload grande va al store', async () => {
    const small = await issueGlyph({
      kind: 'attestation',
      scope: 'test:inline',
      payload: { a: 1 },
      ttlSeconds: 0,
    });
    expect(small.claims.p).toEqual({ a: 1 });
    expect(small.claims.ph).toMatch(/^[0-9a-f]{64}$/);

    const big = await issueGlyph({
      kind: 'attestation',
      scope: 'test:remote',
      payload: { blob: 'x'.repeat(2000) },
      ttlSeconds: 3600,
    });
    expect(big.claims.pr).toBe('store');
    expect(big.claims.p).toBeUndefined();

    const payload = await getPayload(big.claims.id);
    expect(payload).toEqual({ blob: 'x'.repeat(2000) });
  });

  it('chain_prev queda registrado en los claims', async () => {
    const first = await issueGlyph({
      kind: 'attestation',
      scope: 'chain:test',
      ttlSeconds: 0,
    });
    const second = await issueGlyph({
      kind: 'attestation',
      scope: 'chain:test',
      ttlSeconds: 0,
      chainPrev: first.claims.id,
    });
    expect(second.claims.cp).toBe(first.claims.id);
    const v = await verifyGlyph(second.glyph);
    expect(v.valid).toBe(true);
    expect(v.claims?.cp).toBe(first.claims.id);
  });
});
