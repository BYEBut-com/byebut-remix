import { describe, it, expect, vi, beforeEach } from 'vitest';
import { predictorBridge } from './predictorBridge.js';
import axios from 'axios';

vi.mock('axios');

describe('PredictorBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('analyze', () => {
    it('should analyze code and return prediction', async () => {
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
      expect(result.risks).toContain('Missing validation');
    });

    it('should return fallback on timeout', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('timeout'));

      const result = await predictorBridge.analyze('function test() {}', 'src/test.ts', 'feature');

      expect(result.confidence).toBe(0);
      expect(result.approved).toBe(true); // Fallback allows to proceed
      expect(result.risks).toEqual([]);
    });

    it('should handle network errors gracefully', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('Network error'));

      const result = await predictorBridge.analyze('code', 'path', 'feature');

      expect(result).toBeDefined();
      expect(result.approved).toBe(true);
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

    it('should default to medium risk on error', async () => {
      vi.mocked(axios.post).mockRejectedValue(new Error('error'));

      const result = await predictorBridge.assessRisk('code', 'feature');

      expect(result.risk_level).toBe('medium');
      expect(result.score).toBe(50);
    });
  });

  describe('healthCheck', () => {
    it('should return true on healthy Rust sidecar', async () => {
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
