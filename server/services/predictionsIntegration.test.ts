/**
 * Predictions Integration Tests
 * Verifies that PredictionsIntegrationManager interacts cleanly with the prediction sidecar
 * and handles graceful degradation when the sidecar is offline.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PredictionsIntegrationManager } from './predictionsIntegration.js';
import * as predictionSidecar from './predictionSidecar.js';

describe('PredictionsIntegrationManager', () => {
  let manager: PredictionsIntegrationManager;

  beforeEach(() => {
    vi.restoreAllMocks();
    manager = new PredictionsIntegrationManager();
  });

  it('should initialize with all 7 prediction engines enabled and available', () => {
    const engines = manager.getEngines();
    expect(engines.length).toBe(7);

    const expectedEngines = [
      'code_analysis',
      'predictions',
      'insights',
      'workflow',
      'creativity',
      'technology',
      'market',
    ];

    expect(engines.map((e) => e.name)).toEqual(expectedEngines);
    for (const engine of engines) {
      expect(engine.enabled).toBe(true);
      expect(engine.available).toBe(true);
    }
  });

  it('should analyze app using live prediction sidecar response', async () => {
    vi.spyOn(predictionSidecar, 'requestPredictionSidecar').mockImplementation(
      async (_method, path) => {
        const engineName = path.split('/')[4];
        return {
          engine: engineName,
          confidence: 0.88,
          insights: [`Insight for ${engineName}`],
          suggestions: [`Suggestion for ${engineName}`],
          warnings: [],
          metrics: { sample_metric: 42 },
        };
      }
    );

    const request = {
      app_id: 'test-app-123',
      blueprint: { name: 'E-commerce App' },
      generated_files: {
        'index.ts': 'console.log("hello world");',
      },
    };

    const analysis = await manager.analyzeApp(request);

    expect(analysis.app_id).toBe('test-app-123');
    expect(analysis.available_engine_count).toBe(7);
    expect(analysis.unavailable_engine_count).toBe(0);
    expect(analysis.overall_confidence).toBeCloseTo(0.88, 2);
    expect(analysis.engines.length).toBe(7);

    for (const engineResult of analysis.engines) {
      expect(engineResult.engine_status).toBe('ok');
      expect(engineResult.confidence).toBe(0.88);
      expect(engineResult.insights.length).toBeGreaterThan(0);
      expect(engineResult.suggestions.length).toBeGreaterThan(0);
    }
  });

  it('should gracefully degrade with engine_status: "error" when sidecar is offline', async () => {
    vi.spyOn(predictionSidecar, 'requestPredictionSidecar').mockRejectedValue(
      new Error('Prediction sidecar unavailable')
    );

    const request = {
      app_id: 'offline-app-123',
      blueprint: {},
      generated_files: {},
    };

    const analysis = await manager.analyzeApp(request);

    expect(analysis.app_id).toBe('offline-app-123');
    expect(analysis.available_engine_count).toBe(7);
    // Overall confidence is null when all active engines encounter errors
    expect(analysis.overall_confidence).toBeNull();

    for (const engineResult of analysis.engines) {
      expect(engineResult.engine_status).toBe('error');
      expect(engineResult.confidence).toBeNull();
      expect(engineResult.warnings).toContain('Prediction sidecar unavailable');
    }
  });
});
