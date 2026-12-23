/**
 * Tests del núcleo de evidencia del IP Trust Layer.
 * Regla de oro: la cadena debe ser determinista y frágil — cualquier
 * alteración de un evento tiene que romper la verificación.
 */

import { describe, it, expect } from 'vitest';
import {
  sha256Hex,
  hashEvent,
  generateReportToken,
  verifyReportToken,
  hashReportToken,
  actorKeyHash,
} from '../services/ipTrust.js';

describe('sha256Hex', () => {
  it('produce hex de 64 chars determinista', () => {
    const a = sha256Hex('hola');
    const b = sha256Hex('hola');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex('chau')).not.toBe(a);
  });
});

describe('hashEvent', () => {
  it('es determinista y depende de prev_hash', () => {
    const p = { foo: 'bar' };
    const h1 = hashEvent('0'.repeat(64), 1, 'report_received', 'reporter', p);
    const h2 = hashEvent('0'.repeat(64), 1, 'report_received', 'reporter', p);
    const h3 = hashEvent('f'.repeat(64), 1, 'report_received', 'reporter', p);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('cambia si cambia cualquier campo del evento', () => {
    const base = hashEvent('0'.repeat(64), 1, 'decision', 'admin', { d: 'taken_down' });
    expect(hashEvent('0'.repeat(64), 2, 'decision', 'admin', { d: 'taken_down' })).not.toBe(base);
    expect(hashEvent('0'.repeat(64), 1, 'decision', 'admin', { d: 'dismissed' })).not.toBe(base);
    expect(hashEvent('0'.repeat(64), 1, 'decision', 'admin2', { d: 'taken_down' })).not.toBe(base);
  });

  it('simula verificación de cadena: alterar un payload rompe el hash', () => {
    // Cadena mínima: genesis → evento1 → evento2
    const e1Payload = { status: 'received' };
    const e1Hash = hashEvent('0'.repeat(64), 1, 'report_received', 'reporter', e1Payload);
    const e2Hash = hashEvent(e1Hash, 2, 'decision', 'admin', { d: 'taken_down' });

    // Un atacante altera el payload del evento 1
    const tamperedHash = hashEvent('0'.repeat(64), 1, 'report_received', 'reporter', {
      status: 'dismissed',
    });
    expect(tamperedHash).not.toBe(e1Hash);
    // Y el evento 2, encadenado al hash original, ya no verifica
    const recomputed = hashEvent(tamperedHash, 2, 'decision', 'admin', { d: 'taken_down' });
    expect(recomputed).not.toBe(e2Hash);
  });
});

describe('report tokens', () => {
  it('genera token y hash; verifica el token correcto y rechaza otros', () => {
    const { token, hash } = generateReportToken();
    expect(token.length).toBeGreaterThan(20);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyReportToken(token, hash)).toBe(true);
    expect(verifyReportToken(token + 'x', hash)).toBe(false);
    expect(verifyReportToken('otro-token', hash)).toBe(false);
  });

  it('hashReportToken es estable y con namespace', () => {
    expect(hashReportToken('abc')).toBe(hashReportToken('abc'));
    expect(hashReportToken('abc')).not.toBe(sha256Hex('abc'));
  });
});

describe('actorKeyHash', () => {
  it('normaliza email (trim + lowercase) y hashea con namespace', () => {
    expect(actorKeyHash('  Foo@Bar.COM ')).toBe(actorKeyHash('foo@bar.com'));
    expect(actorKeyHash('foo@bar.com')).toMatch(/^[0-9a-f]{64}$/);
    expect(actorKeyHash('foo@bar.com')).not.toBe(actorKeyHash('foo@baz.com'));
  });

  it('devuelve null para vacíos', () => {
    expect(actorKeyHash('')).toBeNull();
    expect(actorKeyHash(null)).toBeNull();
    expect(actorKeyHash(undefined)).toBeNull();
  });
});
