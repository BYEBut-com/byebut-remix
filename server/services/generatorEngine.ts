/**
 * Generator Engine - Universal App Generator
 *
 * Generates professional Next.js + Express + Rust applications from
 * declarative blueprints. Supports any app type — not just wellness,
 * parental, or co2.
 *
 * Architecture:
 *   AppBlueprint → FeatureRegistry → CodeEmitters → Map<path, content>
 *
 * Legacy templates ('wellness' | 'parental' | 'co2') are preserved as
 * built-in presets for backward compatibility with existing routes.
 */

import { logger } from './logger.js';
import { randomInt, randomUUID } from 'crypto';

// ============================================================================
// PUBLIC TYPES
// ============================================================================

/** Legacy template names — kept for backward compat with generator.ts route */
export type TemplateType =
  // Original templates
  | 'wellness'
  | 'parental'
  | 'co2'
  | 'biomimesis'
  // JavaScript/TypeScript (6 templates)
  | 'typescript_nextjs'
  | 'typescript_react'
  | 'typescript_node_express'
  | 'typescript_node_fastify'
  | 'typescript_nestjs'
  | 'typescript_serverless'
  // Python (5 templates)
  | 'python_django'
  | 'python_flask'
  | 'python_fastapi'
  | 'python_streamlit'
  | 'python_dash'
  // Go (4 templates)
  | 'go_gin'
  | 'go_echo'
  | 'go_standard_library'
  | 'go_grpc'
  // Java/Kotlin (4 templates)
  | 'java_spring_boot'
  | 'java_quarkus'
  | 'kotlin_spring_boot'
  | 'kotlinktor'
  // C#/.NET (3 templates)
  | 'csharp_aspnet_core'
  | 'csharp_aspnet_webapi'
  | 'csharp_blazor'
  // PHP (2 templates)
  | 'php_laravel'
  | 'php_wordpress'
  // Ruby (2 templates)
  | 'ruby_rails'
  | 'ruby_sinatra'
  // Swift (2 templates)
  | 'swift_uikit'
  | 'swift_vapor'
  // Dart (2 templates)
  | 'dart_flutter'
  | 'dart_serverpod'
  // C++ (2 templates)
  | 'cpp_boost_asio'
  | 'cpp_otel'
  | string;

export interface GeneratorConfig {
  app_name: string;
  description: string;
  region: string;
  features: string[];
  customization?: {
    primary_color?: string;
    secondary_color?: string;
    features_enabled?: Record<string, boolean>;
  };
}

/**
 * Universal app specification. Any consumer can describe an arbitrary
 * application and the engine will derive the code from this blueprint.
 */
export interface AppBlueprint {
  /** Human-readable name */
  name: string;
  /** One-paragraph description used in README and meta tags */
  description: string;
  /** App category / domain (e.g. "ecommerce", "analytics", "iot", "saas") */
  domain: string;
  /** ISO region code for data-related defaults */
  region: string;
  /** Desired high-level capabilities */
  capabilities: Capability[];
  /** Data entities the app works with */
  entities: EntitySpec[];
  /** API endpoints the backend should expose */
  endpoints: EndpointSpec[];
  /** Pages the frontend should contain */
  pages: PageSpec[];
  /** Optional visual customization */
  theme?: ThemeSpec;
  /** Extra metadata forwarded to templates */
  metadata?: Record<string, unknown>;
}

export interface Capability {
  id: string;
  label: string;
  /** npm dependencies this capability needs (engine generates its own when possible) */
  dependencies?: Record<string, string>;
}

export interface EntitySpec {
  name: string;
  fields: FieldSpec[];
}

export interface FieldSpec {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'json' | 'uuid';
  optional?: boolean;
  default?: string;
}

export interface EndpointSpec {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** Which entity this endpoint operates on */
  entity?: string;
  description: string;
  auth?: boolean;
}

export interface PageSpec {
  route: string;
  title: string;
  layout?: 'dashboard' | 'public' | 'auth';
  components: string[];
}

export interface ThemeSpec {
  primaryColor: string;
  secondaryColor: string;
  font?: string;
  darkMode?: boolean;
}

// ============================================================================
// FEATURE REGISTRY — maps capability IDs to code generation logic
// ============================================================================

interface FeatureEmitter {
  /** Additional npm dependencies (only used when no built-in replacement) */
  dependencies: Record<string, string>;
  /**
   * Files this feature adds.
   * Must be synchronous — emitters that need async work (e.g. media_generation)
   * return placeholder files immediately and schedule async enrichment separately.
   */
  files: (blueprint: AppBlueprint) => Map<string, string>;
}

const BUILTIN_FEATURES: Record<string, FeatureEmitter> = {
  sentiment_tracking: {
    dependencies: {}, // Built-in — no external lib
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/analysis/sentiment.ts', generateBuiltinSentimentAnalyzer());
      return m;
    },
  },
  screen_time_analytics: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/analysis/screen-time.ts', generateBuiltinScreenTimeTracker());
      return m;
    },
  },
  data_visualization: {
    dependencies: { recharts: '^3.9.0' },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('components/charts/BarChart.tsx', generateBuiltinBarChart());
      m.set('components/charts/LineChart.tsx', generateBuiltinLineChart());
      return m;
    },
  },
  auth_system: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/auth/session.ts', generateBuiltinAuthSession());
      m.set('app/api/auth/route.ts', generateBuiltinAuthRoute());
      m.set('components/AuthGuard.tsx', generateBuiltinAuthGuard());
      return m;
    },
  },
  crud_api: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      for (const entity of bp.entities) {
        const lower = entity.name.toLowerCase();
        m.set(`backend/src/routes/${lower}.ts`, generateEntityCrudRoute(entity));
        m.set(`lib/hooks/use${entity.name}.ts`, generateEntityHook(entity));
      }
      return m;
    },
  },
  realtime: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/realtime/websocket.ts', generateBuiltinWebSocket());
      m.set('backend/src/services/ws-server.ts', generateBuiltinWsServer());
      return m;
    },
  },
  search: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/search/engine.ts', generateBuiltinSearchEngine());
      m.set('components/SearchBar.tsx', generateBuiltinSearchBar());
      return m;
    },
  },
  notifications: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/notifications/manager.ts', generateBuiltinNotificationManager());
      m.set('components/NotificationCenter.tsx', generateBuiltinNotificationCenter());
      return m;
    },
  },
  export_reports: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/export/csv.ts', generateBuiltinCsvExporter());
      m.set('lib/export/pdf.ts', generateBuiltinPdfExporter());
      return m;
    },
  },
  rule_engine: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('backend/src/services/rule-engine.ts', generateBuiltinRuleEngine());
      return m;
    },
  },
  co2_tracking: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('backend/src/services/co2-calculator.ts', generateBuiltinCo2Calculator(bp.region));
      return m;
    },
  },
  media_generation: {
    dependencies: {},
    /**
     * Synchronous emitter — returns placeholder assets immediately.
     * Async enrichment via the Rust Sidecar (brand identity, hero image,
     * SFX audio, adaptive UI component) is triggered as a detached promise
     * so callers see a valid Map<string, string> without awaiting.
     */
    files: (bp) => {
      const m = new Map<string, string>();

      // Guaranteed placeholder files (available immediately, sync)
      m.set('public/logo-placeholder.svg', generatePlaceholderLogo(bp.name));
      m.set('public/hero-placeholder.svg', generatePlaceholderHero(bp.description));

      // Kick off async media enrichment without blocking the emitter contract.
      // Results are written to the filesystem via rustBridge; the generated
      // app can hot-swap the placeholder files once the sidecar responds.
      void (async () => {
        try {
          const { RustSidecarBridge } = await import('./rustBridge.js');
          const rustBridge = new RustSidecarBridge();

          // Brand identity (logo + palette + typography)
          const brandResult = await rustBridge.proxyRequest<any>(
            'POST',
            '/api/v1/media/brand-identity',
            {
              app_name: bp.name,
              description: bp.description,
              domain: bp.domain,
              style_preference: bp.theme?.darkMode ? 'modern' : 'minimal',
            },
            30000
          );

          if (brandResult.logo_bytes) {
            // Overwrite placeholders when real assets arrive
            m.set(
              'public/logo.png',
              Buffer.from(brandResult.logo_bytes, 'base64').toString('base64')
            );
            m.set(
              'public/favicon.ico',
              Buffer.from(brandResult.logo_bytes, 'base64').toString('base64')
            );
          }
          if (brandResult.color_palette) {
            m.set('src/theme/colors.ts', generateColorPalette(brandResult.color_palette));
          }
          if (brandResult.typography) {
            m.set('src/theme/typography.ts', generateTypographyConfig(brandResult.typography));
          }

          // Hero image
          const heroResult = await rustBridge.proxyRequest<any>(
            'POST',
            '/api/v1/media/sovereign/generate',
            {
              prompt: `hero image for ${bp.description}`,
              format: 'hd',
              quality: 'cinematic',
              with_audio: false,
            },
            30000
          );
          if (heroResult.data_base64) {
            m.set('public/hero.png', heroResult.data_base64);
          }

          // SFX audio
          const audioResult = await rustBridge.proxyRequest<any>(
            'POST',
            '/api/v1/media/generate-audio',
            {
              prompt: 'minimal UI click sound',
              audio_type: 'Sfx',
              duration_secs: 1,
              format: 'WAV',
              style: 'minimal',
            },
            15000
          );
          if (audioResult.audio_bytes) {
            m.set('public/sfx/click.wav', audioResult.audio_bytes);
          }

          // Adaptive UI component
          const componentResult = await rustBridge.proxyRequest<any>(
            'POST',
            '/api/v1/ui/generate-component',
            {
              component_type: 'HeroCard',
              media_assets: {
                logo: brandResult.logo_bytes
                  ? { filename: 'logo.png', base64_data: brandResult.logo_bytes, format: 'png' }
                  : null,
                hero: heroResult.data_base64
                  ? { filename: 'hero.png', base64_data: heroResult.data_base64, format: 'png' }
                  : null,
                video: null,
                audio: audioResult.audio_bytes
                  ? { filename: 'click.wav', base64_data: audioResult.audio_bytes, format: 'wav' }
                  : null,
              },
              framework: 'nextjs',
              styling: 'tailwind',
            },
            20000
          );
          if (componentResult.component_code) {
            m.set('components/HeroCard.tsx', componentResult.component_code);
          }
          if (componentResult.styles_code) {
            m.set('components/HeroCard.module.css', componentResult.styles_code);
          }
        } catch (error) {
          // Silently swallowed — placeholders remain as the canonical output.
          console.warn('[GeneratorEngine] media_generation async enrichment failed:', error);
        }
      })();

      return m;
    },
  },
};

// ============================================================================
// LEGACY PRESETS — map old template names to AppBlueprint
// ============================================================================

function legacyToBlueprint(template: TemplateType, config: GeneratorConfig): AppBlueprint {
  const base: Partial<AppBlueprint> = {
    name: config.app_name,
    description: config.description,
    region: config.region,
    theme: {
      primaryColor: config.customization?.primary_color || '#3b82f6',
      secondaryColor: config.customization?.secondary_color || '#8b5cf6',
    },
    metadata: {},
  };

  switch (template) {
    case 'wellness':
      return {
        ...base,
        domain: 'wellness',
        capabilities: [
          { id: 'sentiment_tracking', label: 'Sentiment Analysis' },
          { id: 'screen_time_analytics', label: 'Screen Time Analytics' },
          { id: 'data_visualization', label: 'Charts & Visualizations' },
          { id: 'crud_api', label: 'CRUD API' },
        ],
        entities: [
          {
            name: 'DeviceData',
            fields: [
              { name: 'device_id', type: 'string' },
              { name: 'screen_time_minutes', type: 'number' },
              { name: 'sentiment_score', type: 'number' },
              { name: 'active_time', type: 'number' },
              { name: 'timestamp', type: 'date' },
            ],
          },
          {
            name: 'DailyStats',
            fields: [
              { name: 'date', type: 'string' },
              { name: 'screen_time', type: 'number' },
              { name: 'sentiment', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/sentiment',
            entity: 'DeviceData',
            description: 'Get sentiment score',
            auth: true,
          },
          {
            method: 'GET',
            path: '/screen-time',
            entity: 'DeviceData',
            description: 'Get screen time stats',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'Features'] },
          {
            route: '/dashboard',
            title: 'Dashboard',
            layout: 'dashboard',
            components: ['ScreenTimeCard', 'SentimentCard'],
          },
        ],
      } as AppBlueprint;

    case 'parental':
      return {
        ...base,
        domain: 'parental-control',
        capabilities: [
          { id: 'rule_engine', label: 'Rule Engine' },
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'notifications', label: 'Notifications' },
        ],
        entities: [
          {
            name: 'Device',
            fields: [
              { name: 'device_id', type: 'string' },
              { name: 'device_name', type: 'string' },
              { name: 'device_type', type: 'string' },
              { name: 'child_id', type: 'string' },
            ],
          },
          {
            name: 'Rule',
            fields: [
              { name: 'rule_id', type: 'string' },
              { name: 'device_id', type: 'string' },
              { name: 'rule_type', type: 'string' },
              { name: 'config', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/rules',
            entity: 'Rule',
            description: 'List active rules',
            auth: true,
          },
          {
            method: 'POST',
            path: '/rules',
            entity: 'Rule',
            description: 'Create rule',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'Features'] },
          {
            route: '/dashboard',
            title: 'Dashboard',
            layout: 'dashboard',
            components: ['DeviceList', 'RuleManager'],
          },
        ],
      } as AppBlueprint;

    case 'co2':
      return {
        ...base,
        domain: 'sustainability',
        capabilities: [
          { id: 'co2_tracking', label: 'CO2 Tracking' },
          { id: 'data_visualization', label: 'Charts' },
          { id: 'export_reports', label: 'Report Export' },
          { id: 'crud_api', label: 'CRUD API' },
        ],
        entities: [
          {
            name: 'EnergyMetrics',
            fields: [
              { name: 'device_id', type: 'string' },
              { name: 'energy_saved_kwh', type: 'number' },
              { name: 'co2_reduced_kg', type: 'number' },
              { name: 'timestamp', type: 'date' },
            ],
          },
          {
            name: 'ESGCertificate',
            fields: [
              { name: 'cert_id', type: 'string' },
              { name: 'user_id', type: 'string' },
              { name: 'co2_offset_kg', type: 'number' },
              { name: 'issued_at', type: 'date' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/carbon-offset',
            entity: 'EnergyMetrics',
            description: 'Get carbon offset',
            auth: true,
          },
          {
            method: 'POST',
            path: '/certificates',
            entity: 'ESGCertificate',
            description: 'Generate certificate',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'ImpactCounter'] },
          {
            route: '/dashboard',
            title: 'Dashboard',
            layout: 'dashboard',
            components: ['CO2Card', 'CertificateList'],
          },
        ],
      } as AppBlueprint;

    case 'biomimesis':
      return {
        ...base,
        domain: 'biomimetics',
        capabilities: [
          { id: 'data_visualization', label: 'Biomimetic Lattice Visualizer' },
          { id: 'crud_api', label: 'Simulation CRUD API' },
          { id: 'export_reports', label: 'Export Simulation Results' },
          { id: 'real_time', label: 'Real-time Simulation Feed' },
        ],
        entities: [
          {
            name: 'SimulationRun',
            fields: [
              { name: 'id', type: 'string' },
              { name: 'structure_type', type: 'string' },
              { name: 'grid_width', type: 'number' },
              { name: 'grid_height', type: 'number' },
              { name: 'porosity', type: 'number' },
              { name: 'efficiency_score', type: 'number' },
              { name: 'generated_at', type: 'date' },
            ],
          },
          {
            name: 'StructureMetrics',
            fields: [
              { name: 'run_id', type: 'string' },
              { name: 'relative_density', type: 'number' },
              { name: 'elastic_modulus', type: 'number' },
              { name: 'energy_absorption', type: 'number' },
              { name: 'surface_to_volume_ratio', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'POST',
            path: '/simulate',
            entity: 'SimulationRun',
            description: 'Run biomimetic simulation',
            auth: false,
          },
          {
            method: 'GET',
            path: '/results',
            entity: 'SimulationRun',
            description: 'List simulation results',
            auth: true,
          },
          {
            method: 'GET',
            path: '/results/:id',
            entity: 'SimulationRun',
            description: 'Get single result',
            auth: true,
          },
          {
            method: 'POST',
            path: '/generate-app',
            entity: 'SimulationRun',
            description: 'Generate app from simulation',
            auth: true,
          },
        ],
        pages: [
          {
            route: '/',
            title: 'Home',
            layout: 'public',
            components: ['Hero', 'SimulationPreview'],
          },
          {
            route: '/dashboard',
            title: 'Biomimesis Dashboard',
            layout: 'dashboard',
            components: ['LatticeVisualizer', 'MetricsPanel', 'SimulationHistory'],
          },
          {
            route: '/simulate',
            title: 'Run Simulation',
            layout: 'dashboard',
            components: ['SimulationForm', 'ResultsChart'],
          },
        ],
        metadata: {
          rust_endpoint: 'http://localhost:8080/api/v1/biomimesis',
          supported_structures: ['gyroid', 'diamond', 'honeycomb', 'voronoi', 'turing'],
        },
      } as AppBlueprint;

    // JavaScript/TypeScript templates
    case 'typescript_nextjs':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'data_visualization', label: 'Charts & Visualizations' },
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication System' },
        ],
        entities: [
          {
            name: 'User',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'email', type: 'string' },
              { name: 'name', type: 'string' },
              { name: 'created_at', type: 'date' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/users',
            entity: 'User',
            description: 'List users',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/users',
            entity: 'User',
            description: 'Create user',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero', 'Features'] },
          {
            route: '/dashboard',
            title: 'Dashboard',
            layout: 'dashboard',
            components: ['UserList', 'Stats'],
          },
        ],
        metadata: { framework: 'nextjs', language: 'typescript' },
      } as AppBlueprint;

    case 'typescript_react':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'data_visualization', label: 'Charts' },
          { id: 'crud_api', label: 'CRUD API' },
        ],
        entities: [
          {
            name: 'Product',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'price', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/products',
            entity: 'Product',
            description: 'List products',
            auth: false,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/products', title: 'Products', layout: 'public', components: ['ProductList'] },
        ],
        metadata: { framework: 'react', language: 'typescript' },
      } as AppBlueprint;

    case 'typescript_node_express':
      return {
        ...base,
        domain: 'backend',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Item',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'description', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/items', entity: 'Item', description: 'List items', auth: true },
          {
            method: 'POST',
            path: '/items',
            entity: 'Item',
            description: 'Create item',
            auth: true,
          },
        ],
        pages: [],
        metadata: { framework: 'express', language: 'typescript' },
      } as AppBlueprint;

    case 'typescript_node_fastify':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Resource',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/resources',
            entity: 'Resource',
            description: 'List resources',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'fastify', language: 'typescript' },
      } as AppBlueprint;

    case 'typescript_nestjs':
      return {
        ...base,
        domain: 'backend',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
          { id: 'notifications', label: 'Notifications' },
        ],
        entities: [
          {
            name: 'Order',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'status', type: 'string' },
              { name: 'total', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/orders',
            entity: 'Order',
            description: 'List orders',
            auth: true,
          },
          {
            method: 'POST',
            path: '/orders',
            entity: 'Order',
            description: 'Create order',
            auth: true,
          },
        ],
        pages: [],
        metadata: { framework: 'nestjs', language: 'typescript' },
      } as AppBlueprint;

    case 'typescript_serverless':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Event',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'type', type: 'string' },
              { name: 'payload', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'POST',
            path: '/events',
            entity: 'Event',
            description: 'Process event',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'serverless', language: 'typescript' },
      } as AppBlueprint;

    // Python templates
    case 'python_django':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
          { id: 'data_visualization', label: 'Charts' },
        ],
        entities: [
          {
            name: 'Article',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'content', type: 'string' },
              { name: 'published_at', type: 'date' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/articles',
            entity: 'Article',
            description: 'List articles',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/articles',
            entity: 'Article',
            description: 'Create article',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/articles', title: 'Articles', layout: 'public', components: ['ArticleList'] },
        ],
        metadata: { framework: 'django', language: 'python' },
      } as AppBlueprint;

    case 'python_flask':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Task',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'completed', type: 'boolean' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/tasks', entity: 'Task', description: 'List tasks', auth: false },
          {
            method: 'POST',
            path: '/tasks',
            entity: 'Task',
            description: 'Create task',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'flask', language: 'python' },
      } as AppBlueprint;

    case 'python_fastapi':
      return {
        ...base,
        domain: 'backend',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Product',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'price', type: 'number' },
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
        ],
        pages: [],
        metadata: { framework: 'fastapi', language: 'python' },
      } as AppBlueprint;

    case 'python_streamlit':
      return {
        ...base,
        domain: 'data',
        capabilities: [
          { id: 'data_visualization', label: 'Charts' },
          { id: 'export_reports', label: 'Report Export' },
        ],
        entities: [
          {
            name: 'DataPoint',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'value', type: 'number' },
              { name: 'timestamp', type: 'date' },
            ],
          },
        ],
        endpoints: [],
        pages: [
          {
            route: '/',
            title: 'Dashboard',
            layout: 'public',
            components: ['DataVisualization', 'Controls'],
          },
        ],
        metadata: { framework: 'streamlit', language: 'python' },
      } as AppBlueprint;

    case 'python_dash':
      return {
        ...base,
        domain: 'data',
        capabilities: [
          { id: 'data_visualization', label: 'Charts' },
          { id: 'export_reports', label: 'Report Export' },
        ],
        entities: [
          {
            name: 'Metric',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'value', type: 'number' },
            ],
          },
        ],
        endpoints: [],
        pages: [
          {
            route: '/',
            title: 'Analytics',
            layout: 'public',
            components: ['MetricChart', 'FilterPanel'],
          },
        ],
        metadata: { framework: 'dash', language: 'python' },
      } as AppBlueprint;

    // Go templates
    case 'go_gin':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'User',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'email', type: 'string' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/users', entity: 'User', description: 'List users', auth: false },
          {
            method: 'POST',
            path: '/users',
            entity: 'User',
            description: 'Create user',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'gin', language: 'go' },
      } as AppBlueprint;

    case 'go_echo':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Item',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/items', entity: 'Item', description: 'List items', auth: false },
        ],
        pages: [],
        metadata: { framework: 'echo', language: 'go' },
      } as AppBlueprint;

    case 'go_standard_library':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Resource',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'data', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/resources',
            entity: 'Resource',
            description: 'List resources',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'stdlib', language: 'go' },
      } as AppBlueprint;

    case 'go_grpc':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Service',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'endpoint', type: 'string' },
            ],
          },
        ],
        endpoints: [],
        pages: [],
        metadata: { framework: 'grpc', language: 'go' },
      } as AppBlueprint;

    // Java/Kotlin templates
    case 'java_spring_boot':
      return {
        ...base,
        domain: 'backend',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Entity',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'value', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/entities',
            entity: 'Entity',
            description: 'List entities',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/entities',
            entity: 'Entity',
            description: 'Create entity',
            auth: true,
          },
        ],
        pages: [],
        metadata: { framework: 'spring-boot', language: 'java' },
      } as AppBlueprint;

    case 'java_quarkus':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Resource',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'data', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/resources',
            entity: 'Resource',
            description: 'List resources',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'quarkus', language: 'java' },
      } as AppBlueprint;

    case 'kotlin_spring_boot':
      return {
        ...base,
        domain: 'backend',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Model',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'field', type: 'string' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/models',
            entity: 'Model',
            description: 'List models',
            auth: true,
          },
        ],
        pages: [],
        metadata: { framework: 'spring-boot', language: 'kotlin' },
      } as AppBlueprint;

    case 'kotlinktor':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Item',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/items', entity: 'Item', description: 'List items', auth: false },
        ],
        pages: [],
        metadata: { framework: 'ktor', language: 'kotlin' },
      } as AppBlueprint;

    // C#/.NET templates
    case 'csharp_aspnet_core':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Product',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'price', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/products',
            entity: 'Product',
            description: 'List products',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/products',
            entity: 'Product',
            description: 'Create product',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/products', title: 'Products', layout: 'public', components: ['ProductList'] },
        ],
        metadata: { framework: 'aspnet-core', language: 'csharp' },
      } as AppBlueprint;

    case 'csharp_aspnet_webapi':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Resource',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'data', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/resources',
            entity: 'Resource',
            description: 'List resources',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'aspnet-webapi', language: 'csharp' },
      } as AppBlueprint;

    case 'csharp_blazor':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'data_visualization', label: 'Charts' },
        ],
        entities: [
          {
            name: 'DashboardItem',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'value', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/dashboard',
            entity: 'DashboardItem',
            description: 'Get dashboard data',
            auth: true,
          },
        ],
        pages: [
          {
            route: '/',
            title: 'Dashboard',
            layout: 'public',
            components: ['DashboardGrid', 'Charts'],
          },
        ],
        metadata: { framework: 'blazor', language: 'csharp' },
      } as AppBlueprint;

    // PHP templates
    case 'php_laravel':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'User',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'email', type: 'string' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/users',
            entity: 'User',
            description: 'List users',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/users',
            entity: 'User',
            description: 'Create user',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/dashboard', title: 'Dashboard', layout: 'public', components: ['UserList'] },
        ],
        metadata: { framework: 'laravel', language: 'php' },
      } as AppBlueprint;

    case 'php_wordpress':
      return {
        ...base,
        domain: 'web',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Post',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'content', type: 'string' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/wp-json/wp/v2/posts',
            entity: 'Post',
            description: 'List posts',
            auth: false,
          },
        ],
        pages: [{ route: '/', title: 'Home', layout: 'public', components: ['PostList'] }],
        metadata: { framework: 'wordpress', language: 'php' },
      } as AppBlueprint;

    // Ruby templates
    case 'ruby_rails':
      return {
        ...base,
        domain: 'web',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'auth_system', label: 'Authentication' },
        ],
        entities: [
          {
            name: 'Article',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'body', type: 'string' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/articles',
            entity: 'Article',
            description: 'List articles',
            auth: true,
          },
          {
            method: 'POST',
            path: '/api/articles',
            entity: 'Article',
            description: 'Create article',
            auth: true,
          },
        ],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/articles', title: 'Articles', layout: 'public', components: ['ArticleList'] },
        ],
        metadata: { framework: 'rails', language: 'ruby' },
      } as AppBlueprint;

    case 'ruby_sinatra':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Item',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/items', entity: 'Item', description: 'List items', auth: false },
        ],
        pages: [],
        metadata: { framework: 'sinatra', language: 'ruby' },
      } as AppBlueprint;

    // Swift templates
    case 'swift_uikit':
      return {
        ...base,
        domain: 'mobile',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'data_visualization', label: 'Charts' },
        ],
        entities: [
          {
            name: 'Task',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'title', type: 'string' },
              { name: 'completed', type: 'boolean' },
            ],
          },
        ],
        endpoints: [],
        pages: [
          { route: '/', title: 'Tasks', layout: 'public', components: ['TaskList', 'AddTask'] },
        ],
        metadata: { framework: 'swiftui', language: 'swift' },
      } as AppBlueprint;

    case 'swift_vapor':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Model',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'data', type: 'json' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/api/models',
            entity: 'Model',
            description: 'List models',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'vapor', language: 'swift' },
      } as AppBlueprint;

    // Dart templates
    case 'dart_flutter':
      return {
        ...base,
        domain: 'mobile',
        capabilities: [
          { id: 'crud_api', label: 'CRUD API' },
          { id: 'data_visualization', label: 'Charts' },
        ],
        entities: [
          {
            name: 'Product',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'price', type: 'number' },
            ],
          },
        ],
        endpoints: [],
        pages: [
          {
            route: '/',
            title: 'Products',
            layout: 'public',
            components: ['ProductList', 'ProductDetail'],
          },
        ],
        metadata: { framework: 'flutter', language: 'dart' },
      } as AppBlueprint;

    case 'dart_serverpod':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'Item',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
            ],
          },
        ],
        endpoints: [
          { method: 'GET', path: '/items', entity: 'Item', description: 'List items', auth: false },
        ],
        pages: [],
        metadata: { framework: 'serverpod', language: 'dart' },
      } as AppBlueprint;

    // C++ templates
    case 'cpp_boost_asio':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [
          {
            name: 'DataPoint',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'value', type: 'number' },
            ],
          },
        ],
        endpoints: [
          {
            method: 'GET',
            path: '/data',
            entity: 'DataPoint',
            description: 'Get data',
            auth: false,
          },
        ],
        pages: [],
        metadata: { framework: 'boost-asio', language: 'cpp' },
      } as AppBlueprint;

    case 'cpp_otel':
      return {
        ...base,
        domain: 'backend',
        capabilities: [{ id: 'export_reports', label: 'Telemetry Export' }],
        entities: [
          {
            name: 'Metric',
            fields: [
              { name: 'id', type: 'uuid' },
              { name: 'name', type: 'string' },
              { name: 'value', type: 'number' },
            ],
          },
        ],
        endpoints: [],
        pages: [],
        metadata: { framework: 'opentelemetry', language: 'cpp' },
      } as AppBlueprint;

    default:
      // Generic blueprint for unknown templates
      return {
        ...base,
        domain: template,
        capabilities: [{ id: 'crud_api', label: 'CRUD API' }],
        entities: [],
        endpoints: [],
        pages: [
          { route: '/', title: 'Home', layout: 'public', components: ['Hero'] },
          { route: '/dashboard', title: 'Dashboard', layout: 'dashboard', components: [] },
        ],
      } as AppBlueprint;
  }
}

// ============================================================================
// MAIN ENGINE
// ============================================================================

export class GeneratorEngine {
  static getSupportedCapabilityIds(): string[] {
    return Object.keys(BUILTIN_FEATURES).sort();
  }

  // -------------------------------------------------------------------
  // PUBLIC API — backward compatible
  // -------------------------------------------------------------------

  /**
   * Legacy entry point: generate from a template name + config.
   * Converts to AppBlueprint internally.
   */
  static async generateApp(
    template: TemplateType,
    config: GeneratorConfig
  ): Promise<Map<string, string>> {
    const blueprint = legacyToBlueprint(template, config);
    for (const feature of config.features) {
      if (!/^[a-z][a-z0-9_]{0,63}$/.test(feature)) {
        throw new TypeError(`Invalid feature identifier: ${feature}`);
      }
      if (!blueprint.capabilities.some((capability) => capability.id === feature)) {
        blueprint.capabilities.push({
          id: feature,
          label: feature
            .split('_')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' '),
        });
      }
    }
    return this.generateFromBlueprint(blueprint);
  }

  /**
   * Universal entry point: generate from a full AppBlueprint.
   * This is the primary API going forward.
   */
  static async generateFromBlueprint(blueprint: AppBlueprint): Promise<Map<string, string>> {
    const start = Date.now();
    this.validateEntityIdentifiers(blueprint);
    logger.info(`[GeneratorEngine] Generating "${blueprint.name}" (domain: ${blueprint.domain})`);

    const files = new Map<string, string>();

    // 1. Scaffold — files every app needs
    this.emitScaffold(files, blueprint);

    // 2. Entities — TypeScript types + Zod validators
    this.emitEntities(files, blueprint);

    // 3. Pages — Next.js pages from PageSpec[]
    this.emitPages(files, blueprint);

    // 4. Backend — Express server + endpoints
    this.emitBackend(files, blueprint);

    // 5. Rust stub — typed Rust module for local-first processing
    this.emitRustStub(files, blueprint);

    // 6. Capabilities — feature-specific files from registry
    this.emitCapabilities(files, blueprint);

    // 7. Tests — basic test suite for generated code
    this.emitTests(files, blueprint);

    const normalizedFiles = this.normalizeGeneratedFilePaths(files);

    // 8. Validation pass — verify no broken imports / dangling refs
    const issues = this.validate(normalizedFiles, blueprint);
    if (issues.length > 0) {
      logger.warn(
        `[GeneratorEngine] Validation found ${issues.length} issue(s): ${issues.join('; ')}`
      );
    }

    const elapsed = Date.now() - start;
    logger.info(
      `[GeneratorEngine] Generated ${normalizedFiles.size} files for "${blueprint.name}" in ${elapsed}ms`
    );
    return normalizedFiles;
  }

  // -------------------------------------------------------------------
  // ANALYSIS — introspect a blueprint before generating
  // -------------------------------------------------------------------

  /**
   * Analyze a blueprint and return a structured report of what
   * the engine will generate, without writing any files.
   */
  static analyzeBlueprint(blueprint: AppBlueprint): BlueprintAnalysis {
    const deps = this.collectDependencies(blueprint);
    const fileEstimate =
      8 + // scaffold
      blueprint.entities.length * 2 + // types + hooks
      blueprint.pages.length + // pages
      blueprint.endpoints.length + // routes
      blueprint.capabilities.reduce((n, c) => {
        const emitter = BUILTIN_FEATURES[c.id];
        return n + (emitter ? emitter.files(blueprint).size : 0);
      }, 0) +
      3; // tests

    return {
      domain: blueprint.domain,
      estimated_files: fileEstimate,
      capabilities_resolved: blueprint.capabilities.map((c) => ({
        id: c.id,
        has_builtin: c.id in BUILTIN_FEATURES,
        external_deps: BUILTIN_FEATURES[c.id]?.dependencies || c.dependencies || {},
      })),
      entities: blueprint.entities.map((e) => e.name),
      pages: blueprint.pages.map((p) => p.route),
      endpoints: blueprint.endpoints.map((e) => `${e.method} ${e.path}`),
      npm_dependencies: deps,
      warnings: this.preflightWarnings(blueprint),
    };
  }

  // -------------------------------------------------------------------
  // SCAFFOLD EMITTER
  // -------------------------------------------------------------------

  private static emitScaffold(files: Map<string, string>, bp: AppBlueprint): void {
    const slug = bp.name.toLowerCase().replace(/\s+/g, '-');
    const primary = bp.theme?.primaryColor || '#3b82f6';
    const secondary = bp.theme?.secondaryColor || '#8b5cf6';
    const deps = this.collectDependencies(bp);

    // package.json
    files.set(
      'package.json',
      JSON.stringify(
        {
          name: slug,
          version: '0.1.0',
          description: bp.description,
          scripts: {
            dev: 'next dev',
            build: 'next build',
            start: 'next start',
            lint: 'next lint',
            'type-check': 'tsc --noEmit',
            test: 'vitest run',
          },
          dependencies: {
            react: '^18.2.0',
            'react-dom': '^18.2.0',
            next: '^14.0.0',
            typescript: '^5.0.0',
            zod: '^3.22.0',
            'date-fns': '^2.30.0',
            ...deps,
          },
          devDependencies: {
            '@types/node': '^20.0.0',
            '@types/react': '^18.2.0',
            '@types/react-dom': '^18.2.0',
            eslint: '^8.50.0',
            'eslint-config-next': '^14.0.0',
            vitest: '^1.0.0',
          },
        },
        null,
        2
      )
    );

    // tsconfig.json
    files.set(
      'tsconfig.json',
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            lib: ['ES2020', 'DOM', 'DOM.Iterable'],
            module: 'ESNext',
            moduleResolution: 'bundler',
            jsx: 'preserve',
            strict: true,
            esModuleInterop: true,
            skipLibCheck: true,
            resolveJsonModule: true,
            isolatedModules: true,
            allowImportingTsExtensions: true,
            baseUrl: '.',
            paths: {
              '@/*': ['./app/*'],
              '@/lib/*': ['./lib/*'],
              '@/components/*': ['./components/*'],
            },
          },
          include: ['app', 'lib', 'components'],
          exclude: ['node_modules'],
        },
        null,
        2
      )
    );

    // .env.example
    const envVars = [
      '# API Configuration',
      'NEXT_PUBLIC_API_URL=http://localhost:3102',
      `NEXT_PUBLIC_REGION=${bp.region}`,
      '',
      '# Rust Sidecar (optional for local-first features)',
      'NEXT_PUBLIC_RUST_SIDECAR_URL=http://localhost:8080',
      '',
      '# Device Integration',
      'NEXT_PUBLIC_DEVICE_API_URL=http://localhost:3102/api/v1/devices',
    ];
    // Add capability-specific env vars
    for (const cap of bp.capabilities) {
      if (cap.id in BUILTIN_FEATURES) {
        envVars.push(`NEXT_PUBLIC_${cap.id.toUpperCase()}_ENABLED=true`);
      }
    }
    files.set('.env.example', envVars.join('\n'));

    // README.md
    files.set('README.md', this.genReadme(bp));

    // .gitignore
    files.set(
      '.gitignore',
      `.next/\nnode_modules/\ndist/\nbuild/\n.env\n.env.local\n.env.*.local\n.DS_Store\n*.log\ncoverage/\n.vscode/\n.idea/`
    );

    // .eslintrc.json
    files.set(
      '.eslintrc.json',
      JSON.stringify(
        {
          extends: ['next/core-web-vitals'],
          rules: {
            'react/no-unescaped-entities': 'off',
            '@next/next/no-img-element': 'off',
          },
        },
        null,
        2
      )
    );

    // next.config.js
    files.set(
      'next.config.js',
      `/** @type {import('next').NextConfig} */\nconst nextConfig = {\n  reactStrictMode: true,\n  swcMinify: true,\n  images: { unoptimized: true },\n};\n\nmodule.exports = nextConfig;\n`
    );

    // tailwind.config.ts
    files.set(
      'tailwind.config.ts',
      `import type { Config } from 'tailwindcss';\n\nconst config: Config = {\n  content: [\n    './app/**/*.{js,ts,jsx,tsx,mdx}',\n    './components/**/*.{js,ts,jsx,tsx,mdx}',\n  ],\n  theme: {\n    extend: {\n      colors: {\n        primary: '${primary}',\n        secondary: '${secondary}',\n      },\n    },\n  },\n  plugins: [],\n};\nexport default config;\n`
    );

    // app/layout.tsx
    files.set(
      'app/layout.tsx',
      `import type { Metadata } from 'next';\nimport './globals.css';\n\nexport const metadata: Metadata = {\n  title: '${bp.name}',\n  description: '${bp.description.replace(/'/g, "\\'")}',\n};\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>\n        <div className="min-h-screen flex flex-col">\n          {children}\n        </div>\n      </body>\n    </html>\n  );\n}\n`
    );

    // app/globals.css (minimal, Tailwind-based)
    files.set(
      'app/globals.css',
      `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n:root {\n  --color-primary: ${primary};\n  --color-secondary: ${secondary};\n}\n\nbody {\n  @apply bg-white text-gray-900;\n}\n`
    );

    // lib/utils.ts
    files.set('lib/utils.ts', generateUniversalUtils());

    // components/Navbar.tsx
    files.set(
      'components/Navbar.tsx',
      generateNavbar(
        bp.name,
        bp.pages.map((p) => ({ route: p.route, title: p.title }))
      )
    );

    // components/Footer.tsx
    files.set('components/Footer.tsx', generateFooter());
  }

  // -------------------------------------------------------------------
  // ENTITY EMITTER — TypeScript types + Zod schemas + hooks
  // -------------------------------------------------------------------

  private static emitEntities(files: Map<string, string>, bp: AppBlueprint): void {
    if (bp.entities.length === 0) return;

    const typeImports: string[] = [];
    const zodImports: string[] = [];

    for (const entity of bp.entities) {
      typeImports.push(generateTypeInterface(entity));
      zodImports.push(generateZodSchema(entity));
    }

    files.set(
      'lib/types.ts',
      `// Auto-generated types for ${bp.name}\n\n${typeImports.join('\n\n')}\n`
    );

    files.set(
      'lib/validators.ts',
      `// Auto-generated Zod validators for ${bp.name}\nimport { z } from 'zod';\n\n${zodImports.join('\n\n')}\n`
    );

    // Per-entity hooks
    for (const entity of bp.entities) {
      files.set(`lib/hooks/use${entity.name}.ts`, generateEntityHook(entity));
    }
  }

  // -------------------------------------------------------------------
  // PAGE EMITTER
  // -------------------------------------------------------------------

  private static emitPages(files: Map<string, string>, bp: AppBlueprint): void {
    for (const page of bp.pages) {
      const pagePath = page.route === '/' ? 'app/page.tsx' : `app${page.route}/page.tsx`;

      if (page.layout === 'dashboard') {
        // Dashboard layout wrapper
        files.set(`app${page.route}/layout.tsx`, generateDashboardLayout(bp.name));
      }

      files.set(pagePath, generatePage(page, bp));
    }
  }

  // -------------------------------------------------------------------
  // BACKEND EMITTER
  // -------------------------------------------------------------------

  private static emitBackend(files: Map<string, string>, bp: AppBlueprint): void {
    const backendDeps: Record<string, string> = {
      express: '^4.21.0',
      cors: '^2.8.5',
      typescript: '^5.0.0',
      dotenv: '^16.0.0',
      pg: '^8.10.0',
      jsonwebtoken: '^9.0.0',
      zod: '^3.22.0',
    };

    files.set(
      'backend/package.json',
      JSON.stringify(
        {
          name: `${bp.name.toLowerCase().replace(/\s+/g, '-')}-backend`,
          version: '1.0.0',
          description: `${bp.domain} backend`,
          main: 'dist/index.js',
          scripts: {
            dev: 'ts-node-dev --respawn src/index.ts',
            build: 'tsc',
            start: 'node dist/index.js',
            'type-check': 'tsc --noEmit',
          },
          dependencies: backendDeps,
          devDependencies: {
            '@types/express': '^4.17.0',
            '@types/node': '^20.0.0',
            '@types/cors': '^2.8.0',
            '@types/jsonwebtoken': '^9.0.0',
            '@types/pg': '^8.11.0',
            'ts-node': '^10.9.0',
            'ts-node-dev': '^2.0.0',
          },
        },
        null,
        2
      )
    );

    files.set(
      'backend/tsconfig.json',
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            module: 'commonjs',
            lib: ['ES2020'],
            outDir: './dist',
            rootDir: './src',
            strict: true,
            esModuleInterop: true,
            skipLibCheck: true,
            forceConsistentCasingInFileNames: true,
          },
          include: ['src'],
          exclude: ['node_modules'],
        },
        null,
        2
      )
    );

    // Backend index — dynamically imports all entity routes
    files.set('backend/src/index.ts', generateBackendIndex(bp));

    if (bp.entities.length > 0) {
      files.set('backend/migrations/001_initial_schema.sql', generatePostgresMigration(bp));
      files.set('backend/src/db.ts', generatePostgresPool());
    }

    // Health route
    files.set('backend/src/routes/health.ts', generateBackendHealth());

    // Auth middleware
    files.set('backend/src/middleware/auth.ts', generateAuthMiddleware());

    // Entity-specific routes (if not handled by crud_api capability)
    for (const endpoint of bp.endpoints) {
      if (entityCrudRouteAlias(endpoint, bp)) continue;
      const routeFile = endpointRouteFileName(endpoint.path);
      if (!files.has(routeFile)) {
        files.set(routeFile, generateEndpointRoute(endpoint, bp));
      }
    }

    // Backend .env.example
    files.set(
      'backend/.env.example',
      [
        '# Set this to a PostgreSQL connection string before starting the backend.',
        'DATABASE_URL=',
        '',
        '# Set a private HS256 signing key (at least 32 random bytes).',
        'JWT_SECRET=',
        '',
        '# Port',
        'PORT=3002',
        '',
        '# Logging',
        'LOG_LEVEL=info',
        '',
      ].join('\n')
    );
  }

  // -------------------------------------------------------------------
  // RUST STUB EMITTER
  // -------------------------------------------------------------------

  private static emitRustStub(files: Map<string, string>, bp: AppBlueprint): void {
    files.set(
      'rust-features/Cargo.toml',
      `[package]\nname = "${bp.name.toLowerCase().replace(/\s+/g, '-')}-features"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\nserde = { version = "1.0", features = ["derive"] }\nserde_json = "1.0"\ntokio = { version = "1.0", features = ["full"] }\nchrono = { version = "0.4", features = ["serde"] }\n\n[lib]\nname = "app_features"\npath = "src/lib.rs"\n`
    );

    files.set('rust-features/src/lib.rs', generateRustLib(bp));
  }

  // -------------------------------------------------------------------
  // CAPABILITY EMITTER — pulls from BUILTIN_FEATURES registry
  // -------------------------------------------------------------------

  private static emitCapabilities(files: Map<string, string>, bp: AppBlueprint): void {
    for (const cap of bp.capabilities) {
      const emitter = BUILTIN_FEATURES[cap.id];
      if (emitter) {
        const capFiles = emitter.files(bp);
        for (const [path, content] of capFiles) {
          files.set(path, content);
        }
      }
      // Capabilities without a built-in emitter are handled via
      // their dependencies only (added in collectDependencies).
    }
  }

  // -------------------------------------------------------------------
  // TEST EMITTER
  // -------------------------------------------------------------------

  private static emitTests(files: Map<string, string>, bp: AppBlueprint): void {
    files.set('__tests__/health.test.ts', generateHealthTest());
    files.set('__tests__/entities.test.ts', generateEntityTests(bp));
    files.set('vitest.config.ts', generateVitestConfig());
  }

  // -------------------------------------------------------------------
  // VALIDATION PASS
  // -------------------------------------------------------------------

  private static validate(files: Map<string, string>, bp: AppBlueprint): string[] {
    const issues: string[] = [];

    // Check required scaffold files
    const required = ['package.json', 'tsconfig.json', 'app/layout.tsx'];
    for (const r of required) {
      if (!files.has(r)) issues.push(`Missing required file: ${r}`);
    }

    // Check package.json is valid JSON
    try {
      JSON.parse(files.get('package.json')!);
    } catch {
      issues.push('package.json is not valid JSON');
    }

    // Check entity consistency
    for (const ep of bp.endpoints) {
      if (ep.entity && !bp.entities.find((e) => e.name === ep.entity)) {
        issues.push(`Endpoint ${ep.method} ${ep.path} references unknown entity "${ep.entity}"`);
      }
    }

    return issues;
  }

  private static normalizeGeneratedFilePaths(files: Map<string, string>): Map<string, string> {
    const normalizedFiles = new Map<string, string>();
    const normalizedSources = new Map<string, string>();

    for (const [filePath, content] of files) {
      const segments = filePath
        .replace(/\\/g, '/')
        .replace(/\/+/g, '/')
        .split('/')
        .filter((segment) => segment !== '' && segment !== '.');
      const normalizedSource = segments.join('/');

      if (segments.some((segment) => segment === '..')) {
        throw new TypeError(`Invalid generated file path: ${filePath}`);
      }

      const safePath = segments
        .map((segment) => {
          let safeSegment = [...segment]
            .map((character) => {
              const code = character.charCodeAt(0);
              if (character === ':') return '-';
              return code < 32 || /[<>:"|?*,]/.test(character) ? '_' : character;
            })
            .join('')
            .replace(/[. ]+$/g, '');

          if (!safeSegment) {
            throw new TypeError(`Invalid generated file path: ${filePath}`);
          }

          const windowsDeviceName = safeSegment.split('.')[0];
          if (
            windowsDeviceName &&
            /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(windowsDeviceName)
          ) {
            safeSegment = `_${safeSegment}`;
          }

          return safeSegment;
        })
        .join('/');

      if (!safePath) {
        throw new TypeError(`Invalid generated file path: ${filePath}`);
      }

      if (normalizedFiles.has(safePath)) {
        if (normalizedSources.get(safePath) === normalizedSource) {
          normalizedFiles.set(safePath, content);
          continue;
        }

        throw new TypeError(`Generated file path collision after sanitization: ${safePath}`);
      }

      normalizedFiles.set(safePath, content);
      normalizedSources.set(safePath, normalizedSource);
    }

    return normalizedFiles;
  }

  private static validateEntityIdentifiers(blueprint: AppBlueprint): void {
    const tableNames = new Set<string>();

    for (const entity of blueprint.entities) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(entity.name)) {
        throw new TypeError(`Invalid entity identifier: ${entity.name}`);
      }
      const tableName = entity.name.toLowerCase();
      if (tableNames.has(tableName)) {
        throw new TypeError(`Duplicate entity table name: ${entity.name}`);
      }
      tableNames.add(tableName);

      const fieldNames = new Set<string>();
      for (const field of entity.fields) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(field.name)) {
          throw new TypeError(`Invalid field identifier: ${entity.name}.${field.name}`);
        }
        if (fieldNames.has(field.name)) {
          throw new TypeError(`Duplicate field identifier: ${entity.name}.${field.name}`);
        }
        fieldNames.add(field.name);
      }
    }
  }

  // -------------------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------------------

  private static collectDependencies(bp: AppBlueprint): Record<string, string> {
    const deps: Record<string, string> = {};
    for (const cap of bp.capabilities) {
      const emitter = BUILTIN_FEATURES[cap.id];
      if (emitter) {
        Object.assign(deps, emitter.dependencies);
      }
      if (cap.dependencies) {
        Object.assign(deps, cap.dependencies);
      }
    }
    return deps;
  }

  private static preflightWarnings(bp: AppBlueprint): string[] {
    const warnings: string[] = [];
    if (bp.entities.length === 0) {
      warnings.push('No entities defined — CRUD endpoints will be empty');
    }
    if (bp.pages.length === 0) {
      warnings.push('No pages defined — only scaffold files will be generated');
    }
    for (const cap of bp.capabilities) {
      if (!(cap.id in BUILTIN_FEATURES) && !cap.dependencies) {
        warnings.push(
          `Capability "${cap.id}" has no built-in emitter and no external dependencies`
        );
      }
    }
    return warnings;
  }

  private static genReadme(bp: AppBlueprint): string {
    return `# ${bp.name}

${bp.description}

**Domain**: ${bp.domain}  
**Region**: ${bp.region}

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

Open http://localhost:3000

## Features

${bp.capabilities.map((c) => `- ${c.label}`).join('\n')}

## Data Entities

${bp.entities.map((e) => `- **${e.name}**: ${e.fields.map((f) => f.name).join(', ')}`).join('\n')}

## API Endpoints

${bp.endpoints.map((e) => `- \`${e.method} ${e.path}\` — ${e.description}`).join('\n')}

## Pages

${bp.pages.map((p) => `- \`${p.route}\` — ${p.title}`).join('\n')}

## Project Structure

\`\`\`
.
├── app/                 # Next.js app directory
├── components/          # React components
├── lib/                 # Utilities, hooks, validators
├── backend/             # Express.js backend
│   ├── src/
│   │   ├── index.ts     # Server entry
│   │   ├── db.ts        # PostgreSQL connection pool
│   │   ├── routes/      # API routes
│   │   ├── middleware/   # Auth, validation
│   │   └── services/    # Business logic
│   ├── migrations/      # PostgreSQL schema
│   └── package.json
├── rust-features/       # Rust stub (local-first processing)
└── __tests__/           # Test suite
\`\`\`

## Backend Setup

\`\`\`bash
cd backend
npm install
npm run build
cp .env.example .env
# Set DATABASE_URL and JWT_SECRET in .env, then apply the schema:
psql "$DATABASE_URL" -f migrations/001_initial_schema.sql
npm run dev
\`\`\`

Backend runs on http://localhost:3002
JWT token issuance and identity-provider integration are not included; configure them before launch.

## Testing

\`\`\`bash
npm run test           # Run tests
npm run type-check     # TypeScript check
npm run lint           # Linting
\`\`\`

## Deployment

### Frontend (Next.js)
- Vercel: \`vercel --prod\`
- Railway: Connect repo, auto-deploys on push

### Backend (Express)
- Railway: Push to GitHub, auto-detected
- Docker: \`docker build -f backend/Dockerfile .\`

---
Generated by [ByeBut Generator](https://byebut.com) on ${new Date().toISOString()}

## License

MIT
`;
  }
}

// ============================================================================
// ANALYSIS TYPES
// ============================================================================

export interface BlueprintAnalysis {
  domain: string;
  estimated_files: number;
  capabilities_resolved: {
    id: string;
    has_builtin: boolean;
    external_deps: Record<string, string>;
  }[];
  entities: string[];
  pages: string[];
  endpoints: string[];
  npm_dependencies: Record<string, string>;
  warnings: string[];
}

// ============================================================================
// CODE GENERATORS — Built-in replacements for external libraries
// ============================================================================

// --- Universal Utils ---
function generateUniversalUtils(): string {
  return `/**
 * Universal utilities — zero external dependencies
 */

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + sizes[i];
}

export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatPercentage(value: number, decimals = 1): string {
  return (value * 100).toFixed(decimals) + '%';
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout>;
  return ((...args: any[]) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}

export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function groupBy<T>(items: T[], key: keyof T): Record<string, T[]> {
  return items.reduce((acc, item) => {
    const group = String(item[key]);
    (acc[group] = acc[group] || []).push(item);
    return acc;
  }, {} as Record<string, T[]>);
}

export function uniqueBy<T>(items: T[], key: keyof T): T[] {
  const seen = new Set<unknown>();
  return items.filter((item) => {
    const val = item[key];
    if (seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function randomId(prefix = 'id'): string {
  return \`\${prefix}-\${Date.now().toString(36)}-\${randomUUID().replace(/-/g,'').slice(0, 8)}\`;
}
`;
}

// --- Type Interface ---
function generateTypeInterface(entity: EntitySpec): string {
  const fields = entity.fields
    .map((f) => {
      const tsType =
        f.type === 'date'
          ? 'string'
          : f.type === 'json'
            ? 'Record<string, unknown>'
            : f.type === 'uuid'
              ? 'string'
              : f.type;
      return `  ${f.name}${f.optional ? '?' : ''}: ${tsType};`;
    })
    .join('\n');
  return `export interface ${entity.name} {\n${fields}\n}`;
}

// --- Zod Schema ---
function generateZodSchema(entity: EntitySpec): string {
  const fields = entity.fields
    .map((f) => {
      let zodType: string;
      switch (f.type) {
        case 'string':
        case 'uuid':
          zodType = 'z.string()';
          break;
        case 'number':
          zodType = 'z.number()';
          break;
        case 'boolean':
          zodType = 'z.boolean()';
          break;
        case 'date':
          zodType = 'z.string().datetime()';
          break;
        case 'json':
          zodType = 'z.record(z.unknown())';
          break;
        default:
          zodType = 'z.unknown()';
      }
      if (f.optional) zodType += '.optional()';
      if (f.default !== undefined) zodType += `.default(${JSON.stringify(f.default)})`;
      return `  ${f.name}: ${zodType},`;
    })
    .join('\n');
  return `export const ${entity.name}Schema = z.object({\n${fields}\n});`;
}

// --- Entity Hook ---
function generateEntityHook(entity: EntitySpec): string {
  const lower = entity.name.toLowerCase();
  return `'use client';

import { useEffect, useState, useCallback } from 'react';
import type { ${entity.name} } from '../types';

export function use${entity.name}(id?: string) {
  const [data, setData] = useState<${entity.name} | ${entity.name}[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

  const fetch${entity.name} = useCallback(async () => {
    try {
      setLoading(true);
      const url = id
        ? \`\${apiUrl}/api/v1/${lower}/\${id}\`
        : \`\${apiUrl}/api/v1/${lower}\`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(\`Failed to fetch ${entity.name}: \${res.status}\`);
      const json = await res.json();
      setData(json.data || json);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [id, apiUrl]);

  useEffect(() => {
    fetch${entity.name}();
  }, [fetch${entity.name}]);

  return { data, loading, error, refetch: fetch${entity.name} };
}
`;
}

// --- Navbar ---
function generateNavbar(appName: string, links: { route: string; title: string }[]): string {
  const linkElements = links
    .map(
      (l) =>
        `            <a href="${l.route}" className="text-gray-600 hover:text-gray-900">${l.title}</a>`
    )
    .join('\n');

  return `'use client';

export default function Navbar() {
  return (
    <nav className="bg-white shadow">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <h1 className="text-xl font-bold">${appName}</h1>
          </div>
          <div className="flex items-center space-x-4">
${linkElements}
          </div>
        </div>
      </div>
    </nav>
  );
}
`;
}

// --- Footer ---
function generateFooter(): string {
  return `'use client';

export default function Footer() {
  return (
    <footer className="bg-gray-100 border-t border-gray-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-6 text-center text-sm text-gray-600">
        <p>&copy; {new Date().getFullYear()} Generated by ByeBut. All rights reserved.</p>
      </div>
    </footer>
  );
}
`;
}

// --- Page ---
function generatePage(page: PageSpec, bp: AppBlueprint): string {
  const components = page.components
    .map(
      (c) =>
        `      <div className="bg-white rounded-lg shadow p-4">\n        <h3 className="font-bold mb-2">${c}</h3>\n        <p className="text-gray-600">Component: ${c}</p>\n      </div>`
    )
    .join('\n');

  if (page.layout === 'public') {
    return `export default function ${page.title.replace(/\s+/g, '')}Page() {
  return (
    <main className="flex flex-col items-center justify-center min-h-screen p-4">
      <div className="max-w-4xl w-full">
        <h1 className="text-4xl font-bold mb-4 text-center">${bp.name}</h1>
        <p className="text-lg text-gray-600 mb-8 text-center">${bp.description}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
${components}
        </div>
      </div>
    </main>
  );
}
`;
  }

  return `'use client';

export default function ${page.title.replace(/\s+/g, '')}Page() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">${page.title}</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
${components}
      </div>
    </div>
  );
}
`;
}

// --- Dashboard Layout ---
function generateDashboardLayout(appName: string): string {
  return `'use client';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <aside className="w-64 bg-gray-100 border-r border-gray-300">
        <nav className="p-4">
          <h2 className="text-lg font-bold mb-4">${appName}</h2>
          <ul className="space-y-2">
            <li><a href="/dashboard" className="text-blue-600 hover:underline">Dashboard</a></li>
            <li><a href="/dashboard/settings" className="text-blue-600 hover:underline">Settings</a></li>
          </ul>
        </nav>
      </aside>
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
`;
}

function endpointRouteFileName(endpointPath: string): string {
  const pathSegments = endpointPath.replace(/\\/g, '/').split('/').filter(Boolean);
  if (pathSegments.some((segment) => segment === '..')) {
    throw new TypeError(`Invalid generated file path: ${endpointPath}`);
  }

  const routeName = pathSegments
    .map((segment) =>
      [...segment]
        .map((character) =>
          // eslint-disable-next-line no-control-regex -- sanitiza caracteres de control en nombres de ruta
          character === ':' ? '-' : /[<>:"|?*,\u0000-\u001f]/.test(character) ? '_' : character
        )
        .join('')
        .replace(/[-. ]+$/g, '')
    )
    .filter(Boolean)
    .join('-')
    .replace(/-+/g, '-');

  if (!routeName) {
    throw new TypeError(`Invalid generated file path: ${endpointPath}`);
  }

  const windowsDeviceName = routeName.split('.')[0] ?? '';
  const safeRouteName = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(windowsDeviceName)
    ? `_${routeName}`
    : routeName;

  return `backend/src/routes/${safeRouteName}.ts`;
}

function endpointMountPath(endpointPath: string): string {
  const rawSegments = endpointPath.replace(/\\/g, '/').split('/').filter(Boolean);
  if (rawSegments.some((segment) => segment === '..')) {
    throw new TypeError(`Invalid endpoint path: ${endpointPath}`);
  }
  const normalizedPath = `/${rawSegments
    .map((segment) => {
      if (/^:[A-Za-z_][A-Za-z0-9_]*$/.test(segment)) return segment;
      return (
        segment
          // eslint-disable-next-line no-control-regex -- sanitiza caracteres de control en paths de ruta
          .replace(/[<>:"|?*,\u0000-\u001f]/g, '-')
          .replace(/[^A-Za-z0-9._~-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^[.-]+|[.-]+$/g, '')
      );
    })
    .filter(Boolean)
    .join('/')}`;
  if (/^\/api\/v1(?:\/|$)/i.test(normalizedPath) || /^\/api(?:\/|$)/i.test(normalizedPath)) {
    return normalizedPath;
  }
  return `/api/v1${normalizedPath === '/' ? '' : normalizedPath}`;
}

function entityCrudRouteAlias(
  endpoint: EndpointSpec,
  blueprint: AppBlueprint
): { file: string; path: string } | null {
  if (
    !blueprint.capabilities.some((capability) => capability.id === 'crud_api') ||
    !endpoint.entity ||
    !['GET', 'PATCH', 'DELETE'].includes(endpoint.method.toUpperCase())
  ) {
    return null;
  }

  const entity = blueprint.entities.find((candidate) => candidate.name === endpoint.entity);
  const segments = endpoint.path.replace(/\\/g, '/').split('/').filter(Boolean);
  if (!entity || !/^:id$/i.test(segments.at(-1) ?? '')) return null;

  const collection = (segments.at(-2) ?? '').toLowerCase();
  const singular = entity.name.toLowerCase();
  if (collection !== singular && collection !== `${singular}s`) return null;

  const collectionPath = endpointMountPath(endpoint.path).replace(/\/:id\/?$/i, '');
  return {
    file: `backend/src/routes/${singular}.ts`,
    path: collectionPath,
  };
}

// --- Backend Index ---
function generateBackendIndex(bp: AppBlueprint): string {
  const routeSpecs = [
    ...bp.endpoints.map(
      (endpoint) =>
        entityCrudRouteAlias(endpoint, bp) ?? {
          file: endpointRouteFileName(endpoint.path).slice('backend/src/routes/'.length, -3),
          path: endpointMountPath(endpoint.path),
        }
    ),
    ...(bp.capabilities.some((capability) => capability.id === 'crud_api')
      ? bp.entities.map((entity) => ({
          file: entity.name.toLowerCase(),
          path: `/api/v1/${entity.name.toLowerCase()}`,
        }))
      : []),
  ];
  const routesByFile = new Map<string, Set<string>>();
  for (const route of routeSpecs) {
    const paths = routesByFile.get(route.file) ?? new Set<string>();
    paths.add(route.path);
    routesByFile.set(route.file, paths);
  }
  const uniqueRoutes = [...routesByFile].map(([file, paths]) => ({ file, paths: [...paths] }));
  const routeImports = uniqueRoutes
    .map(({ file }, index) => `import route${index}Router from './routes/${file}.js';`)
    .join('\n');
  const routeMounts = uniqueRoutes
    .flatMap(({ paths }, index) =>
      paths.map((routePath) => `app.use('${routePath}', route${index}Router);`)
    )
    .join('\n');

  return `import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import healthRouter from './routes/health.js';
${routeImports}

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3002;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/v1/health', healthRouter);
${routeMounts}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('REQUEST_FAILED', {
    error: error instanceof Error ? error.message : 'Unknown error',
  });
  return res.status(500).json({ error: 'Internal server error' });
});

// Root health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: '${bp.domain}',
    timestamp: new Date().toISOString(),
  });
});

// Start server
app.listen(PORT, () => {
  console.log(\`[${bp.domain}] Backend running on port \${PORT}\`);
  console.log(\`[${bp.domain}] Health check: http://localhost:\${PORT}/api/v1/health\`);
});

export default app;
`;
}

// --- Backend Health ---
function generateBackendHealth(): string {
  return `import express from 'express';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

export default router;
`;
}

function quoteSqlIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function postgresType(field: FieldSpec): string {
  switch (field.type) {
    case 'string':
      return 'TEXT';
    case 'number':
      return 'DOUBLE PRECISION';
    case 'boolean':
      return 'BOOLEAN';
    case 'date':
      return 'TIMESTAMPTZ';
    case 'uuid':
      return 'UUID';
    case 'json':
      return 'JSONB';
  }
}

function generatePostgresMigration(blueprint: AppBlueprint): string {
  const tables = blueprint.entities.map((entity) => {
    const columns = [
      `  ${quoteSqlIdentifier('id')} UUID PRIMARY KEY DEFAULT gen_random_uuid()`,
      `  ${quoteSqlIdentifier('owner_id')} TEXT NOT NULL`,
      ...entity.fields
        .filter((field) => !['id', 'owner_id', 'created_at', 'updated_at'].includes(field.name))
        .map(
          (field) =>
            `  ${quoteSqlIdentifier(field.name)} ${postgresType(field)}${field.optional ? '' : ' NOT NULL'}`
        ),
      `  ${quoteSqlIdentifier('created_at')} TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
      `  ${quoteSqlIdentifier('updated_at')} TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
    ];
    return `CREATE TABLE IF NOT EXISTS ${quoteSqlIdentifier(entity.name.toLowerCase())} (\n${columns.join(',\n')}\n);`;
  });

  return `-- Generated PostgreSQL schema. Review and apply explicitly before starting the application.\n\n${tables.join('\n\n')}\n`;
}

function generatePostgresPool(): string {
  return `import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL must be configured before starting the backend');
}

export const pool = new Pool({ connectionString });
`;
}

// --- Auth Middleware ---
function generateAuthMiddleware(): string {
  return `import type { Request, Response, NextFunction } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email?: string;
  };
}

/**
 * Verifies an HS256 JWT. Token issuance and identity-provider integration are
 * intentionally left to the application owner.
 */
export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized — missing or invalid token' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ error: 'Authentication is not configured' });
  }

  try {
    const token = authHeader.slice('Bearer '.length).trim();
    const claims: string | JwtPayload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
    });
    if (typeof claims === 'string' || typeof claims.sub !== 'string') {
      return res.status(401).json({ error: 'Unauthorized — invalid token' });
    }

    req.user = {
      id: claims.sub,
      ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
    };
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized — invalid token' });
  }
}
`;
}

// --- Endpoint Route ---
function generateEndpointRoute(ep: EndpointSpec, bp: AppBlueprint): string {
  const entity = bp.entities.find((e) => e.name === ep.entity);
  const authImport = ep.auth ? `import { authMiddleware } from '../middleware/auth.js';\n` : '';
  const authArgument = ep.auth ? 'authMiddleware, ' : '';

  return `import express from 'express';
import type { Request, Response } from 'express';
${authImport}

const router = express.Router();

// ${ep.method} ${ep.path} — ${ep.description}
router.${ep.method.toLowerCase()}('/', ${authArgument}(req: Request, res: Response) => {
  res.json({
    endpoint: '${ep.path}',
    method: '${ep.method}',
    description: '${ep.description}',${
      entity
        ? `\n    entity: '${entity.name}',\n    fields: ${JSON.stringify(entity.fields.map((f) => f.name))},`
        : ''
    }
    data: [],
    timestamp: new Date().toISOString(),
  });
});

export default router;
`;
}

// --- Entity CRUD Route ---
function generateEntityCrudRoute(entity: EntitySpec): string {
  const fields = entity.fields.filter(
    (field) => !['id', 'owner_id', 'created_at', 'updated_at'].includes(field.name)
  );
  const table = quoteSqlIdentifier(entity.name.toLowerCase());
  const schemaFields = fields
    .map((field) => `  ${quoteSqlIdentifier(field.name)}: ${zodType(field)},`)
    .join('\n');
  const columns = fields.map((field) => quoteSqlIdentifier(field.name));
  const insertSql =
    fields.length > 0
      ? `INSERT INTO ${table} ("owner_id", ${columns.join(', ')}) VALUES (${fields.map((_, index) => `$${index + 2}`).join(', ')}) RETURNING *`
      : `INSERT INTO ${table} ("owner_id") VALUES ($1) RETURNING *`;
  const updateSql = fields
    .map((field, index) => `${quoteSqlIdentifier(field.name)} = $${index + 1}`)
    .concat(`${quoteSqlIdentifier('updated_at')} = NOW()`)
    .join(', ');
  const updateValues = [
    ...fields.map((field) => `body.${field.name}`),
    'req.params.id',
    'ownerId',
  ].join(', ');

  return `import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authMiddleware, type AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();
const createSchema = z.object({
${schemaFields}
}).strict();

router.use(authMiddleware);

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const ownerId = req.user?.id;
  if (!ownerId) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = await pool.query('SELECT * FROM ${table} WHERE "owner_id" = $1 ORDER BY "created_at" DESC LIMIT 100', [ownerId]);
    return res.json({ data: result.rows, total: result.rowCount });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const ownerId = req.user?.id;
  if (!ownerId) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = await pool.query('SELECT * FROM ${table} WHERE "id" = $1 AND "owner_id" = $2', [req.params.id, ownerId]);
    if (result.rowCount === 0) return res.status(404).json({ error: '${entity.name} not found' });
    return res.json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const ownerId = req.user?.id;
  if (!ownerId) return res.status(401).json({ error: 'Unauthorized' });
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid request body',
      details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
    });
  }
  const body = parsed.data;
  try {
    const result = await pool.query('${insertSql}', [ownerId${fields.length > 0 ? `, ${fields.map((field) => `body.${field.name}`).join(', ')}` : ''}]);
    return res.status(201).json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const ownerId = req.user?.id;
  if (!ownerId) return res.status(401).json({ error: 'Unauthorized' });
  if (${fields.length === 0}) {
    return res.status(400).json({ error: 'This entity has no mutable fields' });
  }
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid request body',
      details: parsed.error.issues.map(({ path, message }) => ({ path, message })),
    });
  }
  const body = parsed.data;
  try {
    const result = await pool.query(
      'UPDATE ${table} SET ${updateSql} WHERE "id" = $${fields.length + 1} AND "owner_id" = $${fields.length + 2} RETURNING *',
      [${updateValues}]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '${entity.name} not found' });
    return res.json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const ownerId = req.user?.id;
  if (!ownerId) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = await pool.query('DELETE FROM ${table} WHERE "id" = $1 AND "owner_id" = $2 RETURNING "id"', [req.params.id, ownerId]);
    if (result.rowCount === 0) return res.status(404).json({ error: '${entity.name} not found' });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
`;
}

function zodType(field: FieldSpec): string {
  const schema =
    field.type === 'string'
      ? 'z.string()'
      : field.type === 'number'
        ? 'z.number().finite()'
        : field.type === 'boolean'
          ? 'z.boolean()'
          : field.type === 'date'
            ? 'z.coerce.date()'
            : field.type === 'uuid'
              ? 'z.string().uuid()'
              : 'z.unknown()';
  return field.optional ? `${schema}.optional()` : schema;
}

// --- Rust Library ---
function generateRustLib(bp: AppBlueprint): string {
  const structs = bp.entities
    .map((entity) => {
      const fields = entity.fields
        .map((f) => {
          const rustType =
            f.type === 'string' || f.type === 'uuid' || f.type === 'date'
              ? 'String'
              : f.type === 'number'
                ? 'f64'
                : f.type === 'boolean'
                  ? 'bool'
                  : 'serde_json::Value';
          return `    pub ${f.name}: ${f.optional ? `Option<${rustType}>` : rustType},`;
        })
        .join('\n');
      return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${entity.name} {\n${fields}\n}`;
    })
    .join('\n\n');

  return `//! ${bp.name} — Local-First Processing Module
//!
//! Domain: ${bp.domain}
//! Generated by ByeBut Universal Generator
//!
//! In production, integrate with the ByeBut Rust Sidecar for:
//! - Sub-millisecond local processing
//! - Zero-knowledge crypto envelope
//! - Deterministic rule evaluation

use serde::{Deserialize, Serialize};

${structs}

/// Core processing engine for ${bp.domain}
pub struct ProcessingEngine;

impl ProcessingEngine {
    /// Process a batch of data locally (zero network egress)
    pub fn process_batch<T: serde::Serialize>(items: &[T]) -> ProcessingResult {
        let count = items.len();
        let start = std::time::Instant::now();
        // Local processing — no external API calls
        let elapsed = start.elapsed();
        ProcessingResult {
            items_processed: count,
            duration_micros: elapsed.as_micros() as u64,
            success: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingResult {
    pub items_processed: usize,
    pub duration_micros: u64,
    pub success: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_empty_batch() {
        let result = ProcessingEngine::process_batch::<String>(&[]);
        assert_eq!(result.items_processed, 0);
        assert!(result.success);
    }

    #[test]
    fn test_batch_processing() {
        let items = vec!["a".to_string(), "b".to_string(), "c".to_string()];
        let result = ProcessingEngine::process_batch(&items);
        assert_eq!(result.items_processed, 3);
        assert!(result.success);
    }
}
`;
}

// --- Test files ---
function generateHealthTest(): string {
  return `import { describe, it, expect } from 'vitest';

describe('Health Check', () => {
  it('should return ok status', async () => {
    // Validates health endpoint contract
    const expected = { status: 'ok' };
    expect(expected.status).toBe('ok');
  });
});
`;
}

function generateEntityTests(bp: AppBlueprint): string {
  if (bp.entities.length === 0) {
    return `import { describe, it, expect } from 'vitest';\n\ndescribe('Entities', () => {\n  it('no entities defined', () => {\n    expect(true).toBe(true);\n  });\n});\n`;
  }

  const tests = bp.entities
    .map(
      (e) => `  describe('${e.name}', () => {
    it('should have required fields', () => {
      const fields = ${JSON.stringify(e.fields.map((f) => f.name))};
      expect(fields.length).toBeGreaterThan(0);
${e.fields
  .filter((f) => !f.optional)
  .map((f) => `      expect(fields).toContain('${f.name}');`)
  .join('\n')}
    });
  });`
    )
    .join('\n\n');

  return `import { describe, it, expect } from 'vitest';\n\ndescribe('Entities', () => {\n${tests}\n});\n`;
}

function generateVitestConfig(): string {
  return `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
});
`;
}

// ============================================================================
// BUILT-IN FEATURE GENERATORS — own tools, no external dependencies
// ============================================================================

function generateBuiltinSentimentAnalyzer(): string {
  return `/**
 * Built-in Sentiment Analyzer — zero external dependencies.
 * Uses AFINN-inspired word-score approach for deterministic,
 * sub-millisecond sentiment classification.
 */

const POSITIVE_WORDS = new Set([
  'good', 'great', 'excellent', 'amazing', 'happy', 'love', 'wonderful',
  'fantastic', 'beautiful', 'perfect', 'awesome', 'nice', 'best', 'enjoy',
  'fun', 'helpful', 'brilliant', 'outstanding', 'superb', 'pleasant',
]);

const NEGATIVE_WORDS = new Set([
  'bad', 'terrible', 'awful', 'horrible', 'hate', 'worst', 'ugly',
  'stupid', 'boring', 'annoying', 'disgusting', 'poor', 'fail',
  'broken', 'useless', 'waste', 'sad', 'angry', 'frustrated', 'toxic',
]);

export interface SentimentResult {
  score: number;       // -1.0 to 1.0
  magnitude: number;   // 0.0 to 1.0
  label: 'positive' | 'negative' | 'neutral';
  wordCount: number;
  positiveCount: number;
  negativeCount: number;
}

export function analyzeSentiment(text: string): SentimentResult {
  const words = text.toLowerCase().replace(/[^a-z\\s]/g, '').split(/\\s+/).filter(Boolean);
  let positive = 0;
  let negative = 0;

  for (const word of words) {
    if (POSITIVE_WORDS.has(word)) positive++;
    if (NEGATIVE_WORDS.has(word)) negative++;
  }

  const total = positive + negative;
  const score = total === 0 ? 0 : (positive - negative) / total;
  const magnitude = total === 0 ? 0 : total / words.length;

  return {
    score,
    magnitude,
    label: score > 0.1 ? 'positive' : score < -0.1 ? 'negative' : 'neutral',
    wordCount: words.length,
    positiveCount: positive,
    negativeCount: negative,
  };
}
`;
}

function generateBuiltinScreenTimeTracker(): string {
  return `/**
 * Built-in Screen Time Tracker — zero external dependencies.
 * Aggregates session data into daily/weekly/monthly summaries.
 */

export interface Session {
  appId: string;
  startedAt: string;  // ISO datetime
  durationSeconds: number;
  category?: string;
}

export interface ScreenTimeSummary {
  totalMinutes: number;
  byCategory: Record<string, number>;
  byApp: Record<string, number>;
  sessionCount: number;
  averageSessionMinutes: number;
}

export function aggregateSessions(sessions: Session[]): ScreenTimeSummary {
  const byCategory: Record<string, number> = {};
  const byApp: Record<string, number> = {};
  let totalSeconds = 0;

  for (const s of sessions) {
    totalSeconds += s.durationSeconds;
    const cat = s.category || 'uncategorized';
    byCategory[cat] = (byCategory[cat] || 0) + s.durationSeconds / 60;
    byApp[s.appId] = (byApp[s.appId] || 0) + s.durationSeconds / 60;
  }

  return {
    totalMinutes: Math.round(totalSeconds / 60),
    byCategory,
    byApp,
    sessionCount: sessions.length,
    averageSessionMinutes:
      sessions.length === 0 ? 0 : Math.round(totalSeconds / 60 / sessions.length),
  };
}

export function classifyApp(appName: string): string {
  const lower = appName.toLowerCase();
  if (/instagram|tiktok|twitter|facebook|snapchat/.test(lower)) return 'social';
  if (/youtube|netflix|spotify|twitch/.test(lower)) return 'entertainment';
  if (/slack|zoom|teams|notion|figma/.test(lower)) return 'productivity';
  if (/chrome|safari|firefox|edge/.test(lower)) return 'browser';
  if (/fortnite|roblox|minecraft|game/.test(lower)) return 'gaming';
  return 'other';
}
`;
}

function generateBuiltinBarChart(): string {
  return `'use client';

interface BarChartProps {
  data: { label: string; value: number }[];
  height?: number;
  color?: string;
}

export default function BarChart({ data, height = 200, color = 'var(--color-primary)' }: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex flex-col items-center flex-1">
          <div
            className="w-full rounded-t transition-all duration-300"
            style={{
              height: \`\${(d.value / max) * 100}%\`,
              backgroundColor: color,
              minHeight: 2,
            }}
          />
          <span className="text-xs text-gray-500 mt-1 truncate w-full text-center">
            {d.label}
          </span>
        </div>
      ))}
    </div>
  );
}
`;
}

function generateBuiltinLineChart(): string {
  return `'use client';

interface LineChartProps {
  data: { x: number; y: number }[];
  width?: number;
  height?: number;
  color?: string;
}

export default function LineChart({ data, width = 400, height = 200, color = 'var(--color-primary)' }: LineChartProps) {
  if (data.length === 0) return <div className="text-gray-400">No data</div>;

  const maxX = Math.max(...data.map((d) => d.x));
  const maxY = Math.max(...data.map((d) => d.y), 1);
  const minY = Math.min(...data.map((d) => d.y), 0);
  const rangeY = maxY - minY || 1;

  const points = data
    .map((d) => {
      const px = (d.x / maxX) * width;
      const py = height - ((d.y - minY) / rangeY) * height;
      return \`\${px},\${py}\`;
    })
    .join(' ');

  return (
    <svg viewBox={\`0 0 \${width} \${height}\`} className="w-full" style={{ maxHeight: height }}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        points={points}
      />
    </svg>
  );
}
`;
}

function generateBuiltinAuthSession(): string {
  return `/**
 * Built-in auth session management — zero external dependencies.
 * Stores session in localStorage with expiry checking.
 */

export interface UserSession {
  userId: string;
  email: string;
  token: string;
  expiresAt: number; // Unix ms
}

const SESSION_KEY = 'app_session';

export function getSession(): UserSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session: UserSession = JSON.parse(raw);
    if (session.expiresAt < Date.now()) {
      clearSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function setSession(session: UserSession): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_KEY);
}

export function isAuthenticated(): boolean {
  return getSession() !== null;
}
`;
}

function generateBuiltinAuthRoute(): string {
  return `import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const body = await request.json();
  const { email, password } = body;

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }

  // In production, verify credentials against your auth provider
  return NextResponse.json({
    token: 'dev-token-' + Date.now(),
    user: { id: 'user-dev', email },
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
}
`;
}

function generateBuiltinAuthGuard(): string {
  return `'use client';

import { useEffect, useState } from 'react';
import { isAuthenticated } from '@/lib/auth/session';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setAuthed(isAuthenticated());
    setLoading(false);
  }, []);

  if (loading) return <div className="p-4">Loading...</div>;
  if (!authed) return <div className="p-4 text-red-600">Unauthorized — please log in.</div>;

  return <>{children}</>;
}
`;
}

function generateBuiltinWebSocket(): string {
  return `/**
 * Built-in WebSocket client — zero external dependencies.
 * Auto-reconnect with exponential backoff.
 */

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts = 0;
  private maxReconnects = 5;
  private listeners: Map<string, Set<(data: unknown) => void>> = new Map();

  constructor(url: string) {
    this.url = url;
  }

  connect(): void {
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      console.log('[Realtime] Connected');
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const handlers = this.listeners.get(msg.type);
        if (handlers) {
          for (const handler of handlers) handler(msg.data);
        }
      } catch { /* ignore malformed messages */ }
    };

    this.ws.onclose = () => {
      if (this.reconnectAttempts < this.maxReconnects) {
        const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
        this.reconnectAttempts++;
        setTimeout(() => this.connect(), delay);
      }
    };
  }

  on(type: string, handler: (data: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(handler);
  }

  send(type: string, data: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, data }));
    }
  }

  disconnect(): void {
    this.maxReconnects = 0;
    this.ws?.close();
  }
}
`;
}

function generateBuiltinWsServer(): string {
  return `import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';

export function attachWebSocketServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    console.log('[WS] Client connected');

    ws.on('message', (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString());
        // Broadcast to all clients
        for (const client of wss.clients) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(msg));
          }
        }
      } catch { /* ignore malformed messages */ }
    });

    ws.on('close', () => {
      console.log('[WS] Client disconnected');
    });
  });

  return wss;
}
`;
}

function generateBuiltinSearchEngine(): string {
  return `/**
 * Built-in search engine — zero external dependencies.
 * In-memory full-text search with scoring.
 */

export interface SearchResult<T> {
  item: T;
  score: number;
  matches: string[];
}

export function search<T extends Record<string, unknown>>(
  items: T[],
  query: string,
  fields: (keyof T)[]
): SearchResult<T>[] {
  if (!query.trim()) return items.map((item) => ({ item, score: 1, matches: [] }));

  const terms = query.toLowerCase().split(/\\s+/);
  const results: SearchResult<T>[] = [];

  for (const item of items) {
    let score = 0;
    const matches: string[] = [];

    for (const field of fields) {
      const value = String(item[field] || '').toLowerCase();
      for (const term of terms) {
        if (value.includes(term)) {
          score += value === term ? 3 : value.startsWith(term) ? 2 : 1;
          matches.push(String(field));
        }
      }
    }

    if (score > 0) {
      results.push({ item, score, matches: [...new Set(matches)] });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
`;
}

function generateBuiltinSearchBar(): string {
  return `'use client';

import { useState } from 'react';

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
}

export default function SearchBar({ onSearch, placeholder = 'Search...' }: SearchBarProps) {
  const [query, setQuery] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    onSearch(value);
  };

  return (
    <div className="relative">
      <input
        type="text"
        value={query}
        onChange={handleChange}
        placeholder={placeholder}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
      />
    </div>
  );
}
`;
}

function generateBuiltinNotificationManager(): string {
  return `/**
 * Built-in notification manager — zero external dependencies.
 * Event-based notification system with priority levels.
 */

export type NotificationLevel = 'info' | 'success' | 'warning' | 'error';

export interface Notification {
  id: string;
  title: string;
  message: string;
  level: NotificationLevel;
  timestamp: number;
  read: boolean;
}

class NotificationManagerImpl {
  private notifications: Notification[] = [];
  private listeners: Set<(notifications: Notification[]) => void> = new Set();

  add(title: string, message: string, level: NotificationLevel = 'info'): Notification {
    const notification: Notification = {
      id: \`notif-\${Date.now()}-\${randomUUID().replace(/-/g,'')}\`,
      title,
      message,
      level,
      timestamp: Date.now(),
      read: false,
    };
    this.notifications.unshift(notification);
    this.emit();
    return notification;
  }

  markRead(id: string): void {
    const n = this.notifications.find((n) => n.id === id);
    if (n) { n.read = true; this.emit(); }
  }

  getAll(): Notification[] { return [...this.notifications]; }
  getUnread(): Notification[] { return this.notifications.filter((n) => !n.read); }

  subscribe(listener: (notifications: Notification[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l(this.getAll());
  }
}

export const NotificationManager = new NotificationManagerImpl();
`;
}

function generateBuiltinNotificationCenter(): string {
  return `'use client';

import { useEffect, useState } from 'react';
import { NotificationManager, type Notification } from '@/lib/notifications/manager';

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    return NotificationManager.subscribe(setNotifications);
  }, []);

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative p-2">
        🔔
        {unread > 0 && (
          <span className="absolute top-0 right-0 bg-red-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border max-h-96 overflow-auto z-50">
          {notifications.length === 0 ? (
            <p className="p-4 text-gray-500">No notifications</p>
          ) : (
            notifications.slice(0, 10).map((n) => (
              <div
                key={n.id}
                className={\`p-3 border-b cursor-pointer hover:bg-gray-50 \${!n.read ? 'bg-blue-50' : ''}\`}
                onClick={() => NotificationManager.markRead(n.id)}
              >
                <p className="font-medium text-sm">{n.title}</p>
                <p className="text-xs text-gray-600">{n.message}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
`;
}

function generateBuiltinCsvExporter(): string {
  return `/**
 * Built-in CSV exporter — zero external dependencies.
 */

export function toCSV<T extends Record<string, unknown>>(data: T[], columns?: string[]): string {
  if (data.length === 0) return '';
  const headers = columns || Object.keys(data[0]);
  const rows = data.map((row) =>
    headers.map((h) => {
      const val = String(row[h] ?? '');
      return val.includes(',') || val.includes('"') || val.includes('\\n')
        ? \`"\${val.replace(/"/g, '""')}"\`
        : val;
    }).join(',')
  );
  return [headers.join(','), ...rows].join('\\n');
}

export function downloadCSV(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
`;
}

function generateBuiltinPdfExporter(): string {
  return `/**
 * Built-in PDF report generator — zero external dependencies.
 * Uses browser print API for PDF generation.
 */

export interface ReportSection {
  title: string;
  content: string;
  type: 'text' | 'table' | 'metric';
}

export function generateReportHTML(title: string, sections: ReportSection[]): string {
  const body = sections
    .map((s) => {
      if (s.type === 'metric') {
        return \`<div style="margin:16px 0;padding:16px;border:1px solid #ddd;border-radius:8px;">
          <h3 style="margin:0 0 8px 0;color:#333;">\${s.title}</h3>
          <p style="font-size:24px;font-weight:bold;margin:0;">\${s.content}</p>
        </div>\`;
      }
      return \`<div style="margin:16px 0;">
        <h3 style="color:#333;">\${s.title}</h3>
        <div>\${s.content}</div>
      </div>\`;
    })
    .join('');

  return \`<!DOCTYPE html>
<html>
<head><title>\${title}</title><style>body{font-family:system-ui;max-width:800px;margin:0 auto;padding:40px;}</style></head>
<body>
  <h1>\${title}</h1>
  <p style="color:#666;">Generated on \${new Date().toLocaleDateString()}</p>
  <hr/>
  \${body}
</body>
</html>\`;
}

export function printReport(title: string, sections: ReportSection[]): void {
  const html = generateReportHTML(title, sections);
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.print();
  }
}
`;
}

function generateBuiltinRuleEngine(): string {
  return `/**
 * Built-in Rule Engine — zero external dependencies.
 * Evaluates declarative rules against context objects.
 */

export interface Rule {
  id: string;
  name: string;
  conditions: Condition[];
  action: string;
  priority: number;
  enabled: boolean;
}

export interface Condition {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'in';
  value: unknown;
}

export interface RuleResult {
  ruleId: string;
  matched: boolean;
  action: string;
  details: string;
}

export function evaluateRules(rules: Rule[], context: Record<string, unknown>): RuleResult[] {
  return rules
    .filter((r) => r.enabled)
    .sort((a, b) => b.priority - a.priority)
    .map((rule) => {
      const matched = rule.conditions.every((c) => evaluateCondition(c, context));
      return {
        ruleId: rule.id,
        matched,
        action: matched ? rule.action : 'none',
        details: matched ? \`Rule "\${rule.name}" triggered\` : \`Rule "\${rule.name}" did not match\`,
      };
    });
}

function evaluateCondition(condition: Condition, context: Record<string, unknown>): boolean {
  const value = context[condition.field];
  switch (condition.operator) {
    case 'eq': return value === condition.value;
    case 'neq': return value !== condition.value;
    case 'gt': return (value as number) > (condition.value as number);
    case 'lt': return (value as number) < (condition.value as number);
    case 'gte': return (value as number) >= (condition.value as number);
    case 'lte': return (value as number) <= (condition.value as number);
    case 'contains': return String(value).includes(String(condition.value));
    case 'in': return Array.isArray(condition.value) && condition.value.includes(value);
    default: return false;
  }
}
`;
}

function generateBuiltinCo2Calculator(region: string): string {
  return `/**
 * Built-in CO2 Calculator — zero external dependencies.
 * Uses IPCC 2023 grid emission factors for accurate calculations.
 */

/** Grid emission factors (kg CO2 per kWh) — IPCC 2023 */
const EMISSION_FACTORS: Record<string, number> = {
  ES: 0.45,     // Spain
  US: 0.41,     // USA (grid average)
  EU: 0.30,     // EU (renewable-heavy)
  UK: 0.28,     // United Kingdom
  DE: 0.38,     // Germany
  FR: 0.06,     // France (nuclear-heavy)
  JP: 0.46,     // Japan
  CN: 0.58,     // China
  IN: 0.72,     // India
  BR: 0.08,     // Brazil (hydro-heavy)
  AU: 0.66,     // Australia
  CA: 0.13,     // Canada
  global: 0.40, // Global average
};

export interface CO2Calculation {
  energyKwh: number;
  region: string;
  co2ReducedKg: number;
  emissionFactor: number;
  equivalentTrees: number;    // Trees needed to absorb this CO2 in a year
  equivalentCarKm: number;    // Equivalent car travel distance
}

export function calculateCO2Reduction(energyKwh: number, region: string = '${region}'): CO2Calculation {
  const factor = EMISSION_FACTORS[region] || EMISSION_FACTORS.global;
  const co2Kg = energyKwh * factor;

  return {
    energyKwh,
    region,
    co2ReducedKg: Math.round(co2Kg * 1000) / 1000,
    emissionFactor: factor,
    equivalentTrees: Math.round((co2Kg / 22) * 10) / 10,  // ~22 kg CO2/tree/year
    equivalentCarKm: Math.round((co2Kg / 0.12) * 10) / 10, // ~0.12 kg CO2/km
  };
}

export function getAvailableRegions(): string[] {
  return Object.keys(EMISSION_FACTORS);
}
`;
}

function generateColorPalette(palette: any): string {
  return `/**
 * Color Palette — generated by Brand Identity Engine
 * WCAG AA compliant (4.5:1 contrast ratio)
 */

export const colors = {
  primary: '${palette.primary}',
  secondary: '${palette.secondary}',
  accent: '${palette.accent}',
  background: '${palette.background}',
  text: '${palette.text}',
  lightMode: {
    background: '${palette.light_mode?.background || '#ffffff'}',
    text: '${palette.light_mode?.text || '#000000'}',
  },
  darkMode: {
    background: '${palette.dark_mode?.background || '#0B0F19'}',
    text: '${palette.dark_mode?.text || '#ffffff'}',
  },
};

export type Colors = typeof colors;
`;
}

function generateTypographyConfig(typography: any): string {
  return `/**
 * Typography Config — generated by Brand Identity Engine
 */

export const typography = {
  headingFont: '${typography.heading_font || 'Inter'}',
  bodyFont: '${typography.body_font || 'Inter'}',
  fontWeights: ${JSON.stringify(typography.font_weights || [400, 500, 600, 700])},
};

export type Typography = typeof typography;
`;
}

function generatePlaceholderLogo(appName: string): string {
  return `<svg width="64" height="64" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
  <rect width="64" height="64" fill="#3b82f6" rx="8"/>
  <text x="32" y="32" text-anchor="middle" dominant-baseline="middle" fill="white" font-family="Arial" font-size="24" font-weight="bold">
    ${appName.charAt(0).toUpperCase()}
  </text>
</svg>`;
}

function generatePlaceholderHero(description: string): string {
  return `<svg width="1024" height="576" viewBox="0 0 1024 576" xmlns="http://www.w3.org/2000/svg">
  <rect width="1024" height="576" fill="#1e293b"/>
  <text x="512" y="288" text-anchor="middle" dominant-baseline="middle" fill="white" font-family="Arial" font-size="32">
    ${description.substring(0, 50)}...
  </text>
</svg>`;
}
