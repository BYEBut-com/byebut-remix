import { describe, it, expect, vi, beforeEach } from 'vitest';
import { autonomousAgent } from './autonomousAgent.js';
import { fileHandler } from './fileHandler.js';
import { predictorBridge } from './predictorBridge.js';
import { verificationPipeline } from './verificationPipeline.js';

vi.mock('./fileHandler.js');
vi.mock('./predictorBridge.js');
vi.mock('./verificationPipeline.js');

describe('AutonomousAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('scaffoldApp', () => {
    it('should scaffold app with success status', async () => {
      vi.mocked(fileHandler.scaffold).mockResolvedValue(undefined);
      vi.mocked(predictorBridge.suggestModules).mockResolvedValue({
        modules: ['auth', 'db'],
        confidence: 0.9,
        rationale: 'Suggested modules',
      });
      vi.mocked(verificationPipeline.verify).mockResolvedValue({
        passed: true,
        steps: [],
        summary: 'All passed',
        totalDurationMs: 100,
      });
      vi.mocked(fileHandler.getChangeLog).mockReturnValue([
        { path: 'app/src', action: 'created' },
      ]);

      const result = await autonomousAgent.scaffoldApp({
        goal: 'Create a test application',
        template: 'generic',
        app_name: 'test-app',
        features: ['auth', 'db'],
        acceptance_criteria: ['Compiles', 'Tests pass'],
      });

      expect(result.status).toBe('success');
      expect(result.execution_id).toBeDefined();
      expect(result.timeline.length).toBeGreaterThan(0);
      expect(result.app_path).toContain('test-app');
    });

    it('should record timeline events', async () => {
      vi.mocked(fileHandler.scaffold).mockResolvedValue(undefined);
      vi.mocked(predictorBridge.suggestModules).mockResolvedValue({
        modules: [],
        confidence: 0,
        rationale: '',
      });
      vi.mocked(verificationPipeline.verify).mockResolvedValue({
        passed: true,
        steps: [],
        summary: '',
        totalDurationMs: 50,
      });
      vi.mocked(fileHandler.getChangeLog).mockReturnValue([]);

      const result = await autonomousAgent.scaffoldApp({
        goal: 'Test scaffolding',
        template: 'generic',
        app_name: 'test-app-2',
        features: [],
        acceptance_criteria: [],
      });

      expect(result.timeline).toContainEqual(
        expect.objectContaining({
          step: 'scaffold_start',
          status: 'started',
        })
      );

      expect(result.timeline).toContainEqual(
        expect.objectContaining({
          step: expect.stringContaining('scaffold'),
          status: expect.stringMatching(/completed|failed/),
        })
      );
    });

    it('should handle scaffold failure', async () => {
      vi.mocked(fileHandler.scaffold).mockRejectedValue(new Error('Scaffold failed'));

      const result = await autonomousAgent.scaffoldApp({
        goal: 'Test',
        template: 'generic',
        app_name: 'fail-app',
        features: [],
        acceptance_criteria: [],
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('Scaffold failed');
      expect(result.timeline.length).toBeGreaterThan(0);
    });
  });

  describe('implementFeature', () => {
    it('should implement feature with predictor analysis', async () => {
      vi.mocked(predictorBridge.analyze).mockResolvedValue({
        prediction: 'Implement auth',
        confidence: 0.8,
        risks: [],
        suggestions: [],
        approved: true,
      });

      vi.mocked(verificationPipeline.verify).mockResolvedValue({
        passed: true,
        steps: [],
        summary: '',
        totalDurationMs: 100,
      });

      const result = await autonomousAgent.implementFeature({
        goal: 'Add authentication',
        feature_name: 'auth-feature',
        affected_paths: ['src/auth.ts'],
        acceptance_criteria: ['User can login'],
      });

      expect(result.status).toBe('success');
      expect(result.predictor_analysis).toBeDefined();
      expect(result.predictor_analysis?.confidence).toBe(0.8);
    });

    it('should warn if predictor detects risks', async () => {
      vi.mocked(predictorBridge.analyze).mockResolvedValue({
        prediction: '',
        confidence: 0.5,
        risks: ['Missing error handling', 'No RLS validation'],
        suggestions: [],
        approved: false,
      });

      vi.mocked(verificationPipeline.verify).mockResolvedValue({
        passed: true,
        steps: [],
        summary: '',
        totalDurationMs: 100,
      });

      const result = await autonomousAgent.implementFeature({
        goal: 'Add feature',
        feature_name: 'risky-feature',
        affected_paths: ['src/index.ts'],
        acceptance_criteria: [],
      });

      expect(result.timeline).toContainEqual(
        expect.objectContaining({
          status: 'warning',
        })
      );
    });
  });

  describe('analyzeCodebase', () => {
    it('should return codebase analysis', async () => {
      const analysis = await autonomousAgent.analyzeCodebase();

      expect(analysis).toBeDefined();
      expect(analysis.routes_count).toBeGreaterThanOrEqual(0);
      expect(analysis.components_count).toBeGreaterThanOrEqual(0);
      expect(analysis.rust_modules_count).toBeGreaterThanOrEqual(0);
      expect(analysis.migrations_count).toBeGreaterThanOrEqual(0);
      expect(Array.isArray(analysis.tech_radar)).toBe(true);
      expect(Array.isArray(analysis.issues)).toBe(true);
    });
  });

  describe('reportDebt', () => {
    it('should return debt report', async () => {
      const report = await autonomousAgent.reportDebt();

      expect(report).toBeDefined();
      expect(Array.isArray(report.modules_without_tests)).toBe(true);
      expect(Array.isArray(report.endpoints_without_auth)).toBe(true);
      expect(Array.isArray(report.orphaned_todos)).toBe(true);
      expect(typeof report.cleanup_time_hours).toBe('number');
      expect(Array.isArray(report.recommended_tasks)).toBe(true);
    });
  });

  describe('rollback', () => {
    it('should rollback files', async () => {
      vi.mocked(fileHandler.rollbackFiles).mockResolvedValue(undefined);

      const result = await autonomousAgent.rollback('abc123');

      expect(result.success).toBe(true);
      expect(result.previous_state).toContain('abc123');
      expect(result.decision_log_saved).toBeDefined();
    });

    it('should handle rollback error', async () => {
      vi.mocked(fileHandler.rollbackFiles).mockRejectedValue(new Error('Rollback failed'));

      const result = await autonomousAgent.rollback();

      expect(result.success).toBe(false);
    });
  });
});
