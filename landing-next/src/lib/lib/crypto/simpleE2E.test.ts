/**
 * ByeBut Remix - E2E Encryption Tests - Buffer utilities only
 */

import { describe, it, expect } from 'vitest';
import {
  bufferToBase64,
  base64ToBuffer
} from './simpleE2E';

describe('simpleE2E - Utility Functions', () => {
  it('should convert buffer to base64 and back', () => {
    const original = new Uint8Array([1, 2, 3, 4, 5]);
    const base64 = bufferToBase64(original);
    const decoded = base64ToBuffer(base64);
    
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('should handle empty buffer', () => {
    const empty = new Uint8Array([]);
    const base64 = bufferToBase64(empty);
    const decoded = base64ToBuffer(base64);
    
    expect(decoded.length).toBe(0);
  });

  it('should handle binary data correctly', () => {
    const binaryData = new Uint8Array([0x00, 0xFF, 0x7F, 0x80, 0x12, 0x34]);
    const base64 = bufferToBase64(binaryData);
    const decoded = base64ToBuffer(base64);
    
    expect(Array.from(decoded)).toEqual(Array.from(binaryData));
  });

  it('should handle large binary data', () => {
    const largeBinary = new Uint8Array(1000);
    for (let i = 0; i < largeBinary.length; i++) {
      largeBinary[i] = i % 256;
    }
    
    const base64 = bufferToBase64(largeBinary);
    const decoded = base64ToBuffer(base64);
    
    expect(Array.from(decoded)).toEqual(Array.from(largeBinary));
  });

  it('should handle single byte', () => {
    const singleByte = new Uint8Array([0x42]);
    const base64 = bufferToBase64(singleByte);
    const decoded = base64ToBuffer(base64);
    
    expect(Array.from(decoded)).toEqual([0x42]);
  });

  it('should handle unicode characters in string', () => {
    const encoder = new TextEncoder();
    const unicodeStr = 'Hello 世界 🌍 Ñoño';
    const data = encoder.encode(unicodeStr);
    const base64 = bufferToBase64(data);
    const decoded = base64ToBuffer(base64);
    const decodedStr = new TextDecoder().decode(decoded);
    
    expect(decodedStr).toBe(unicodeStr);
  });
});