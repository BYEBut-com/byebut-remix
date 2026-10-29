/**
 * Age Verification Middleware Tests
 * Tests para verificación de edad COPPA & GDPR
 */

import { describe, it, expect } from 'vitest';
import {
  isEligibleForService,
  isAdult,
  requiresAgeVerification,
  calculateAge,
} from './ageVerification.js';

describe('Age Verification Middleware', () => {
  describe('Age calculation functions', () => {
    it('should calculate age correctly for adult', () => {
      const birthDate = new Date('2000-01-01');
      const age = calculateAge(birthDate);
      expect(age).toBeGreaterThan(18);
    });

    it('should calculate age correctly for minor', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 10);
      const age = calculateAge(birthDate);
      expect(age).toBe(10);
    });

    it('should handle edge case of birthday today', () => {
      const today = new Date();
      const birthDate = new Date(today.getFullYear() - 20, today.getMonth(), today.getDate());
      const age = calculateAge(birthDate);
      expect(age).toBe(20);
    });

    it('should handle edge case of birthday tomorrow', () => {
      const today = new Date();
      const birthDate = new Date(today.getFullYear() - 20, today.getMonth(), today.getDate() + 1);
      const age = calculateAge(birthDate);
      expect(age).toBe(19);
    });
  });

  describe('isEligibleForService', () => {
    it('should return true for users above minimum age', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 15);
      expect(isEligibleForService(birthDate)).toBe(true);
    });

    it('should return false for users below minimum age', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 10);
      expect(isEligibleForService(birthDate)).toBe(false);
    });

    it('should return true for users exactly at minimum age', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 13);
      expect(isEligibleForService(birthDate)).toBe(true);
    });
  });

  describe('isAdult', () => {
    it('should return true for adults', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 20);
      expect(isAdult(birthDate)).toBe(true);
    });

    it('should return false for minors', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 15);
      expect(isAdult(birthDate)).toBe(false);
    });

    it('should return true for users exactly 18', () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 18);
      expect(isAdult(birthDate)).toBe(true);
    });
  });

  describe('requiresAgeVerification', () => {
    it('should return true for restricted features', () => {
      expect(requiresAgeVerification('premium_features')).toBe(true);
      expect(requiresAgeVerification('payments')).toBe(true);
      expect(requiresAgeVerification('social_sharing')).toBe(true);
    });

    it('should return false for unrestricted features', () => {
      expect(requiresAgeVerification('basic_features')).toBe(false);
      expect(requiresAgeVerification('profile_view')).toBe(false);
    });
  });

  describe('middleware exports', () => {
    it('should export required middleware functions', () => {
      // These functions exist in the module even if we don't test them fully
      expect(calculateAge).toBeDefined();
      expect(isEligibleForService).toBeDefined();
      expect(isAdult).toBeDefined();
      expect(requiresAgeVerification).toBeDefined();
    });
  });
});
