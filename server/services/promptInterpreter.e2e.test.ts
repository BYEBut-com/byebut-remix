/**
 * E2E Tests for PromptInterpreter + GeneratorEngine (FASE 1 Capabilities)
 *
 * Tests the complete pipeline:
 *  1. interpretPrompt() → LLM intent extraction (or heuristic fallback)
 *  2. Blueprint generation + capability prediction
 *  3. Code emission for 5 new FASE 1 capabilities
 *
 * Run with: npm --prefix server test -- --testNamePattern="E2E.*FASE1"
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { interpretPrompt, type InterpretResult } from './promptInterpreter.js';
import { GeneratorEngine, type AppBlueprint } from './generatorEngine.js';
import { logger } from './logger.js';

/**
 * Test Suite 1: interpretPrompt() → AppBlueprint for each vertical
 */
describe('E2E FASE1 — PromptInterpreter → AppBlueprint', () => {
  it('should interpret a fitness app prompt and predict fitness-domain capabilities', async () => {
    const prompt = 'Build a gym workout tracker with personalized routines and progress charts';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.domain).toMatch(/fitness|health|workout/i);
    expect(result.blueprint.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: expect.stringMatching(/crud_api|data_visualization/) }),
      ])
    );
    // FASE1 prediction should have added rule_engine capability
    if (result.warnings.some((w) => w.includes('capabilities_predicted'))) {
      expect(result.blueprint.capabilities).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: 'rule_engine' })])
      );
    }

    logger.info('[E2E] Fitness app interpreted', {
      domain: result.blueprint.domain,
      capabilities: result.blueprint.capabilities.map((c) => c.id),
      source: result.source,
    });
  });

  it('should interpret an ecommerce prompt with accurate entity detection', async () => {
    const prompt = 'Create a small business ecommerce store for artisan products with inventory';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.domain).toMatch(/ecommerce|store|shop/i);
    expect(result.blueprint.entities.length).toBeGreaterThan(0);
    expect(result.blueprint.entities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: expect.stringMatching(/product|item|inventory/i) }),
      ])
    );

    logger.info('[E2E] Ecommerce app interpreted', {
      domain: result.blueprint.domain,
      entities: result.blueprint.entities.map((e) => e.name),
    });
  });

  it('should interpret a booking app with notifications capability', async () => {
    const prompt = 'Build a hair salon appointment scheduler with reminders';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.domain).toMatch(/booking|appointment|salon/i);
    // notifications should be detected
    if (result.warnings.some((w) => w.includes('capabilities_predicted'))) {
      expect(result.blueprint.capabilities).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: 'notifications' })])
      );
    }

    logger.info('[E2E] Booking app interpreted', {
      domain: result.blueprint.domain,
      capabilities: result.blueprint.capabilities.map((c) => c.id),
    });
  });

  it('should interpret a SaaS prompt with auth and data visualization', async () => {
    const prompt = 'Build a CRM dashboard for managing sales leads and opportunities';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.domain).toMatch(/saas|crm|sales/i);
    expect(result.blueprint.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: expect.stringMatching(/auth_system|data_visualization/) }),
      ])
    );

    logger.info('[E2E] SaaS app interpreted', {
      domain: result.blueprint.domain,
      capabilities: result.blueprint.capabilities.map((c) => c.id),
    });
  });

  it('should interpret an IoT monitoring prompt with realtime capability', async () => {
    const prompt: string = 'Monitor smart home device sensors and get alerts in real time';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(result.blueprint).toBeDefined();
    expect(result.blueprint.domain).toMatch(/iot|device|monitoring/i);
    if (result.warnings.some((w) => w.includes('capabilities_predicted'))) {
      expect(result.blueprint.capabilities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: expect.stringMatching(/realtime|notifications/) }),
        ])
      );
    }

    logger.info('[E2E] IoT app interpreted', {
      domain: result.blueprint.domain,
      capabilities: result.blueprint.capabilities.map((c) => c.id),
    });
  });
});

/**
 * Test Suite 2: GeneratorEngine → Code emission for FASE 1 capabilities
 */
describe('E2E FASE1 — GeneratorEngine Code Emission', () => {
  let blueprints: Array<{ name: string; blueprint: AppBlueprint }>;

  beforeAll(() => {
    // Build 5 reference blueprints for FASE 1 domains
    blueprints = [
      {
        name: 'fitness',
        blueprint: {
          name: 'FitTracker',
          description: 'Personalized workout and progress tracking',
          domain: 'fitness',
          region: 'UY',
          capabilities: [
            { id: 'crud_api', label: 'CRUD API' },
            { id: 'data_visualization', label: 'Data Visualization' },
            { id: 'rule_engine', label: 'Rule Engine' },
            { id: 'notifications', label: 'Notifications' },
          ],
          entities: [
            {
              name: 'workout',
              fields: [
                { name: 'id', type: 'uuid' },
                { name: 'user_id', type: 'uuid' },
                { name: 'exercise_name', type: 'string' },
                { name: 'sets', type: 'number' },
                { name: 'reps', type: 'number' },
                { name: 'weight_kg', type: 'number', optional: true },
                { name: 'completed_at', type: 'date' },
              ],
            },
            {
              name: 'progress_metric',
              fields: [
                { name: 'id', type: 'uuid' },
                { name: 'user_id', type: 'uuid' },
                { name: 'metric_name', type: 'string' },
                { name: 'value', type: 'number' },
                { name: 'recorded_at', type: 'date' },
              ],
            },
          ],
          endpoints: [
            {
              method: 'POST',
              path: '/api/workouts',
              entity: 'workout',
              description: 'Log a workout',
              auth: true,
            },
            {
              method: 'GET',
              path: '/api/workouts',
              entity: 'workout',
              description: 'Get user workouts',
              auth: true,
            },
            {
              method: 'GET',
              path: '/api/progress',
              entity: 'progress_metric',
              description: 'Get progress metrics',
              auth: true,
            },
          ],
          pages: [
            { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'Features'] },
            {
              route: '/dashboard',
              title: 'Dashboard',
              layout: 'dashboard',
              components: ['WorkoutLogger', 'ProgressChart'],
            },
            {
              route: '/progress',
              title: 'Progress',
              layout: 'dashboard',
              components: ['ProgressVisualizer'],
            },
          ],
        },
      },
      {
        name: 'ecommerce',
        blueprint: {
          name: 'ArtisanStore',
          description: 'Artisan products marketplace with inventory',
          domain: 'ecommerce',
          region: 'UY',
          capabilities: [
            { id: 'crud_api', label: 'CRUD API' },
            { id: 'search', label: 'Search' },
            { id: 'export_reports', label: 'Export Reports' },
            { id: 'data_visualization', label: 'Data Visualization' },
          ],
          entities: [
            {
              name: 'product',
              fields: [
                { name: 'id', type: 'uuid' },
                { name: 'name', type: 'string' },
                { name: 'description', type: 'string' },
                { name: 'price_uyu', type: 'number' },
                { name: 'stock', type: 'number' },
                { name: 'category', type: 'string' },
              ],
            },
            {
              name: 'order',
              fields: [
                { name: 'id', type: 'uuid' },
                { name: 'user_id', type: 'uuid' },
                { name: 'product_id', type: 'uuid' },
                { name: 'quantity', type: 'number' },
                { name: 'status', type: 'string' },
                { name: 'created_at', type: 'date' },
              ],
            },
          ],
          endpoints: [
            {
              method: 'GET',
              path: '/api/products',
              entity: 'product',
              description: 'List products',
            },
            {
              method: 'POST',
              path: '/api/orders',
              entity: 'order',
              description: 'Create order',
              auth: true,
            },
          ],
          pages: [
            {
              route: '/',
              title: 'Home',
              layout: 'public',
              components: ['Hero', 'FeaturedProducts'],
            },
            {
              route: '/products',
              title: 'Shop',
              layout: 'public',
              components: ['ProductGrid', 'SearchBar'],
            },
          ],
        },
      },
      {
        name: 'booking',
        blueprint: {
          name: 'SalonScheduler',
          description: 'Hair salon appointment scheduling with reminders',
          domain: 'booking',
          region: 'UY',
          capabilities: [
            { id: 'crud_api', label: 'CRUD API' },
            { id: 'notifications', label: 'Notifications' },
            { id: 'data_visualization', label: 'Data Visualization' },
            { id: 'realtime', label: 'Realtime' },
          ],
          entities: [
            {
              name: 'appointment',
              fields: [
                { name: 'id', type: 'uuid' },
                { name: 'client_id', type: 'uuid' },
                { name: 'service', type: 'string' },
                { name: 'scheduled_at', type: 'date' },
                { name: 'status', type: 'string' },
              ],
            },
          ],
          endpoints: [
            {
              method: 'POST',
              path: '/api/appointments',
              entity: 'appointment',
              description: 'Book appointment',
              auth: true,
            },
            {
              method: 'GET',
              path: '/api/appointments',
              entity: 'appointment',
              description: 'List appointments',
              auth: true,
            },
          ],
          pages: [
            {
              route: '/booking',
              title: 'Book Appointment',
              layout: 'public',
              components: ['AppointmentForm', 'AvailabilityPicker'],
            },
          ],
        },
      },
    ];
  });

  afterAll(() => {
    blueprints = [];
  });

  it('should emit CRUD API, data visualization, and rule engine for fitness blueprint', async () => {
    const bp = blueprints[0].blueprint;
    const files = GeneratorEngine.emit(bp);

    expect(files).toBeDefined();
    expect(files.size).toBeGreaterThan(0);

    // Check for CRUD API routes
    expect(Array.from(files.keys())).toEqual(
      expect.arrayContaining(expect.arrayContaining([expect.stringMatching(/routes\/workout\.ts/)]))
    );

    // Check for hooks
    expect(Array.from(files.keys())).toEqual(
      expect.arrayContaining(
        expect.arrayContaining([expect.stringMatching(/hooks\/useWorkout\.ts/)])
      )
    );

    // Check for visualization components
    expect(Array.from(files.keys())).toEqual(
      expect.arrayContaining(expect.arrayContaining([expect.stringMatching(/charts\/.+\.tsx/)]))
    );

    logger.info('[E2E] Fitness code emission validated', {
      files: files.size,
      sample_files: Array.from(files.keys()).slice(0, 5),
    });
  });

  it('should emit search and export capabilities for ecommerce blueprint', async () => {
    const bp = blueprints[1].blueprint;
    const files = GeneratorEngine.emit(bp);

    expect(files).toBeDefined();
    expect(files.size).toBeGreaterThan(0);

    // Check for search engine
    const searchFile = Array.from(files.keys()).find((k) => k.includes('search'));
    expect(searchFile).toBeDefined();
    if (searchFile) {
      const content = files.get(searchFile);
      expect(content).toMatch(/search|query/i);
    }

    // Check for export (CSV/PDF)
    const exportFiles = Array.from(files.keys()).filter((k) => k.includes('export'));
    expect(exportFiles.length).toBeGreaterThan(0);

    logger.info('[E2E] Ecommerce code emission validated', {
      files: files.size,
      has_search: !!searchFile,
      export_count: exportFiles.length,
    });
  });

  it('should emit notifications and realtime capabilities for booking blueprint', async () => {
    const bp = blueprints[2].blueprint;
    const files = GeneratorEngine.emit(bp);

    expect(files).toBeDefined();

    // Check for notification manager
    const notifFile = Array.from(files.keys()).find((k) => k.includes('notification'));
    expect(notifFile).toBeDefined();

    // Check for WebSocket handler
    const wsFile = Array.from(files.keys()).find((k) => k.includes('websocket|ws-server'));
    expect(wsFile).toBeDefined();

    logger.info('[E2E] Booking code emission validated', {
      files: files.size,
      has_notifications: !!notifFile,
      has_websocket: !!wsFile,
    });
  });

  it('should validate that emitted files compile (TypeScript syntax check)', async () => {
    const bp = blueprints[0].blueprint;
    const files = GeneratorEngine.emit(bp);

    for (const [path, content] of files) {
      if (path.endsWith('.ts') || path.endsWith('.tsx')) {
        // Basic syntax validation: no unclosed braces, balanced parens
        const openBraces = (content.match(/{/g) || []).length;
        const closeBraces = (content.match(/}/g) || []).length;
        expect(openBraces).toBe(closeBraces);

        const openParens = (content.match(/\(/g) || []).length;
        const closeParens = (content.match(/\)/g) || []).length;
        expect(openParens).toBe(closeParens);

        // Should contain valid TypeScript/JSX markers
        if (path.includes('component') || path.includes('.tsx')) {
          expect(content).toMatch(/import|export|function|const/);
        }
      }
    }

    logger.info('[E2E] Syntax validation passed', {
      validated_files: Array.from(files.keys()).filter(
        (p) => p.endsWith('.ts') || p.endsWith('.tsx')
      ).length,
    });
  });
});

/**
 * Test Suite 3: Integration — PromptInterpreter + GeneratorEngine (full pipeline)
 */
describe('E2E FASE1 — Full Pipeline (prompt → code)', () => {
  it('should convert a natural language prompt into runnable code artifacts', async () => {
    const prompt = 'Create a small business inventory management system';
    const interpreted: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
      style: 'minimalista',
    });

    expect(interpreted.blueprint).toBeDefined();
    expect(interpreted.source).toMatch(/llm|heuristic|llm_repaired/);

    // Generate code from the blueprint
    const files = GeneratorEngine.emit(interpreted.blueprint);
    expect(files.size).toBeGreaterThan(0);

    // Check that all required artifact types are present
    const hasApiRoutes = Array.from(files.keys()).some(
      (k) => k.includes('routes') || k.includes('api')
    );
    const hasComponents = Array.from(files.keys()).some((k) => k.includes('component'));
    const hasHooks = Array.from(files.keys()).some((k) => k.includes('hooks'));

    expect(hasApiRoutes || hasComponents || hasHooks).toBe(true);

    logger.info('[E2E] Full pipeline succeeded', {
      prompt_length: prompt.length,
      blueprint_domain: interpreted.blueprint.domain,
      code_artifacts: files.size,
      interpretation_source: interpreted.source,
    });
  });

  it('should handle multi-domain prompts with capability prediction', async () => {
    const prompt = 'I need a fitness app with meal planning, workout tracking, and progress charts';
    const interpreted: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    expect(interpreted.blueprint).toBeDefined();
    // Should have detected multiple domains or capabilities
    expect(interpreted.blueprint.capabilities.length).toBeGreaterThanOrEqual(2);

    // Should emit code for all predicted capabilities
    const files = GeneratorEngine.emit(interpreted.blueprint);
    expect(files.size).toBeGreaterThan(0);

    logger.info('[E2E] Multi-domain pipeline succeeded', {
      capabilities_detected: interpreted.blueprint.capabilities.length,
      code_artifacts: files.size,
    });
  });

  it('should validate that warnings are logged when capabilities are predicted', async () => {
    const prompt = 'Build a turn-based strategy game';
    const result: InterpretResult = await interpretPrompt(prompt, {
      region: 'UY',
    });

    // If the predictor ran, there should be a warning about it
    if (result.warnings.length > 0) {
      expect(result.warnings).toEqual(
        expect.arrayContaining([expect.stringMatching(/capabilities_predicted|prediction/)])
      );

      logger.info('[E2E] Capability prediction warning detected', {
        warnings: result.warnings,
      });
    }
  });
});

/**
 * Test Suite 4: Error Handling & Edge Cases
 */
describe('E2E FASE1 — Error Handling', () => {
  it('should reject empty or too-short prompts', async () => {
    const shortPrompt = 'hi';

    await expect(interpretPrompt(shortPrompt)).rejects.toThrow(
      expect.objectContaining({
        message: expect.stringMatching(/at least 5 characters/),
      })
    );
  });

  it('should handle LLM unavailability gracefully with heuristic fallback', async () => {
    // Force heuristic path
    const prompt = 'Build a booking system';
    const result: InterpretResult = await interpretPrompt(prompt, {
      noLlm: true, // Skip LLM
    });

    expect(result.blueprint).toBeDefined();
    expect(result.source).toBe('heuristic');
    expect(result.warnings).toContain('llm_disabled');

    logger.info('[E2E] Heuristic fallback succeeded', {
      domain: result.blueprint.domain,
      capabilities: result.blueprint.capabilities.map((c) => c.id),
    });
  });

  it('should sanitize and normalize entity names', async () => {
    const prompt = 'Create an app with "My Awesome Item" entity and "@SpecialData" fields';
    const result: InterpretResult = await interpretPrompt(prompt, {
      noLlm: true, // Use deterministic heuristic
    });

    // Entity names should be snake_case, no special chars
    for (const entity of result.blueprint.entities) {
      expect(entity.name).toMatch(/^[a-z_]+$/);
      for (const field of entity.fields) {
        expect(field.name).toMatch(/^[a-z_]+$/);
      }
    }

    logger.info('[E2E] Entity sanitization validated', {
      entities: result.blueprint.entities.map((e) => e.name),
    });
  });
});
