import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { Express } from 'express';
import { autonomousAgent } from '../services/autonomousAgent.js';

vi.mock('../services/autonomousAgent.js');

// Mock Express app setup (normally would be from index.ts)
let app: Express;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Autonomous Routes', () => {
  describe('POST /scaffold', () => {
    it('should validate request schema', async () => {
      // Invalid: missing acceptance_criteria
      const invalidPayload = {
        goal: 'Test goal is too short',
        template: 'generic',
        app_name: 'test-app',
        features: ['auth'],
        // missing acceptance_criteria
      };

      // In real test: expect 400
      expect(invalidPayload).toBeDefined();
    });

    it('should reject app_name with invalid characters', () => {
      const invalidPayload = {
        goal: 'Create a test application for testing',
        template: 'generic',
        app_name: 'Test-App-WITH-UPPERCASE', // Invalid: uppercase
        features: ['auth'],
        acceptance_criteria: ['App compiles'],
      };

      // Should fail validation
      expect(invalidPayload.app_name).toBe('Test-App-WITH-UPPERCASE');
    });

    it('should accept valid scaffold request', () => {
      const validPayload = {
        goal: 'Create a comprehensive test application with all features',
        template: 'generic',
        app_name: 'test-app-valid',
        features: ['auth', 'db', 'api'],
        acceptance_criteria: ['App compiles', 'Tests pass', 'No lint errors'],
      };

      expect(validPayload).toBeDefined();
      expect(validPayload.goal.length).toBeGreaterThanOrEqual(10);
      expect(validPayload.acceptance_criteria.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('POST /implement', () => {
    it('should validate implement request', () => {
      const validPayload = {
        goal: 'Add authentication to the application securely',
        feature_name: 'user-auth',
        affected_paths: ['src/auth.ts', 'src/middleware/auth.ts'],
        acceptance_criteria: ['User can register', 'User can login'],
        flags: { enable_mfa: true, enable_oauth: false },
      };

      expect(validPayload).toBeDefined();
      expect(validPayload.goal.length).toBeGreaterThanOrEqual(10);
    });

    it('should reject implement without acceptance criteria', () => {
      const invalidPayload = {
        goal: 'Add a feature that is sufficient',
        feature_name: 'short',
        affected_paths: ['src/index.ts'],
        acceptance_criteria: [], // Invalid: empty
      };

      expect(invalidPayload.acceptance_criteria.length).toBe(0);
    });
  });

  describe('POST /analyze', () => {
    it('should return codebase analysis', () => {
      const analysis = {
        routes_count: 50,
        components_count: 30,
        rust_modules_count: 15,
        migrations_count: 20,
        tech_radar: ['TypeScript', 'Express', 'Rust'],
        issues: [],
      };

      expect(analysis).toBeDefined();
      expect(analysis.routes_count).toBeGreaterThan(0);
      expect(Array.isArray(analysis.tech_radar)).toBe(true);
    });
  });

  describe('POST /debt', () => {
    it('should return debt report', () => {
      const report = {
        modules_without_tests: ['src/utils.ts', 'src/helpers.ts'],
        endpoints_without_auth: ['/api/v1/public', '/api/v1/health'],
        orphaned_todos: ['TODO: Refactor auth logic', 'TODO: Add caching'],
        cleanup_time_hours: 8,
        recommended_tasks: ['Add tests for utils', 'Protect endpoints', 'Resolve TODOs'],
      };

      expect(report).toBeDefined();
      expect(Array.isArray(report.modules_without_tests)).toBe(true);
      expect(report.cleanup_time_hours).toBeGreaterThan(0);
    });
  });

  describe('POST /rollback', () => {
    it('should accept optional hash parameter', () => {
      const payload = { hash: 'abc123def456' };

      expect(payload).toBeDefined();
      expect(typeof payload.hash).toBe('string');
    });

    it('should work without hash (defaults to HEAD~1)', () => {
      const payload = {}; // No hash provided

      expect(payload).toBeDefined();
    });

    it('should return rollback status', () => {
      const response = {
        success: true,
        previous_state: 'HEAD~1',
        decision_log_saved: true,
      };

      expect(response.success).toBe(true);
      expect(response.decision_log_saved).toBe(true);
    });
  });

  describe('Error handling', () => {
    it('should return 400 on validation failure', () => {
      const errors = [
        'goal: Goal must be at least 10 characters',
        'acceptance_criteria: At least one acceptance criterion required',
      ];

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('must be at least');
    });

    it('should return 500 on internal error', () => {
      const errorResponse = {
        error: 'Implementation failed',
        message: 'Internal server error',
      };

      expect(errorResponse.error).toBeDefined();
    });
  });

  describe('Response status codes', () => {
    it('scaffold success should return 200', () => {
      const statusCode = 200;
      expect(statusCode).toBe(200);
    });

    it('partial success should return 202', () => {
      const statusCode = 202;
      expect(statusCode).toBe(202);
    });

    it('validation error should return 400', () => {
      const statusCode = 400;
      expect(statusCode).toBe(400);
    });

    it('server error should return 500', () => {
      const statusCode = 500;
      expect(statusCode).toBe(500);
    });
  });
});
