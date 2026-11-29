import { describe, it, expect, vi, beforeEach } from 'vitest';
import { predictorBridge } from './predictorBridge.js';
import axios from 'axios';

vi.mock('axios');

// requestPredictionSidecar hace `await powerEnsure()` (fetch real al power
// governor :8084) antes de cada axios.post. Ese await vuelve no determinístico
// el orden de las llamadas en Promise.all (prepareExecutionContext) y metía
// latencia de red real en tests. Se mockea: URL → servicio no gobernado.
vi.mock('./powerGovernor.js', () => ({
  powerEnsure: vi.fn(async () => null),
  powerServiceForUrl: vi.fn(() => null),
  powerTouch: vi.fn(),
  powerTouchUrl: vi.fn(),
  withPowerWake: vi.fn(async (_url: string, fn: () => Promise<unknown>) => fn()),
}));

describe('PredictorBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('analyze', () => {
    it('should analyze code and return prediction with sidecar_available:true', async () => {
      const mockResponse = {
        data: {
          prediction: 'Add error handling',
          confidence: 0.85,
          risks: ['Missing validation'],
          suggestions: ['Add try-catch'],
          approved: true,
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const result = await predictorBridge.analyze('function test() {}', 'src/test.ts', 'feature');

      expect(result.confidence).toBe(0.85);
      expect(result.approved).toBe(true);
      expect(result.sidecar_available).toBe(true);
      expect(result.risks).toContain('Missing validation');
    });

    it('should return approved:false and sidecar_available:false on timeout', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('timeout'));

      const result = await predictorBridge.analyze('function test() {}', 'src/test.ts', 'feature');

      expect(result.confidence).toBe(0);
      // CRITICAL: approved must be false when sidecar is unavailable
      // Callers must not interpret this as "no risks found"
      expect(result.approved).toBe(false);
      expect(result.sidecar_available).toBe(false);
      expect(result.risks).toEqual([]);
    });

    it('should handle network errors gracefully with sidecar_available:false', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('Network error'));

      const result = await predictorBridge.analyze('code', 'path', 'feature');

      expect(result).toBeDefined();
      expect(result.approved).toBe(false);
      expect(result.sidecar_available).toBe(false);
    });
  });

  describe('suggestModules', () => {
    it('should suggest modules for goal', async () => {
      const mockResponse = {
        data: {
          modules: ['auth', 'validation'],
          confidence: 0.9,
          rationale: 'Goal requires authentication',
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const result = await predictorBridge.suggestModules('Create user auth', {
        template: 'generic',
      });

      expect(result.modules).toContain('auth');
      expect(result.confidence).toBe(0.9);
    });

    it('should return empty suggestion on timeout', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('timeout'));

      const result = await predictorBridge.suggestModules('Goal', {});

      expect(result.modules).toEqual([]);
      expect(result.confidence).toBe(0);
    });
  });

  describe('assessRisk', () => {
    it('should assess risk level', async () => {
      const mockResponse = {
        data: {
          risk_level: 'medium',
          score: 45,
          issues: ['Needs review'],
          recommendations: ['Add tests'],
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const result = await predictorBridge.assessRisk('function test() {}', 'feature');

      expect(result.risk_level).toBe('medium');
      expect(result.score).toBe(45);
    });

    it('should return score:-1 sentinel and unavailable recommendation on error', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('error'));

      const result = await predictorBridge.assessRisk('code', 'feature');

      // score -1 is the sentinel for "not computed" — callers must not treat as medium risk
      expect(result.score).toBe(-1);
      expect(result.risk_level).toBe('medium');
      expect(result.recommendations).toContain('Risk assessment unavailable — sidecar unreachable');
    });
  });

  describe('prepareExecutionContext', () => {
    it('should build the approved execution context for autonomous dispatch', async () => {
      vi.mocked(axios.post)
        .mockResolvedValueOnce({
          data: {
            prediction: 'Low-risk change',
            confidence: 0.83,
            risks: [],
            suggestions: ['Keep the change narrow'],
            approved: true,
          },
        })
        .mockResolvedValueOnce({
          data: {
            modules: ['auth', 'db'],
            confidence: 0.9,
            rationale: 'Auth and persistence are required',
          },
        })
        .mockResolvedValueOnce({
          data: {
            risk_level: 'low',
            score: 18,
            issues: [],
            recommendations: ['Add tests'],
          },
        });

      const result = await predictorBridge.prepareExecutionContext({
        task_id: 'task-42',
        goal: 'Add auth for the dashboard',
        feature_type: 'feature',
        target_files: ['src/auth.ts'],
        context: { owner: 'platform' },
      });

      expect(result.approved).toBe(true);
      expect(result.modules).toEqual(['auth', 'db']);
      expect(result.risk_level).toBe('low');
      expect(result.context.feature_type).toBe('feature');
    });

    it('should produce approved:false when sidecar is down', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('Connection refused'));

      const result = await predictorBridge.prepareExecutionContext({
        task_id: 'task-offline',
        goal: 'Some goal',
        feature_type: 'feature',
      });

      // analyze returns approved:false on error → execution context must be NOT approved
      expect(result.approved).toBe(false);
    });
  });

  describe('healthCheck', () => {
    it('should return true on healthy Rust sidecar', async () => {
      // healthCheck calls GET /health
      vi.mocked(axios.get).mockResolvedValue({ status: 200 });

      const result = await predictorBridge.healthCheck();

      expect(result).toBe(true);
    });

    it('should return false on error', async () => {
      vi.mocked(axios.get).mockRejectedValue(new Error('Connection refused'));

      const result = await predictorBridge.healthCheck();

      expect(result).toBe(false);
    });
  });
});
