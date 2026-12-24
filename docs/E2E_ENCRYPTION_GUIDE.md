# E2E Encryption Implementation Guide

**Status:** 📐 **DESIGN SPEC / REFERENCE** — ⚠️ CORRECCIÓN 2026-12-24: la sección "Current Implementation" apuntaba a `src/lib/crypto/simpleE2E.ts`, archivo que **no existe en disco** (nunca se commiteó). El código TypeScript de este documento es un **diseño de referencia**, NO implementación vigente.
**Implementación real (vigente):** `rust-sidecar-core/src/modules/crypto_envelope.rs` (`ZeroKnowledgeEnvelope`: AES-256-GCM + Ed25519 real vía `ed25519_dalek` + nonces + ventana anti-replay) junto a `rust-sidecar-core/src/modules/blind_relay.rs` (relay ciego zero-knowledge). El sidecar actúa como router que NO puede descifrar payloads.
**Complejidad:** High (cryptography is hard)
**Timeline:** Spec de diseño; la implementación Rust ya existe en el sidecar.

---

## Overview

End-to-End Encryption (E2E) is the **critical component** that makes the LocalFirst architecture possible. Without it, the "blind relay" is just a normal relay.

**Goal:** Ensure that ByeBut servers can **never** read the content of messages exchanged between family devices.

**How:** Use public-key cryptography (Web Crypto API - ECDH-P256 + AES-256-GCM) to encrypt messages on the sender's device and decrypt only on the receiver's device.

---

## Architecture

````Device A (parent)                          Device B (child)
─────────────────                          ────────────────
Private Key A                              Private Key B
Public Key A                               Public Key B
     │                                          │
     │ 1. Fetch Public Key B                   │
     │────────────────────────────────────────>│
     │                                          │
     │ 2. Encrypt with Public Key B            │
     │    (only Private Key B can decrypt)     │
     │                                          │
     │ 3. Send encrypted payload                │
     │─────────> Blind Relay ─────────────────>│
     │           (sees only 🔒)                 │
     │                                          │
     │                                4. Decrypt with Private Key B
     │                                          │

```text
**Key Properties:**

- **Forward Secrecy:** Compromising one message doesn't compromise others
- **Authentication:** Receiver can verify sender
- **Integrity:** Tampering detected automatically

---

## Reference Design (NOT implemented in TypeScript)

> ⚠️ El archivo `src/lib/crypto/simpleE2E.ts` que este documento describía **no existe**. El código de abajo es un diseño de referencia aspiracional. La implementación vigente está en Rust: `rust-sidecar-core/src/modules/crypto_envelope.rs` + `blind_relay.rs`.

### Intended file (never committed): `src/lib/crypto/simpleE2E.ts`

This was meant to be a **production-ready implementation** using the W3C Web Crypto API standard. It implements real E2E encryption with:

- **ECDH-P256** for asymmetric key exchange
- **AES-256-GCM** for symmetric payload encryption with authentication
- **Forward secrecy** via ephemeral key pairs per message
- **Authenticated encryption** (built-in GCM tag validation)

```typescript
export async function encryptPayload(data: any, recipientPublicKey: string): Promise<Uint8Array> {
  // PRODUCTION: Uses Web Crypto API with ECDH-P256 + AES-256-GCM
  // Generates ephemeral sender keypair for forward secrecy
  const ephemeralSenderPair = await generateKeyPair();
  const aesKey = await deriveSharedAesKey(ephemeralSenderPair.privateKey, recipientPublicKey);
  // ... AES-256-GCM encryption with 96-bit IV
}

```text
**✅ SECURE:** Uses standard Web Crypto API, audited by browser vendors.

---

## Reference Implementation (Web Crypto API — design only, NOT in repo)

### Key Generation (Reference Design)

Each device generates a key pair **once** when first installed:

```typescript
export async function generateKeyPair(): Promise<{
  publicKey: string;
  privateKey: string;
}> {
  const subtle = getSubtleCrypto();

  const keyPair = await subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true, // extractable
    ['deriveKey', 'deriveBits']
  );

  const spkiBuffer = await subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8Buffer = await subtle.exportKey('pkcs8', keyPair.privateKey);

  return {
    publicKey: bufferToBase64(spkiBuffer),
    privateKey: bufferToBase64(pkcs8Buffer),
  };
}

```text
**Storage:**

- **Public key:** Store in database (users table, column `public_key`)
- **Private key:** Store in browser `IndexedDB` or device secure storage (NEVER send to server)

### Encryption (Reference Design)

```typescript
export async function encryptPayload(data: any, recipientPublicKey: string): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  const jsonStr = JSON.stringify(data);
  const encodedData = new TextEncoder().encode(jsonStr);

  const iv = getRandomValues(new Uint8Array(12)); // 96-bit IV for AES-GCM

  // ECDH key derivation with ephemeral sender keypair for forward secrecy
  const ephemeralSenderPair = await generateKeyPair();
  const aesKey = await deriveSharedAesKey(ephemeralSenderPair.privateKey, recipientPublicKey);

  const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encodedData);

  // Package: 12-byte IV + Ephemeral Public Key Len (2 bytes) + Ephemeral Public Key + Ciphertext
  const ephemeralPubBytes = base64ToBuffer(ephemeralSenderPair.publicKey);
  const pubLen = ephemeralPubBytes.length;

  const totalLen = 12 + 2 + pubLen + cipherBuffer.byteLength;
  const result = new Uint8Array(totalLen);

  result.set(iv, 0);
  result[12] = (pubLen >> 8) & 0xff;
  result[13] = pubLen & 0xff;
  result.set(ephemeralPubBytes, 14);
  result.set(new Uint8Array(cipherBuffer), 14 + pubLen);

  return result;
}

```text
**What happens:**

- Message is encrypted with recipient's public key via ECDH
- Ephemeral sender keypair provides forward secrecy
- Only the holder of the matching private key can decrypt
- Relay sees only random bytes (no metadata, no content)

### Decryption (Reference Design)

```typescript
export async function decryptPayload(
  encryptedBytes: Uint8Array | number[],
  privateKey: string,
  publicKey: string
): Promise<any> {
  const subtle = getSubtleCrypto();
  const bytes =
    encryptedBytes instanceof Uint8Array ? encryptedBytes : new Uint8Array(encryptedBytes);

  const iv = bytes.slice(0, 12);

  // Extract ephemeral public key from envelope
  const pubLen = (bytes[12] << 8) | bytes[13];
  const ephemeralPubBytes = bytes.slice(14, 14 + pubLen);
  const ephemeralPubBase64 = bufferToBase64(ephemeralPubBytes);
  const ciphertext = bytes.slice(14 + pubLen);

  // Derive shared key and decrypt
  const aesKey = await deriveSharedAesKey(privateKey, ephemeralPubBase64);
  const decryptedBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);

  const jsonStr = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(jsonStr);
}

```text
### Step 5: Integration with Blind Relay

```typescript
// src/lib/blindRelayClient.ts
import { encryptPayload, decryptPayload } from './crypto/e2e';

class BlindRelayClient {
  async sendEncrypted(toDeviceId: string, data: any, recipientPublicKey: string) {
    // 1. Encrypt payload (only recipient can decrypt)
    const encrypted = await encryptPayload(data, recipientPublicKey);

    // 2. Create envelope
    const envelope = {
      message_id: crypto.randomUUID(),
      from_device_id: this.deviceId,
      to_device_id: toDeviceId,
      timestamp: new Date().toISOString(),
      encrypted_payload: Array.from(encrypted), // Convert to JSON-serializable
      message_type: 'sync_request',
    };

    // 3. Send via WebSocket
    this.ws.send(JSON.stringify(envelope));
  }

  async onMessage(handler: (data: any) => void) {
    this.ws.onmessage = async (event) => {
      const envelope = JSON.parse(event.data);

      // Decrypt payload (only we can do this)
      const decrypted = await decryptPayload(
        new Uint8Array(envelope.encrypted_payload),
        this.privateKey,
        this.publicKey
      );

      handler(decrypted);
    };
  }
}

```text
---

## Security Considerations

### 1. Key Management

**Private keys must NEVER:**

- Be sent to backend
- Be logged
- Be stored in localStorage (use IndexedDB with encryption wrapper)
- Be transmitted over WebSocket

**Public keys:**

- Can be stored in database
- Can be shared openly
- Should have expiration dates (rotate every 6-12 months)

### 2. Forward Secrecy

Current implementation uses **sealed boxes** (one-way encryption). For perfect forward secrecy, consider:

- **Signal Protocol** (complex, gold standard)
- **Double Ratchet** (used by WhatsApp, Signal)
- **X3DH** (Extended Triple Diffie-Hellman)

**Tradeoff:** More security = more complexity. Sealed boxes are sufficient for MVP.

### 3. Authentication

Sealed boxes are **anonymous** (recipient doesn't know sender). To add authentication:

```typescript
// Use crypto_box instead of crypto_box_seal
const encrypted = sodium.crypto_box_easy(
  message,
  nonce,
  recipientPublicKey,
  senderPrivateKey // Authenticates sender
);

```text
### 4. Metadata Leakage

Even with E2E encryption, metadata is visible to relay:

- Device IDs (who talks to whom)
- Timestamps (when)
- Message size (how much data)
- Message frequency (how often)

**Mitigation:**

- Use device IDs that don't reveal identity
- Pad message sizes to standard lengths
- Add dummy messages to obscure frequency

---

## Testing E2E Encryption

### Unit Test

```typescript
import { generateKeyPair, encryptPayload, decryptPayload } from './crypto/e2e';

test('E2E encryption works', async () => {
  // Generate keys for two devices
  const aliceKeys = await generateKeyPair();
  const bobKeys = await generateKeyPair();

  // Alice sends encrypted message to Bob
  const message = { curfew: { start: '22:00', end: '07:00' } };
  const encrypted = await encryptPayload(message, bobKeys.publicKey);

  // Bob decrypts
  const decrypted = await decryptPayload(encrypted, bobKeys.privateKey, bobKeys.publicKey);

  expect(decrypted).toEqual(message);
});

test('Cannot decrypt without correct key', async () => {
  const aliceKeys = await generateKeyPair();
  const bobKeys = await generateKeyPair();
  const eveKeys = await generateKeyPair(); // Attacker

  const message = { secret: 'data' };
  const encrypted = await encryptPayload(message, bobKeys.publicKey);

  // Eve tries to decrypt with her own keys
  await expect(decryptPayload(encrypted, eveKeys.privateKey, eveKeys.publicKey)).rejects.toThrow();
});

```text
### Integration Test

```typescript
test('Blind relay cannot read encrypted messages', async () => {
  // 1. Create relay session
  const { session_id } = await createRelaySession(['device_a', 'device_b']);

  // 2. Generate keys
  const deviceAKeys = await generateKeyPair();
  const deviceBKeys = await generateKeyPair();

  // 3. Device A encrypts and sends
  const sensitiveData = { password: '123456' };
  const encrypted = await encryptPayload(sensitiveData, deviceBKeys.publicKey);

  // 4. Relay sees only bytes
  expect(encrypted).toBeInstanceOf(Uint8Array);
  expect(encrypted.toString()).not.toContain('password');
  expect(encrypted.toString()).not.toContain('123456');

  // 5. Device B can decrypt
  const decrypted = await decryptPayload(encrypted, deviceBKeys.privateKey, deviceBKeys.publicKey);
  expect(decrypted.password).toBe('123456');
});

```text
---

## Audit Checklist

For external security auditors:

- [ ] **Key Generation:** Uses crypto_box_keypair() from libsodium
- [ ] **Encryption:** Uses crypto_box_seal() (or crypto_box_easy for authenticated)
- [ ] **Decryption:** Uses crypto_box_seal_open()
- [ ] **Private Key Storage:** Never sent to server, stored in secure device storage
- [ ] **Public Key Distribution:** Via authenticated API calls
- [ ] **Nonce Handling:** Generated fresh for each message (if using crypto_box_easy)
- [ ] **Message Integrity:** Authenticated encryption (built into libsodium)
- [ ] **Replay Protection:** Message IDs checked for duplicates
- [ ] **Forward Secrecy:** (Optional) Implement session keys that expire

---

## Performance

### Benchmarks (libsodium.js on modern devices)

| Operation          | Time  | Notes                   |
| ------------------ | ----- | ----------------------- |
| Key generation     | ~10ms | Once per device install |
| Encryption (1KB)   | ~1ms  | Per message             |
| Decryption (1KB)   | ~1ms  | Per message             |
| Encryption (100KB) | ~15ms | Large payloads          |

**Recommendation:** Encrypt only sensitive data. Non-sensitive metadata (timestamps, device IDs) can remain plaintext for routing.

---

## Migration Plan

### Phase 1: Simple E2E (Current Sprint)

- Use libsodium sealed boxes
- One key pair per device
- No forward secrecy
- **Goal:** Prove relay is blind

### Phase 2: Enhanced Security (Q3 2026)

- Add message authentication
- Implement key rotation
- Add replay protection
- **Goal:** Production-grade security

### Phase 3: Perfect Forward Secrecy (Q4 2026)

- Implement Signal Protocol or Double Ratchet
- Session keys that expire
- Post-compromise security
- **Goal:** State-of-the-art privacy

---

## Resources

### Libraries

- **libsodium.js**: [https://github.com/jedisct1/libsodium.js](https://github.com/jedisct1/libsodium.js)
- **TweetNaCl.js** (alternative, smaller): [https://github.com/dchest/tweetnacl-js](https://github.com/dchest/tweetnacl-js)
- **Signal Protocol** (advanced): [https://github.com/signalapp/libsignal](https://github.com/signalapp/libsignal)

### Learning

- **Practical Cryptography for Developers**: [https://cryptobook.nakov.com/](https://cryptobook.nakov.com/)
- **libsodium documentation**: [https://doc.libsodium.org/](https://doc.libsodium.org/)
- **Signal Protocol spec**: [https://signal.org/docs/](https://signal.org/docs/)

### Audit Firms

- **Trail of Bits**: [https://www.trailofbits.com/](https://www.trailofbits.com/)
- **NCC Group**: [https://www.nccgroup.com/](https://www.nccgroup.com/)
- **Cure53**: [https://cure53.de/](https://cure53.de/)

---

## FAQ

### Why libsodium and not OpenSSL?

- **Simpler API:** libsodium has sane defaults, hard to misuse
- **Modern algorithms:** Uses ChaCha20-Poly1305, X25519
- **Audited:** Extensively audited by security community
- **Cross-platform:** Works in browser (WASM) and Node.js

### Can ByeBut decrypt messages if ordered by government?

**No.** We don't have the private keys. Only family devices have them.

This is a feature, not a bug. It's also a potential legal risk in some jurisdictions.

### What if a device is lost/stolen?

- **Parent device:** Revoke it from another parent device, generate new keys
- **Child device:** Revoke from parent device, require re-pairing

Device revocation is immediate (relay blocks messages from revoked device_id).

### What about key backup?

**Option 1 (simple):** User exports keys, stores in password manager
**Option 2 (advanced):** Split key with Shamir Secret Sharing, store shards separately
**Option 3 (enterprise):** Escrow with institution's HSM (optional, opt-in)

---

## Next Steps

1. ~~Implementar E2E en TypeScript~~ — **ya resuelto en Rust**: `crypto_envelope.rs` (AES-256-GCM + Ed25519 + anti-replay) y `blind_relay.rs` son la implementación vigente del blind relay.
2. **Pendiente real:** exponer/consumir el envelope Rust desde el cliente web si se requiere E2E en browser (hoy el E2E vive device-to-device vía sidecar).
3. **Security audit** por firma externa sobre `crypto_envelope.rs` (Q3 2026)

---

**Last updated:** 2026-07-22
**Next review:** After implementing libsodium integration
````
