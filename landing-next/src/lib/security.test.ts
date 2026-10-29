/**
 * Security Utilities Tests
 */

import { describe, it, expect } from 'vitest';
import { sanitizeInput, validateEmail, validatePassword, sanitizeUrl } from './security';

describe('sanitizeInput', () => {
  it('should remove script tags', () => {
    const input = '<script>alert("xss")</script>Hello';
    const result = sanitizeInput(input);
    expect(result).not.toContain('<script>');
    expect(result).toContain('Hello');
  });

  it('should remove javascript: protocol', () => {
    const input = 'javascript:alert("xss")';
    const result = sanitizeInput(input);
    expect(result).not.toContain('javascript:');
  });

  it('should remove on* event handlers', () => {
    const input = '<div onclick="alert()">Click</div>';
    const result = sanitizeInput(input);
    expect(result).not.toContain('onclick');
  });

  it('should allow safe text', () => {
    const input = 'Hello World';
    const result = sanitizeInput(input);
    expect(result).toBe('Hello World');
  });
});

describe('validateEmail', () => {
  it('should accept valid email', () => {
    expect(validateEmail('test@example.com')).toBe(true);
    expect(validateEmail('user.name+tag@domain.co.uk')).toBe(true);
  });

  it('should reject invalid email', () => {
    expect(validateEmail('invalid')).toBe(false);
    expect(validateEmail('test@')).toBe(false);
    expect(validateEmail('@example.com')).toBe(false);
  });

  it('should reject dangerous patterns', () => {
    expect(validateEmail('test@example.com<script>')).toBe(false);
    expect(validateEmail('test..example.com')).toBe(false);
  });
});

describe('validatePassword', () => {
  it('should accept strong password', () => {
    const result = validatePassword('StrongP@ssw0rd!');
    expect(result.valid).toBe(true);
    expect(result.strength).toBe('strong');
  });

  it('should reject short password', () => {
    const result = validatePassword('Short1!');
    expect(result.valid).toBe(false);
  });

  it('should reject common passwords', () => {
    const result = validatePassword('password123');
    expect(result.valid).toBe(false);
  });
});

describe('sanitizeUrl', () => {
  it('should allow http and https', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
    expect(sanitizeUrl('http://example.com')).toBe('http://example.com');
  });

  it('should reject dangerous protocols', () => {
    expect(() => sanitizeUrl('javascript:alert(1)')).toThrow();
    expect(() => sanitizeUrl('data:text/html,<script>')).toThrow();
  });
});
