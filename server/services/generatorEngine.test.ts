/**
 * Generator Engine Tests
 * Validates the Universal Generator Engine produces valid file structures
 * for both legacy templates and custom AppBlueprints.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { GeneratorEngine, TemplateType, AppBlueprint } from './generatorEngine';

// ============================================================================
// LEGACY TEMPLATE TESTS (backward compatibility)
// ============================================================================

describe('GeneratorEngine — Legacy Templates', () => {
  const templates: TemplateType[] = ['wellness', 'parental', 'co2'];

  templates.forEach((template) => {
    describe(`${template} template`, () => {
      let files: Map<string, string>;

      beforeAll(async () => {
        files = await GeneratorEngine.generateApp(template, {
          app_name: 'Test App',
          description: 'Test Description',
          region: template === 'co2' ? 'ES' : 'global',
          features: [],
          customization: {
            primary_color: '#3b82f6',
            secondary_color: '#8b5cf6',
          },
        });
      });

      it('should generate files', () => {
        expect(files.size).toBeGreaterThan(0);
      });

      it('should include package.json', () => {
        expect(files.has('package.json')).toBe(true);
      });

      it('should include tsconfig.json', () => {
        expect(files.has('tsconfig.json')).toBe(true);
      });

      it('should include Next.js entry files', () => {
        expect(files.has('app/layout.tsx')).toBe(true);
        expect(files.has('app/page.tsx')).toBe(true);
      });

      it('should include Express backend structure', () => {
        expect(files.has('backend/package.json')).toBe(true);
        expect(files.has('backend/src/index.ts')).toBe(true);
        expect(files.has('backend/src/db.ts')).toBe(true);
        expect(files.has('backend/migrations/001_initial_schema.sql')).toBe(true);
      });

      it('should include Rust stub', () => {
        expect(files.has('rust-features/Cargo.toml')).toBe(true);
        expect(files.has('rust-features/src/lib.rs')).toBe(true);
      });

      it('should include README', () => {
        expect(files.has('README.md')).toBe(true);
      });

      it('should include environment example', () => {
        expect(files.has('.env.example')).toBe(true);
      });

      it('package.json should be valid JSON', () => {
        const pkg = JSON.parse(files.get('package.json')!);
        expect(pkg.name).toContain('test-app');
        expect(pkg.version).toBe('0.1.0');
        expect(pkg.dependencies).toBeDefined();
      });

      it('tsconfig.json should be valid', () => {
        const tsconfig = JSON.parse(files.get('tsconfig.json')!);
        expect(tsconfig.compilerOptions).toBeDefined();
        expect(tsconfig.compilerOptions.target).toBe('ES2020');
        expect(tsconfig.compilerOptions.strict).toBe(true);
      });

      it('.env.example should contain required variables', () => {
        const env = files.get('.env.example')!;
        expect(env).toContain('NEXT_PUBLIC_API_URL');
        expect(env).toContain('NEXT_PUBLIC_REGION');
      });

      it('Rust Cargo.toml should be valid', () => {
        const cargo = files.get('rust-features/Cargo.toml')!;
        expect(cargo).toContain('[package]');
        expect(cargo).toContain('[dependencies]');
      });

      it('backend structure should be complete', () => {
        expect(files.has('backend/tsconfig.json')).toBe(true);
        expect(files.has('backend/src/routes/health.ts')).toBe(true);
        expect(files.has('backend/src/middleware/auth.ts')).toBe(true);
      });

      it('should include test files', () => {
        expect(files.has('__tests__/health.test.ts')).toBe(true);
        expect(files.has('__tests__/entities.test.ts')).toBe(true);
        expect(files.has('vitest.config.ts')).toBe(true);
      });

      it('should include Zod validators', () => {
        expect(files.has('lib/validators.ts')).toBe(true);
        const validators = files.get('lib/validators.ts')!;
        expect(validators).toContain("import { z } from 'zod'");
      });

      it('should include entity types', () => {
        expect(files.has('lib/types.ts')).toBe(true);
        const types = files.get('lib/types.ts')!;
        expect(types).toContain('export interface');
      });
    });
  });
});

// ============================================================================
// UNIVERSAL BLUEPRINT TESTS
// ============================================================================

describe('GeneratorEngine — Universal Blueprint', () => {
  const customBlueprint: AppBlueprint = {
    name: 'Inventory Manager',
    description: 'Track and manage warehouse inventory in real time',
    domain: 'logistics',
    region: 'US',
    capabilities: [
      { id: 'crud_api', label: 'CRUD API' },
      { id: 'search', label: 'Full-text Search' },
      { id: 'export_reports', label: 'CSV/PDF Export' },
      { id: 'notifications', label: 'Notification System' },
    ],
    entities: [
      {
        name: 'Product',
        fields: [
          { name: 'product_id', type: 'uuid' },
          { name: 'name', type: 'string' },
          { name: 'sku', type: 'string' },
          { name: 'quantity', type: 'number' },
          { name: 'price', type: 'number' },
          { name: 'warehouse_id', type: 'string' },
          { name: 'last_updated', type: 'date' },
        ],
      },
      {
        name: 'Warehouse',
        fields: [
          { name: 'warehouse_id', type: 'uuid' },
          { name: 'name', type: 'string' },
          { name: 'location', type: 'string' },
          { name: 'capacity', type: 'number' },
        ],
      },
    ],
    endpoints: [
      {
        method: 'GET',
        path: '/products',
        entity: 'Product',
        description: 'List products',
        auth: true,
      },
      {
        method: 'POST',
        path: '/products',
        entity: 'Product',
        description: 'Create product',
        auth: true,
      },
      {
        method: 'GET',
        path: '/warehouses',
        entity: 'Warehouse',
        description: 'List warehouses',
        auth: true,
      },
    ],
    pages: [
      { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'StatsOverview'] },
      {
        route: '/dashboard',
        title: 'Dashboard',
        layout: 'dashboard',
        components: ['ProductTable', 'WarehouseMap'],
      },
    ],
    theme: {
      primaryColor: '#059669',
      secondaryColor: '#0ea5e9',
    },
  };

  let files: Map<string, string>;

  beforeAll(async () => {
    files = await GeneratorEngine.generateFromBlueprint(customBlueprint);
  });

  it('should generate files', () => {
    expect(files.size).toBeGreaterThan(20);
  });

  it('should include scaffold files', () => {
    expect(files.has('package.json')).toBe(true);
    expect(files.has('tsconfig.json')).toBe(true);
    expect(files.has('README.md')).toBe(true);
    expect(files.has('.gitignore')).toBe(true);
    expect(files.has('.eslintrc.json')).toBe(true);
    expect(files.has('next.config.js')).toBe(true);
    expect(files.has('app/layout.tsx')).toBe(true);
    expect(files.has('app/globals.css')).toBe(true);
  });

  it('package.json should use blueprint name as slug', () => {
    const pkg = JSON.parse(files.get('package.json')!);
    expect(pkg.name).toBe('inventory-manager');
    expect(pkg.description).toBe(customBlueprint.description);
  });

  it('should generate entity types', () => {
    const types = files.get('lib/types.ts')!;
    expect(types).toContain('export interface Product');
    expect(types).toContain('export interface Warehouse');
    expect(types).toContain('product_id');
    expect(types).toContain('warehouse_id');
  });

  it('should generate Zod validators for each entity', () => {
    const validators = files.get('lib/validators.ts')!;
    expect(validators).toContain('ProductSchema');
    expect(validators).toContain('WarehouseSchema');
    expect(validators).toContain('z.string()');
    expect(validators).toContain('z.number()');
  });

  it('should generate entity hooks', () => {
    expect(files.has('lib/hooks/useProduct.ts')).toBe(true);
    expect(files.has('lib/hooks/useWarehouse.ts')).toBe(true);
    const hook = files.get('lib/hooks/useProduct.ts')!;
    expect(hook).toContain('useProduct');
    expect(hook).toContain('useState');
  });

  it('should generate CRUD routes for entities', () => {
    expect(files.has('backend/src/routes/product.ts')).toBe(true);
    expect(files.has('backend/src/routes/warehouse.ts')).toBe(true);
  });

  it('should generate pages from PageSpec', () => {
    expect(files.has('app/page.tsx')).toBe(true);
    expect(files.has('app/dashboard/page.tsx')).toBe(true);
    expect(files.has('app/dashboard/layout.tsx')).toBe(true);
  });

  it('should generate capability-specific files', () => {
    // search capability
    expect(files.has('lib/search/engine.ts')).toBe(true);
    expect(files.has('components/SearchBar.tsx')).toBe(true);
    // export capability
    expect(files.has('lib/export/csv.ts')).toBe(true);
    expect(files.has('lib/export/pdf.ts')).toBe(true);
    // notifications capability
    expect(files.has('lib/notifications/manager.ts')).toBe(true);
    expect(files.has('components/NotificationCenter.tsx')).toBe(true);
  });

  it('should apply custom theme colors', () => {
    const tailwind = files.get('tailwind.config.ts')!;
    expect(tailwind).toContain('#059669');
    expect(tailwind).toContain('#0ea5e9');
    const css = files.get('app/globals.css')!;
    expect(css).toContain('#059669');
  });

  it('should set region in .env.example', () => {
    const env = files.get('.env.example')!;
    expect(env).toContain('NEXT_PUBLIC_REGION=US');
  });

  it('Rust stub should include entity structs', () => {
    const rustLib = files.get('rust-features/src/lib.rs')!;
    expect(rustLib).toContain('pub struct Product');
    expect(rustLib).toContain('pub struct Warehouse');
    expect(rustLib).toContain('pub product_id');
  });

  it('should include test files', () => {
    expect(files.has('__tests__/health.test.ts')).toBe(true);
    expect(files.has('__tests__/entities.test.ts')).toBe(true);
    const entityTests = files.get('__tests__/entities.test.ts')!;
    expect(entityTests).toContain('Product');
    expect(entityTests).toContain('Warehouse');
  });

  it('README should list entities, endpoints and pages', () => {
    const readme = files.get('README.md')!;
    expect(readme).toContain('Inventory Manager');
    expect(readme).toContain('logistics');
    expect(readme).toContain('Product');
    expect(readme).toContain('GET /products');
    expect(readme).toContain('/dashboard');
  });
});

// ============================================================================
// ANALYSIS TESTS
// ============================================================================

describe('GeneratorEngine — Blueprint Analysis', () => {
  it('should analyze a blueprint without generating files', () => {
    const analysis = GeneratorEngine.analyzeBlueprint({
      name: 'Test',
      description: 'Test app',
      domain: 'test',
      region: 'US',
      capabilities: [
        { id: 'crud_api', label: 'CRUD' },
        { id: 'unknown_feature', label: 'Unknown' },
      ],
      entities: [{ name: 'Item', fields: [{ name: 'id', type: 'uuid' }] }],
      endpoints: [{ method: 'GET', path: '/items', entity: 'Item', description: 'List' }],
      pages: [{ route: '/', title: 'Home', layout: 'public', components: [] }],
    });

    expect(analysis.domain).toBe('test');
    expect(analysis.estimated_files).toBeGreaterThan(0);
    expect(analysis.entities).toContain('Item');
    expect(analysis.endpoints).toContain('GET /items');
    expect(analysis.capabilities_resolved.find((c) => c.id === 'crud_api')?.has_builtin).toBe(true);
    expect(
      analysis.capabilities_resolved.find((c) => c.id === 'unknown_feature')?.has_builtin
    ).toBe(false);
    expect(analysis.warnings.length).toBeGreaterThan(0);
  });

  it('should warn when no entities are defined', () => {
    const analysis = GeneratorEngine.analyzeBlueprint({
      name: 'Empty',
      description: 'No entities',
      domain: 'test',
      region: 'US',
      capabilities: [],
      entities: [],
      endpoints: [],
      pages: [],
    });

    expect(analysis.warnings).toContain('No entities defined — CRUD endpoints will be empty');
    expect(analysis.warnings).toContain('No pages defined — only scaffold files will be generated');
  });
});

// ============================================================================
// VALIDATION TESTS
// ============================================================================

describe('GeneratorEngine — Validation', () => {
  it('normalizes generated paths and replaces Windows-invalid filename characters', async () => {
    const files = await GeneratorEngine.generateFromBlueprint({
      name: 'Path Validation',
      description: 'Validate generated paths',
      domain: 'test',
      region: 'US',
      capabilities: [],
      entities: [],
      endpoints: [
        {
          method: 'GET',
          path: '/api/appointments/:id,?*<>|"',
          description: 'Get an appointment',
        },
      ],
      pages: [
        {
          route: '/',
          title: 'Dashboard root',
          layout: 'dashboard',
          components: [],
        },
        {
          route: '//dashboard',
          title: 'Dashboard',
          layout: 'dashboard',
          components: [],
        },
        { route: '/CON', title: 'Reserved name', layout: 'public', components: [] },
      ],
    });

    expect(
      [...files.keys()].some((filePath) =>
        filePath.startsWith('backend/src/routes/api-appointments-')
      )
    ).toBe(true);
    expect(files.has('app/dashboard/layout.tsx')).toBe(true);
    expect(files.has('app/dashboard/page.tsx')).toBe(true);
    expect(files.has('app/_CON/page.tsx')).toBe(true);
    expect([...files.keys()].every((filePath) => !/[<>:"|?*,\u0000-\u001f]/.test(filePath))).toBe(
      true
    );
    expect([...files.keys()].every((filePath) => !filePath.includes('//'))).toBe(true);
  });

  it('rejects generated paths that escape the project directory', async () => {
    await expect(
      GeneratorEngine.generateFromBlueprint({
        name: 'Path Traversal',
        description: 'Reject unsafe generated paths',
        domain: 'test',
        region: 'US',
        capabilities: [],
        entities: [],
        endpoints: [],
        pages: [
          {
            route: '/../../outside',
            title: 'Outside',
            layout: 'public',
            components: [],
          },
        ],
      })
    ).rejects.toThrow('Invalid generated file path');
  });

  it('reuses the entity CRUD route for its collection item endpoint', async () => {
    const files = await GeneratorEngine.generateFromBlueprint({
      name: 'Appointment API',
      description: 'Appointment CRUD',
      domain: 'scheduling',
      region: 'US',
      capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
      entities: [{ name: 'Appointment', fields: [{ name: 'starts_at', type: 'date' }] }],
      endpoints: [
        {
          method: 'GET',
          path: '/api/appointments/:id',
          entity: 'Appointment',
          description: 'Get an appointment',
        },
      ],
      pages: [],
    });

    const routeFiles = [...files.keys()].filter((filePath) =>
      filePath.startsWith('backend/src/routes/')
    );
    const backendIndex = files.get('backend/src/index.ts')!;

    expect(routeFiles).toContain('backend/src/routes/appointment.ts');
    expect(routeFiles).not.toContain('backend/src/routes/api-appointments-id.ts');
    expect(backendIndex.match(/import route\d+Router from '\.\/routes\/appointment\.js';/g)).toHaveLength(
      1
    );
    expect(backendIndex).toContain("app.use('/api/appointments', route0Router);");
  });

  it('should detect endpoint referencing unknown entity', async () => {
    // The engine should log a warning but still generate files
    const files = await GeneratorEngine.generateFromBlueprint({
      name: 'Bad Ref',
      description: 'Test',
      domain: 'test',
      region: 'US',
      capabilities: [],
      entities: [],
      endpoints: [{ method: 'GET', path: '/ghost', entity: 'GhostEntity', description: 'Ghost' }],
      pages: [{ route: '/', title: 'Home', layout: 'public', components: [] }],
    });

    // Should still produce files despite the validation issue
    expect(files.has('package.json')).toBe(true);
  });
});

// ============================================================================
// CUSTOMIZATION TESTS
// ============================================================================

describe('GeneratorEngine — Customization', () => {
  it('uses PostgreSQL-backed, authenticated CRUD routes instead of process memory', async () => {
    const files = await GeneratorEngine.generateApp('wellness', {
      app_name: 'PostgreSQL CRUD',
      description: 'Test',
      region: 'global',
      features: [],
    });
    const backendIndex = files.get('backend/src/index.ts')!;
    const crudRoute = files.get('backend/src/routes/devicedata.ts')!;
    const authMiddleware = files.get('backend/src/middleware/auth.ts')!;
    const migration = files.get('backend/migrations/001_initial_schema.sql')!;

    expect(backendIndex).toContain("app.use('/api/v1/devicedata', route");
    expect(crudRoute).toContain("import { pool } from '../db.js'");
    expect(crudRoute).toContain('router.use(authMiddleware)');
    expect(crudRoute).toContain('WHERE "owner_id" = $1');
    expect(crudRoute).toContain('WHERE "id" = $1 AND "owner_id" = $2');
    expect(crudRoute).toContain('INSERT INTO "devicedata" ("owner_id",');
    expect(crudRoute).not.toContain('Map<string');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS "devicedata"');
    expect(migration).toContain('"owner_id" TEXT NOT NULL');
    expect(authMiddleware).toContain("algorithms: ['HS256']");
    expect(authMiddleware).toContain('jwt.verify');
    expect(authMiddleware).not.toContain('user-dev');
    expect(files.get('backend/.env.example')).toContain('JWT_SECRET=');
  });

  it('keeps the authenticated owner column reserved from client-controlled fields', async () => {
    const files = await GeneratorEngine.generateFromBlueprint({
      name: 'Owner Scoped App',
      description: 'Owner scoping test',
      domain: 'test',
      region: 'US',
      capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
      entities: [
        {
          name: 'Record',
          fields: [
            { name: 'owner_id', type: 'string' },
            { name: 'title', type: 'string' },
          ],
        },
      ],
      endpoints: [],
      pages: [],
    });
    const crudRoute = files.get('backend/src/routes/record.ts')!;
    const migration = files.get('backend/migrations/001_initial_schema.sql')!;

    expect(crudRoute).not.toContain('"owner_id": z.string()');
    expect(crudRoute).toContain('INSERT INTO "record" ("owner_id", "title")');
    expect(migration.match(/"owner_id"/g)).toHaveLength(1);
  });

  it('should respect app name in package.json via legacy API', async () => {
    const files = await GeneratorEngine.generateApp('wellness', {
      app_name: 'My Custom App Name',
      description: 'Test',
      region: 'global',
      features: [],
      customization: {},
    });

    const pkg = JSON.parse(files.get('package.json')!);
    expect(pkg.name).toBe('my-custom-app-name');
  });

  it('should include custom colors in Tailwind config', async () => {
    const files = await GeneratorEngine.generateApp('wellness', {
      app_name: 'Color Test',
      description: 'Test',
      region: 'global',
      features: [],
      customization: {
        primary_color: '#ff0000',
        secondary_color: '#00ff00',
      },
    });

    const tailwind = files.get('tailwind.config.ts')!;
    expect(tailwind).toContain('#ff0000');
    expect(tailwind).toContain('#00ff00');
  });

  it('should generate requested built-in capabilities from the legacy API', async () => {
    const files = await GeneratorEngine.generateApp('wellness', {
      app_name: 'Capability Test',
      description: 'Test',
      region: 'global',
      features: ['auth_system'],
    });

    expect(files.has('lib/auth/session.ts')).toBe(true);
    expect(files.has('app/api/auth/route.ts')).toBe(true);
  });

  it('rejects unsafe capability and database identifiers', async () => {
    await expect(
      GeneratorEngine.generateApp('wellness', {
        app_name: 'Invalid Feature',
        description: 'Test',
        region: 'global',
        features: ['../escape'],
      })
    ).rejects.toThrow('Invalid feature identifier');

    await expect(
      GeneratorEngine.generateFromBlueprint({
        name: 'Invalid Entity',
        description: 'Test',
        domain: 'test',
        region: 'US',
        capabilities: [],
        entities: [{ name: 'Bad; DROP TABLE users', fields: [] }],
        endpoints: [],
        pages: [],
      })
    ).rejects.toThrow('Invalid entity identifier');
  });
});
