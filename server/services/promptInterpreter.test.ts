import { describe, it, expect, vi } from 'vitest';

// Force the heuristic path: Ollama unreachable. Debe correr ANTES del import
// del módulo — OLLAMA_URL y LLM_TIMEOUT_MS se leen a nivel módulo.
vi.hoisted(() => {
  process.env.OLLAMA_URL = 'http://localhost:9';
  process.env.STUDIO_LLM_TIMEOUT_MS = '500';
});

import { interpretPrompt } from './promptInterpreter.js';
import {
  DOMAIN_BLUEPRINTS,
  detectDomainBlueprint,
  inferHeuristicCapabilities,
  parseReferenceHtml,
} from './dominio-heuristics.js';

describe('PromptInterpreter — heuristic domain fallback', () => {
  it('produces a valid blueprint when LLM is unavailable', async () => {
    const result = await interpretPrompt('app de turnos para peluquería con reservas online', {
      noLlm: true,
      skipScrape: true,
    });
    expect(result.source).toBe('heuristic');
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.blueprint.name.length).toBeGreaterThan(0);
    expect(result.blueprint.entities.length).toBeGreaterThan(0);
    expect(result.blueprint.pages.length).toBeGreaterThan(0);
    expect(result.blueprint.endpoints.length).toBeGreaterThan(0);
  });

  it('detects family domain for "dashboard familiar" with specific entities and pages', async () => {
    const result = await interpretPrompt('dashboard familiar', { noLlm: true, skipScrape: true });
    expect(result.blueprint.domain).toBe('family');
    const entityNames = result.blueprint.entities.map((e) => e.name);
    expect(entityNames).toContain('FamilyMember');
    expect(entityNames).toContain('ScreenSession');
    expect(entityNames).toContain('CarbonFootprint');
    expect(entityNames).toContain('ByeToken');
    const routes = result.blueprint.pages.map((p) => p.route);
    expect(routes).toEqual(['/', '/dashboard', '/screen-time', '/carbon']);
  });

  it('detects logistics domain for "como Uber" with booking_system, maps, data_visualization', async () => {
    const result = await interpretPrompt('quiero una app como Uber', {
      noLlm: true,
      skipScrape: true,
    });
    expect(result.blueprint.domain).toBe('logistics');
    const entityNames = result.blueprint.entities.map((e) => e.name);
    expect(entityNames).toContain('Shipment');
    expect(entityNames).toContain('Route');
    expect(entityNames).toContain('Driver');
    const capIds = result.blueprint.capabilities.map((c) => c.id);
    expect(capIds).toContain('booking_system');
    expect(capIds).toContain('maps');
    expect(capIds).toContain('data_visualization');
  });

  it('detects real-estate domain for "como AirBnB"', async () => {
    const detection = detectDomainBlueprint('una plataforma como AirBnB');
    expect(detection.domainDef?.domain).toBe('real-estate');
    expect(detection.confidence).toBeGreaterThanOrEqual(0.6);
  });

  it('detects all 10 registered domains', () => {
    const expectedDomains = [
      'family',
      'school',
      'healthcare',
      'e-commerce',
      'saas',
      'real-estate',
      'events',
      'logistics',
      'finance',
      'community',
    ];
    for (const domain of expectedDomains) {
      expect(DOMAIN_BLUEPRINTS[domain]).toBeDefined();
      expect(DOMAIN_BLUEPRINTS[domain].entities.length).toBeGreaterThanOrEqual(3);
      expect(DOMAIN_BLUEPRINTS[domain].pages.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('falls back to saas base blueprint (not "Mi App" / "item") for generic prompt', async () => {
    const result = await interpretPrompt('hacer una app', { noLlm: true, skipScrape: true });
    expect(result.blueprint.domain).toBe('saas');
    expect(result.blueprint.name).not.toBe('Mi App');
    const entityNames = result.blueprint.entities.map((e) => e.name.toLowerCase());
    expect(entityNames).not.toContain('item');
  });

  it('infers heuristic capabilities from keywords', () => {
    const caps = inferHeuristicCapabilities('sistema con gráficos, pagos y reservas online');
    expect(caps).toContain('data_visualization');
    expect(caps).toContain('mercadopago_integration');
    expect(caps).toContain('booking_system');
  });

  it('parses navigation links and landing/seo capabilities from reference HTML', () => {
    const html = `
      <html>
        <head><meta name="description" content="Sample app"></head>
        <body>
          <header class="hero">
            <nav>
              <a href="/explore">Explore</a>
              <a href="/hosts">Hosts</a>
              <a href="/help">Help</a>
            </nav>
          </header>
          <section class="features">Great features</section>
        </body>
      </html>
    `;
    const parsed = parseReferenceHtml(html, 'airbnb', 'https://www.airbnb.com');
    expect(parsed.pages.map((p) => p.route)).toEqual(['/explore', '/hosts', '/help']);
    expect(parsed.capabilities).toContain('landing_only');
    expect(parsed.capabilities).toContain('seo_advanced');
  });

  it('synthesizes CRUD endpoints per entity', async () => {
    const result = await interpretPrompt('dashboard familiar', { noLlm: true, skipScrape: true });
    const paths = result.blueprint.endpoints.map((e) => `${e.method} ${e.path}`);
    expect(paths).toContain('GET /api/FamilyMembers');
    expect(paths).toContain('POST /api/FamilyMembers');
    expect(paths).toContain('DELETE /api/FamilyMembers/:id');
  });

  it('rejects too-short prompts', async () => {
    await expect(interpretPrompt('hi')).rejects.toThrow('at least 5 characters');
  });
});
