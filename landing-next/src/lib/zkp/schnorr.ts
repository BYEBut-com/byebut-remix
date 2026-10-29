import { ristretto255 } from '@noble/curves/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';

const BIGINT_ZERO = BigInt(0);
const BIGINT_EIGHT = BigInt(8);
const BIGINT_BYTE_MASK = BigInt(255);
const SCALAR_ORDER =
  (BigInt(1) << BigInt(252)) + BigInt('27742317777372353535851937790883648493');
const MAX_TENANT_ID_BYTES = 128;
const encoder = new TextEncoder();

export interface SchnorrProof {
  proof_version: 1;
  proof_hash: string;
  commitment: string;
  nonce_commitment: string;
  response: string;
  tenant_id: string;
  timestamp_ms: number;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;

  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }

  return result;
}

function lengthPrefix(bytes: Uint8Array): Uint8Array {
  const prefix = new Uint8Array(8);
  new DataView(prefix.buffer).setBigUint64(0, BigInt(bytes.length), true);
  return concatBytes([prefix, bytes]);
}

function encodeScalar(value: bigint): Uint8Array {
  const encoded = new Uint8Array(32);
  let remaining = value;

  for (let index = 0; index < encoded.length; index += 1) {
    encoded[index] = Number(remaining & BIGINT_BYTE_MASK);
    remaining >>= BIGINT_EIGHT;
  }

  return encoded;
}

function encodeU64(value: bigint): Uint8Array {
  const encoded = new Uint8Array(8);
  new DataView(encoded.buffer).setBigUint64(0, value, true);
  return encoded;
}

function decodeLittleEndian(bytes: Uint8Array): bigint {
  let value = BIGINT_ZERO;

  for (let index = bytes.length - 1; index >= 0; index -= 1) {
    value = (value << BIGINT_EIGHT) | BigInt(bytes[index]);
  }

  return value;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hashToScalar(domain: string, parts: Uint8Array[]): bigint {
  const framed = concatBytes([
    encoder.encode(domain),
    ...parts.map(lengthPrefix),
  ]);
  return decodeLittleEndian(sha512(framed)) % SCALAR_ORDER;
}

export function generateSchnorrProof(tenantId: string): SchnorrProof {
  const tenantBytes = encoder.encode(tenantId);

  if (tenantBytes.length === 0 || tenantBytes.length > MAX_TENANT_ID_BYTES) {
    throw new Error('El tenant debe tener entre 1 y 128 bytes UTF-8.');
  }
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('El navegador no ofrece una fuente criptográfica segura.');
  }

  const witnessBytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const witness = hashToScalar('byebut-zkp-witness-v1', [tenantBytes, witnessBytes]);
  if (witness === BIGINT_ZERO) {
    throw new Error('El secreto produjo un testigo inválido.');
  }

  const nonceBytes = globalThis.crypto.getRandomValues(new Uint8Array(64));
  const nonce = decodeLittleEndian(nonceBytes) % SCALAR_ORDER;
  if (nonce === BIGINT_ZERO) {
    throw new Error('La fuente aleatoria produjo un nonce inválido.');
  }

  const commitment = ristretto255.Point.BASE.multiply(witness).toBytes();
  const nonceCommitment = ristretto255.Point.BASE.multiply(nonce).toBytes();
  const challenge = hashToScalar('byebut-zkp-schnorr-challenge-v1', [
    tenantBytes,
    commitment,
    nonceCommitment,
  ]);
  const response = (nonce + challenge * witness) % SCALAR_ORDER;
  const timestampMs = Date.now();
  const responseBytes = encodeScalar(response);
  const proofHash = sha256(
    concatBytes([
      encoder.encode('byebut-zkp-proof-hash-v1'),
      new Uint8Array([1]),
      lengthPrefix(tenantBytes),
      commitment,
      nonceCommitment,
      responseBytes,
      encodeU64(BigInt(timestampMs)),
    ]),
  );

  return {
    proof_version: 1,
    proof_hash: toHex(proofHash),
    commitment: toHex(commitment),
    nonce_commitment: toHex(nonceCommitment),
    response: toHex(responseBytes),
    tenant_id: tenantId,
    timestamp_ms: timestampMs,
  };
}
