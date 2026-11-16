import { describe, it, expect, vi, beforeAll } from 'vitest';

// Force the heuristic path: Ollama unreachable
beforeAll(() => {
  process.env.OLLAMA_URL = 'http://localhost:9';
});

import { interpretPrompt } from './promptInterpreter.js';
import { GeneratorEngine } from './generatorEngine.js';

describe('PromptInterpreter — heuristic fallback', () => {
  it('produces a valid blueprint when LLM is unavailable', async () => {
    const result = await interpretPrompt('app de turnos para peluquería con reservas online');
    expect(result.source).toBe('heuristic');
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.blueprint.name.length).toBeGreaterThan(0);
    expect(result.blueprint.entities.length).toBeGreaterThan(0);
    expect(result.blueprint.pages.length).toBeGreaterThan(0);
    expect(result.blueprint.endpoints.length).toBeGreaterThan(0);
  });

  it('detects booking domain from Spanish keywords', async () => {
    const result = await interpretPrompt('sistema de reservas para restaurante');
    expect(result.blueprint.domain).toBe('booking');
    expect(result.blueprint.entities[0].name).toBe('appointment');
  });

  it('only emits whitelisted capabilities', async () => {
    const result = await interpretPrompt('tienda online de productos');
    const supported = new Set(GeneratorEngine.getSupportedCapabilityIds());
    for (const cap of result.blueprint.capabilities) {
      expect(supported.has(cap.id)).toBe(true);
    }
  });

  it('synthesizes CRUD endpoints per entity', async () => {
    const result = await interpretPrompt('panel para gestionar clientes');
    const paths = result.blueprint.endpoints.map((e) => `${e.method} ${e.path}`);
    expect(paths).toContain('GET /api/accounts');
    expect(paths).toContain('POST /api/accounts');
    expect(paths).toContain('DELETE /api/accounts/:id');
  });

  it('rejects too-short prompts', async () => {
    await expect(interpretPrompt('hi')).rejects.toThrow('at least 5 characters');
  });
});
