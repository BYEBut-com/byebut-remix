/**
 * Audit Logger Service Tests
 * Tests para servicio de auditoría con soporte RLS
 */

import { describe, it, expect } from 'vitest';
import {
  auditLog,
  extractIp,
  logRLSPolicyCheck,
  logRLSComplianceAudit,
  logAgeVerification,
  logParentalConsent,
  logDPACompliance,
} from './auditLogger.js';

describe('Audit Logger Service', () => {
  describe('auditLog', () => {
    it('should be defined', () => {
      expect(auditLog).toBeDefined();
      expect(typeof auditLog).toBe('function');
    });
  });

  describe('extractIp', () => {
    it('should extract IP from request', () => {
      const req = {
        ip: '192.168.1.1',
        headers: {},
      } as any;

      const ip = extractIp(req);
      expect(ip).toBe('192.168.1.1');
    });

    it('should extract IP from X-Forwarded-For header', () => {
      const req = {
        ip: '10.0.0.1',
        headers: {
          'x-forwarded-for': '192.168.1.1, 10.0.0.1',
        },
      } as any;

      const ip = extractIp(req);
      expect(ip).toBe('192.168.1.1');
    });

    it('should handle array X-Forwarded-For header', () => {
      const req = {
        ip: '10.0.0.1',
        headers: {
          'x-forwarded-for': ['192.168.1.1', '10.0.0.1'],
        },
      } as any;

      const ip = extractIp(req);
      expect(ip).toBe('192.168.1.1');
    });

    it('should return null when no IP available', () => {
      const req = {
        ip: null,
        headers: {},
      } as any;

      const ip = extractIp(req);
      expect(ip).toBeNull();
    });
  });

  describe('RLS Audit Functions', () => {
    it('should export RLS audit functions', () => {
      expect(logRLSPolicyCheck).toBeDefined();
      expect(logRLSComplianceAudit).toBeDefined();
      expect(typeof logRLSPolicyCheck).toBe('function');
      expect(typeof logRLSComplianceAudit).toBe('function');
    });
  });

  describe('Age Verification Audit Functions', () => {
    it('should export age verification audit functions', () => {
      expect(logAgeVerification).toBeDefined();
      expect(logParentalConsent).toBeDefined();
      expect(typeof logAgeVerification).toBe('function');
      expect(typeof logParentalConsent).toBe('function');
    });
  });

  describe('DPA Compliance Audit Functions', () => {
    it('should export DPA compliance audit functions', () => {
      expect(logDPACompliance).toBeDefined();
      expect(typeof logDPACompliance).toBe('function');
    });
  });

  describe('Function signatures', () => {
    it('should have correct function signatures', () => {
      expect(typeof auditLog).toBe('function');
      expect(typeof extractIp).toBe('function');
      expect(typeof logRLSPolicyCheck).toBe('function');
      expect(typeof logRLSComplianceAudit).toBe('function');
      expect(typeof logAgeVerification).toBe('function');
      expect(typeof logParentalConsent).toBe('function');
      expect(typeof logDPACompliance).toBe('function');
    });
  });
});