/**
 * Additional Crypto Tests - Buffer utilities only
 */

import { describe, it, expect } from 'vitest';
import { bufferToBase64, base64ToBuffer } from './simpleE2E';

describe('simpleE2E - Additional Buffer Tests', () => {
  it('should handle null bytes', () => {
    const data = new Uint8Array([0x00, 0x00, 0x00, 0x00]);
    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);

    expect(Array.from(decoded)).toEqual(Array.from(data));
  });

  it('should handle high bytes', () => {
    const data = new Uint8Array([0xff, 0xfe, 0xfd, 0xfc]);
    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);

    expect(Array.from(decoded)).toEqual(Array.from(data));
  });

  it('should handle mixed content', () => {
    const data = new Uint8Array([
      0x48,
      0x65,
      0x6c,
      0x6c,
      0x6f, // "Hello"
      0x20,
      0x57,
      0x6f,
      0x72,
      0x6c,
      0x64, // "World"
    ]);
    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);

    const str = new TextDecoder().decode(decoded);
    expect(str).toBe('Hello World');
  });

  it('should preserve data integrity for large payloads', () => {
    const data = new Uint8Array(10000);
    for (let i = 0; i < data.length; i++) {
      data[i] = (i * 7 + 13) % 256;
    }

    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);

    expect(decoded.length).toBe(10000);
    expect(decoded[0]).toBe(13);
    expect(decoded[9999]).toBe((9999 * 7 + 13) % 256);
  });

  it('should roundtrip json-like data', () => {
    const obj = { message: 'test', number: 42, bool: true };
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify(obj));

    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);
    const decodedObj = JSON.parse(new TextDecoder().decode(decoded));

    expect(decodedObj).toEqual(obj);
  });
});
