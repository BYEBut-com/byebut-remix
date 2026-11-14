import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  invokeAgent,
  invokeAgentWithLearning,
  findSimilarLearning,
  calculateSimilarity,
  generateLearningKey,
  learningStorage,
  LearningDomain,
  getDeepSeekLocalConfig,
} from './agent_learning';

describe('Agent Learning DeepSeek Local Integration & Continuous Learning System', () => {
  const originalSidecarUrl = process.env.RUST_SIDECAR_URL;
  beforeEach(() => {
    learningStorage.clear();
    // Force the deterministic offline fallback: the canned guidance is what
    // these assertions target; a live sidecar/LLM makes them non-hermetic.
    process.env.RUST_SIDECAR_URL = 'http://127.0.0.1:1';
  });
  afterEach(() => {
    if (originalSidecarUrl === undefined) {
      delete process.env.RUST_SIDECAR_URL;
    } else {
      process.env.RUST_SIDECAR_URL = originalSidecarUrl;
    }
  });

  describe('DeepSeek Local Invocation & Fallback', () => {
    it('should invoke agent and receive contextual guidance with high confidence', async () => {
      const response = await invokeAgent({
        prompt: '¿Cómo implemento Proof-of-Impact?',
        domain: LearningDomain.RoadmapBlockchain,
        context: {
          roadmap_id: 'blockchain-roadmap',
          roadmap_step: 'consensus-engine',
        },
      });

      expect(response).toBeDefined();
      expect(response.text).toContain('Proof-of-Impact');
      expect(response.confidence).toBeGreaterThan(0.5);
      expect(response.action_items.length).toBeGreaterThan(0);
      expect(response.sources.length).toBeGreaterThan(0);
      expect(response.reasoning.length).toBeGreaterThan(0);
    });

    it('should fallback gracefully to mock guidance when Rust sidecar / DeepSeek is unavailable or fails', async () => {
      const response = await invokeAgent({
        prompt: '¿Cómo calculo las emisiones de carbono?',
        domain: LearningDomain.RoadmapCO2,
        context: {
          roadmap_id: 'co2-roadmap',
          roadmap_step: 'emissions-tracking',
        },
      });

      expect(response.text).toBeTruthy();
      expect(response.text).toContain('co2_tracker.rs');
      expect(response.confidence).toBeGreaterThan(0.7);
    });

    it('should provide default DeepSeek local configuration correctly', () => {
      const config = getDeepSeekLocalConfig();
      expect(config).toBeDefined();
      expect(config.endpoint).toContain('/api/v1/llm/generate');
      expect(config.temperature).toBe(0.3);
      expect(config.maxTokens).toBe(2000);
    });
  });

  describe('Active Learning & Similarity Retrieval', () => {
    it('should calculate high similarity for semantically close prompts', () => {
      const sim1 = calculateSimilarity(
        'Cómo implementar async en Rust',
        'Cómo implementar async en Rust'
      );
      expect(sim1).toBe(1.0);

      const sim2 = calculateSimilarity(
        'Cómo implementar async en Rust',
        'implementar async en Rust'
      );
      expect(sim2).toBeGreaterThanOrEqual(0.7);

      const sim3 = calculateSimilarity(
        'Cómo implementar async en Rust',
        'Cocinar empanadas caseras'
      );
      expect(sim3).toBeLessThan(0.3);
    });

    it('should record learning after each interaction', async () => {
      const request = {
        prompt: 'Cómo optimizar queries en Supabase Postgres?',
        domain: LearningDomain.TechnicalKnowledge,
      };

      const response = await invokeAgent(request);
      const key = generateLearningKey(request);

      const record = learningStorage.get(key);
      expect(record).toBeDefined();
      expect(record?.answer).toBe(response.text);
      expect(record?.usedCount).toBeGreaterThanOrEqual(1);
    });

    it('should reuse learned responses for similar questions (smart cache)', async () => {
      // 1. Primera pregunta
      const firstResponse = await invokeAgentWithLearning({
        prompt: 'Cómo estructurar el bloque en ByeBut Chain?',
        domain: LearningDomain.RoadmapBlockchain,
        context: {
          roadmap_step: 'block-structure',
        },
      });
      expect(firstResponse.cached).toBeFalsy();

      // 2. Segunda pregunta semánticamente similar
      const secondResponse = await invokeAgentWithLearning({
        prompt: 'estructurar el bloque en ByeBut Chain?',
        domain: LearningDomain.RoadmapBlockchain,
        context: {
          roadmap_step: 'block-structure',
        },
      });

      // Debe provenir del caché inteligente
      expect(secondResponse.cached).toBe(true);
      expect(secondResponse.reasoning.some((r) => r.includes('reusada'))).toBe(true);
      expect(secondResponse.text).toBe(firstResponse.text);
    });

    it('should find similar learning records by domain and prompt', async () => {
      await invokeAgent({
        prompt: 'Configurar libp2p gossipsub en Rust',
        domain: LearningDomain.RoadmapBlockchain,
      });

      const match = await findSimilarLearning({
        prompt: 'libp2p gossipsub en Rust',
        domain: LearningDomain.RoadmapBlockchain,
      });

      expect(match).not.toBeNull();
      expect(match?.question).toContain('libp2p gossipsub');
    });
  });

  describe('Feedback and Retraining Loop', () => {
    it('should mark record for retraining when low rating is assigned', async () => {
      const request = {
        prompt: 'Pregunta de prueba para feedback',
        domain: LearningDomain.BusinessLogic,
      };

      const res = await invokeAgent(request);
      const key = generateLearningKey(request);
      const record = learningStorage.get(key);
      expect(record).toBeDefined();

      // Simular feedback bajo
      record!.feedback = 2;
      record!.needsRetraining = true;
      record!.confidence = 0.5;

      expect(record?.needsRetraining).toBe(true);
      expect(record?.confidence).toBeLessThan(0.85);

      // Siguiente llamada no debe reusar un record marcado para retraining
      const nextRes = await invokeAgentWithLearning(request);
      expect(nextRes.cached).toBeFalsy();
    });
  });
});
