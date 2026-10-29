import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateSchnorrProof } from './schnorr';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('generateSchnorrProof', () => {
  it('creates distinct proofs from ephemeral local witnesses', () => {
    const first = generateSchnorrProof('tenant-a');
    const second = generateSchnorrProof('tenant-a');

    expect(first.proof_version).toBe(1);
    expect(first.proof_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.commitment).toMatch(/^[a-f0-9]{64}$/);
    expect(first.nonce_commitment).toMatch(/^[a-f0-9]{64}$/);
    expect(first.response).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tenant_id).toBe('tenant-a');
    expect(first.proof_hash).not.toBe(second.proof_hash);
  });

  it('rejects an empty tenant', () => {
    expect(() => generateSchnorrProof('')).toThrow();
  });

  it('matches the Rust Ristretto verifier test vector', () => {
    let randomCall = 0;
    vi.stubGlobal('crypto', {
      getRandomValues<T extends ArrayBufferView>(array: T): T {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        bytes.fill(randomCall++ === 0 ? 0x42 : 0x24);
        return array;
      },
    });
    vi.spyOn(Date, 'now').mockReturnValue(42);

    expect(generateSchnorrProof('tenant-a')).toEqual({
      proof_version: 1,
      proof_hash: 'dbdeae3e18932391c4ada52bd7f387551ea32ed0d856125504919c30fe72384d',
      commitment: '14ee7f9422e0636df5cc3d92cda168a6349afb55bd457b9a0f83c9f84207e034',
      nonce_commitment: 'd6e581f0ebd031ce7ae55b0e270292f4b693361e40f7727b47ddeb48b62abd74',
      response: 'f9dcbbe8b30a23dbea46bd69b14dcb5dcb987431c407a09f07fe68a315d8eb00',
      tenant_id: 'tenant-a',
      timestamp_ms: 42,
    });
  });
});
