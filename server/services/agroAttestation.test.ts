import { describe, it, expect } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import {
  attestLot,
  buildLotSummary,
  verifyAttestation,
  type AgroEvent,
} from './agroAttestation.js';

const LOT = 'L-2025-001';
const ORG = 'org-test-1';

const eventsA: AgroEvent[] = [
  { event_type: 'harvest', occurred_at: '2025-01-01T10:00:00Z', notes: 'First' },
  { event_type: 'sowing', occurred_at: '2024-10-01T08:00:00Z', notes: 'Initial' },
];

const eventsB: AgroEvent[] = [
  { event_type: 'sowing', occurred_at: '2024-10-01T08:00:00Z', notes: 'Initial' },
  { event_type: 'harvest', occurred_at: '2025-01-01T10:00:00Z', notes: 'First' },
];

describe('AgroAttestation Service', () => {
  it('lot_hash determinista sin importar el orden de entrada', () => {
    const a = buildLotSummary(eventsA, LOT, ORG);
    const b = buildLotSummary(eventsB, LOT, ORG);
    expect(a.lotHash).toBeTypeOf('string');
    expect(a.lotHash).toHaveLength(64);
    expect(a.lotHash).toBe(b.lotHash);
    expect(a.summaryJson).toBe(b.summaryJson);
  });

  it('lot_hash cambia si cambia lote, org o eventos', () => {
    const base = buildLotSummary(eventsA, LOT, ORG).lotHash;
    expect(buildLotSummary(eventsA, 'L-OTRO', ORG).lotHash).not.toBe(base);
    expect(buildLotSummary(eventsA, LOT, 'org-otra').lotHash).not.toBe(base);
    const modified: AgroEvent[] = [{ ...eventsA[0]!, notes: 'nota alterada' }, eventsA[1]!];
    expect(buildLotSummary(modified, LOT, ORG).lotHash).not.toBe(base);
  });

  it('attestLot + verifyAttestation roundtrip con clave inyectada', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const attestation = attestLot(eventsA, LOT, ORG, privateKey);
    expect(attestation.alg).toBe('Ed25519');
    expect(attestation.event_count).toBe(2);
    expect(attestation.signature_b64.length).toBeGreaterThan(0);
    expect(
      verifyAttestation(
        eventsA,
        LOT,
        ORG,
        attestation,
        publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
      )
    ).toBe(true);
  });

  it('verifyAttestation falla si los eventos fueron alterados', () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const attestation = attestLot(eventsA, LOT, ORG, privateKey);
    const tampered: AgroEvent[] = [
      { event_type: 'harvest', occurred_at: '2025-01-01T10:00:00Z', notes: 'FAKE' },
      eventsA[1]!,
    ];
    expect(verifyAttestation(tampered, LOT, ORG, attestation)).toBe(false);
  });

  it('buildLotSummary rechaza eventos vacíos', () => {
    expect(() => buildLotSummary([], LOT, ORG)).toThrow();
  });
});
