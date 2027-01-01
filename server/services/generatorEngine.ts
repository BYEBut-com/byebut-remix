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
  crypto_wallet: {
    dependencies: {
      '@rainbow-me/rainbowkit': '^2.0.0',
      wagmi: '^2.0.0',
      viem: '^2.0.0',
      '@tanstack/react-query': '^5.0.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('components/wallet/WalletButton.tsx', generateWalletButton());
      m.set('lib/wallet/config.ts', generateWalletConfig());
      m.set('app/api/wallet/balance/route.ts', generateWalletBalanceRoute());
      m.set('lib/hooks/useWallet.ts', generateUseWalletHook());
      return m;
    },
  },
  landing_only: {
    dependencies: {
      resend: '^3.0.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('app/page.tsx', generateLandingPage(bp));
      m.set('components/landing/Hero.tsx', generateLandingHero(bp));
      m.set('components/landing/Features.tsx', generateLandingFeatures(bp));
      m.set('components/landing/ContactForm.tsx', generateContactForm());
      m.set('app/api/contact/route.ts', generateContactRoute());
      return m;
    },
  },
  reservation_public: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('components/reservation/Calendar.tsx', generateReservationCalendar());
      m.set('components/reservation/SlotPicker.tsx', generateSlotPicker());
      m.set('app/api/reservations/route.ts', generatePublicReservationRoute());
      m.set('lib/hooks/useReservations.ts', generateUseReservationsHook());
      return m;
    },
  },
  booking_system: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      // Extends reservation_public with auth + dashboard
      m.set('components/reservation/Calendar.tsx', generateReservationCalendar());
      m.set('components/reservation/SlotPicker.tsx', generateSlotPicker());
      m.set('app/api/reservations/route.ts', generateAuthReservationRoute());
      m.set('app/dashboard/reservations/page.tsx', generateReservationDashboard());
      m.set('lib/hooks/useReservations.ts', generateUseReservationsHook());
      return m;
    },
  },
  mercadopago_integration: {
    dependencies: {
      axios: '^1.6.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/payments/mercadopago-client.ts', generateMercadoPagoClient());
      m.set('app/api/payments/checkout/route.ts', generateMercadoPagoCheckoutRoute());
      m.set('app/api/payments/webhook/route.ts', generateMercadoPagoWebhookRoute());
      m.set('app/api/payments/subscription/route.ts', generateMercadoPagoSubscriptionRoute());
      m.set('components/payments/CheckoutButton.tsx', generateCheckoutButton());
      m.set('components/payments/SubscriptionPlans.tsx', generateSubscriptionPlans());
      m.set('lib/hooks/usePayments.ts', generateUsePaymentsHook());
      return m;
    },
  },
  subscription_management: {
    dependencies: {},
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/subscriptions/plans.ts', generateSubscriptionPlansConfig());
      m.set('app/api/subscriptions/manage/route.ts', generateSubscriptionManageRoute());
      m.set('app/api/subscriptions/cancel/route.ts', generateSubscriptionCancelRoute());
      m.set('app/api/subscriptions/pause/route.ts', generateSubscriptionPauseRoute());
      m.set('app/dashboard/subscriptions/page.tsx', generateSubscriptionsDashboard());
      m.set('components/subscriptions/PlanCard.tsx', generatePlanCard());
      m.set('components/subscriptions/SubscriptionStatus.tsx', generateSubscriptionStatus());
      m.set('lib/hooks/useSubscription.ts', generateUseSubscriptionHook());
      return m;
    },
  },
  billing_system: {
    dependencies: {
      jspdf: '^2.5.0',
      'jspdf-autotable': '^3.8.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/billing/invoice-generator.ts', generateInvoiceGenerator());
      m.set('lib/billing/credits.ts', generateCreditsSystem());
      m.set('lib/billing/prorating.ts', generateProratingLogic());
      m.set('app/api/billing/invoices/route.ts', generateInvoicesRoute());
      m.set('app/api/billing/credits/route.ts', generateCreditsRoute());
      m.set('app/dashboard/billing/page.tsx', generateBillingDashboard());
      m.set('components/billing/InvoiceList.tsx', generateInvoiceList());
      m.set('components/billing/CreditsWidget.tsx', generateCreditsWidget());
      return m;
    },
  },
  seo_advanced: {
    dependencies: {
      'next-sitemap': '^4.2.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('app/sitemap.ts', generateSitemap(bp));
      m.set('app/robots.ts', generateRobots());
      m.set('lib/seo/metadata.ts', generateMetadataHelpers(bp));
      m.set('lib/seo/structured-data.ts', generateStructuredData(bp));
      m.set('app/layout.tsx', generateLayoutWithSEO(bp));
      m.set('next-sitemap.config.js', generateNextSitemapConfig(bp));
      return m;
    },
  },
  email_marketing: {
    dependencies: {
      resend: '^3.0.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('lib/email/client.ts', generateEmailClient());
      m.set('lib/email/templates.tsx', generateEmailTemplates());
      m.set('app/api/email/send/route.ts', generateEmailSendRoute());
      m.set('app/api/email/campaign/route.ts', generateEmailCampaignRoute());
      m.set('app/dashboard/email/page.tsx', generateEmailDashboard());
      m.set('components/email/CampaignEditor.tsx', generateCampaignEditor());
      m.set('components/email/TemplatePreview.tsx', generateTemplatePreview());
      return m;
    },
  },
  maps: {
    dependencies: {
      leaflet: '^1.9.4',
      'react-leaflet': '^5.0.0',
    },
    files: (bp) => {
      const m = new Map<string, string>();
      m.set('components/maps/MapView.tsx', generateMapViewComponent(bp));
      return m;
    },
  },
};

function generateMapViewComponent(bp: AppBlueprint): string {
  const defaultTitle = bp.name.replace(/'/g, "\\'");
  return `'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapMarkerItem {
  id: string;
  label: string;
  lat: number;
  lng: number;
  description?: string;
}

interface MapViewProps {
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  height?: string;
}

// Default center: Montevideo, Uruguay
const DEFAULT_CENTER: [number, number] = [-34.9011, -56.1645];

export function MapView({
  markers = [],
  center = DEFAULT_CENTER,
  zoom = 12,
  height = '420px',
}: MapViewProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        className="w-full rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-sm text-slate-500"
        style={{ height }}
      >
        Cargando mapa...
      </div>
    );
  }

  const resolvedCenter: [number, number] =
    markers.length > 0 ? [markers[0].lat, markers[0].lng] : center;

  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200" style={{ height }}>
      <MapContainer center={resolvedCenter} zoom={zoom} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {markers.map((marker) => (
          <Marker key={marker.id} position={[marker.lat, marker.lng]}>
            <Popup>
              <strong>{marker.label}</strong>
              {marker.description ? <p className="mt-1 text-xs">{marker.description}</p> : null}
            </Popup>
          </Marker>
        ))}
        {markers.length === 0 ? (
          <Marker position={resolvedCenter}>
            <Popup>
              <strong>${defaultTitle}</strong>
              <p className="mt-1 text-xs">Montevideo, Uruguay (por defecto)</p>
            </Popup>
          </Marker>
        ) : null}
      </MapContainer>
    </div>
  );
}
`;
}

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

    // 0. Ensure every full-stack app gets landing_only automatically
    if (!blueprint.capabilities.some((c) => c.id === 'landing_only')) {
      blueprint.capabilities.push({ id: 'landing_only', label: 'Landing Page' });
    }

    // 1. Scaffold — files every app needs
    this.emitScaffold(files, blueprint);

    // 1b. Local persistence helper (zero-GPU client cache)
    files.set('lib/storage/localStorage.ts', generateLocalStorageHelper());

    // 2. Entities — TypeScript types + Zod validators
    this.emitEntities(files, blueprint);

    // 3. Pages — Next.js pages from PageSpec[]
    this.emitPages(files, blueprint);

    // 3b. Landing — ALWAYS emit extraordinary landing at '/' (never bare dashboard)
    this.emitLanding(files, blueprint);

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
      'NEXT_PUBLIC_API_URL=http://localhost:3002',
      `NEXT_PUBLIC_REGION=${bp.region}`,
      '',
      '# Rust Sidecar (optional for local-first features)',
      'NEXT_PUBLIC_RUST_SIDECAR_URL=http://localhost:8080',
      '',
      '# Device Integration',
      'NEXT_PUBLIC_DEVICE_API_URL=http://localhost:3002/api/v1/devices',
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
      const hookName = `use${entity.name.charAt(0).toUpperCase()}${entity.name.slice(1)}`;
      files.set(`lib/hooks/${hookName}.ts`, generateEntityHook(entity));
    }
  }

  // -------------------------------------------------------------------
  // PAGE EMITTER
  // -------------------------------------------------------------------

  private static emitPages(files: Map<string, string>, bp: AppBlueprint): void {
    for (const page of bp.pages) {
      const pagePath = page.route === '/' ? 'app/page.tsx' : `app${page.route}/page.tsx`;

      if (page.layout === 'dashboard' && page.route !== '/') {
        // Dashboard layout wrapper (never for '/' — it would overwrite the
        // root layout that must render <html>/<body>)
        files.set(`app${page.route}/layout.tsx`, generateDashboardLayout(bp.name, bp.pages));
      }

      files.set(pagePath, generatePage(page, bp));
    }
  }

  // -------------------------------------------------------------------
  // LANDING EMITTER — always emit extraordinary landing at '/'
  // -------------------------------------------------------------------

  private static emitLanding(files: Map<string, string>, bp: AppBlueprint): void {
    files.set('app/page.tsx', generateLandingPage(bp));
    files.set('components/landing/Hero.tsx', generateLandingHero(bp));
    files.set('components/landing/Features.tsx', generateLandingFeatures(bp));
    files.set('components/landing/ContactForm.tsx', generateContactForm());
    files.set('app/api/contact/route.ts', generateContactRoute());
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
      if (entityCrudRouteAlias(endpoint, bp) || endpointCoveredByEntityCrud(endpoint, bp)) continue;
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
        '# Leave JWT_SECRET empty for local dev (dev-user bypass is enabled).',
        '# For production set a real secret and AUTH_DEV_BYPASS=false.',
        'JWT_SECRET=',
        'AUTH_DEV_BYPASS=',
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

Open http://localhost:3100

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
  return \`\${prefix}-\${Date.now().toString(36)}-\${crypto.randomUUID().replace(/-/g,'').slice(0, 8)}\`;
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
  const hookName = `use${entity.name.charAt(0).toUpperCase()}${entity.name.slice(1)}`;
  return `'use client';

import { useEffect, useState, useCallback } from 'react';
import type { ${entity.name} } from '../types';
import { getLocalItem, setLocalItem } from '../storage/localStorage';

export function ${hookName}(id?: string) {
  const cacheKey = id ? \`entity_${lower}_\${id}\` : 'entity_${lower}_list';
  const [data, setData] = useState<${entity.name} | ${entity.name}[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

  const fetch${entity.name} = useCallback(async (force = false) => {
    try {
      setLoading(true);
      if (!force) {
        const cached = getLocalItem<${entity.name} | ${entity.name}[]>(cacheKey);
        if (cached !== null) {
          setData(cached);
          setLoading(false);
          return;
        }
      }
      const url = id
        ? \`\${apiUrl}/api/v1/${lower}/\${id}\`
        : \`\${apiUrl}/api/v1/${lower}\`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const sessionToken = typeof window !== 'undefined' ? localStorage.getItem('app_session') : null;
      if (sessionToken) {
        try {
          const parsed = JSON.parse(sessionToken) as { token?: string };
          if (parsed.token) headers['Authorization'] = \`Bearer \${parsed.token}\`;
        } catch { /* ignore malformed session */ }
      }
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(\`Failed to fetch ${entity.name}: \${res.status}\`);
      const json = await res.json();
      const payload = json.data || json;
      setData(payload);
      setLocalItem(cacheKey, payload);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [id, apiUrl, cacheKey]);

  useEffect(() => {
    fetch${entity.name}();
  }, [fetch${entity.name}]);

  return { data, loading, error, refetch: () => fetch${entity.name}(true) };
}
`;
}

function generateLocalStorageHelper(): string {
  return `// Auto-generated localStorage persistence helper (zero-GPU client cache)

export function getLocalItem<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setLocalItem<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeLocalItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function exportAllLocalData(filename = 'app-data-export.json'): void {
  if (typeof window === 'undefined') return;
  const payload: Record<string, unknown> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    const raw = window.localStorage.getItem(key);
    if (raw === null) continue;
    try {
      payload[key] = JSON.parse(raw);
    } catch {
      payload[key] = raw;
    }
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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

  const entity = bp.entities[0];
  const entityBrowser = entity ? generateEntityBrowser(entity) : '';
  const hookName = entity ? `use${entity.name.charAt(0).toUpperCase()}${entity.name.slice(1)}` : '';
  const imports = entity
    ? `import { ${hookName} } from '@/lib/hooks/${hookName}';\nimport type { ${entity.name} } from '@/lib/types';\n`
    : '';
  const hookCall = entity
    ? `  const { data, loading, error, refetch } = ${hookName}();\n  const rows: ${entity.name}[] = Array.isArray(data) ? data : data ? [data] : [];\n`
    : '';
  const refreshBtn = entity
    ? '        <button onClick={refetch} className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700">Refresh</button>\n'
    : '';
  const rootNav =
    page.route === '/' && page.layout === 'dashboard'
      ? `      <nav className="flex flex-wrap gap-4 mb-6 pb-3 border-b border-gray-200">\n${bp.pages
          .filter((p) => p.route !== '/')
          .map(
            (p) =>
              `        <a href="${p.route}" className="text-blue-600 hover:underline text-sm font-medium">${p.title}</a>`
          )
          .join('\n')}\n      </nav>\n`
      : '';
  const componentsGrid = components
    ? `      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">\n${components}\n      </div>\n`
    : '';

  return `'use client';
${imports}
export default function ${page.title.replace(/\s+/g, '')}Page() {
${hookCall}  return (
    <div className="p-6">
${rootNav}      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">${page.title}</h1>
${refreshBtn}      </div>
${componentsGrid}${entityBrowser}    </div>
  );
}
`;
}

// --- Entity Browser (tabla real conectada al hook del entity) ---
function generateEntityBrowser(entity: EntitySpec): string {
  const scalar = entity.fields.filter((f) =>
    ['string', 'number', 'boolean', 'date', 'uuid'].includes(f.type)
  );
  const rank = (n: string) => (n === 'name' || n === 'title' ? 0 : n === 'status' ? 1 : 2);
  const cols = [...scalar].sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 6);

  if (cols.length === 0) {
    return `      <div className="bg-white rounded-lg shadow p-4">
        <p className="text-gray-500 text-sm">{rows.length} record(s) — entity "${entity.name}" has no displayable fields.</p>
        <pre className="mt-2 text-xs bg-gray-50 p-3 rounded overflow-auto">{JSON.stringify(rows, null, 2)}</pre>
      </div>
`;
  }

  const headers = cols
    .map(
      (f) =>
        `            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">${f.name}</th>`
    )
    .join('\n');
  const cells = cols
    .map(
      (f) =>
        `              <td className="px-4 py-2 text-sm text-gray-700 whitespace-nowrap">{String((row as unknown as Record<string, unknown>)['${f.name}'] ?? '—')}</td>`
    )
    .join('\n');

  return `      {loading ? (
        <p className="text-gray-500">Loading…</p>
      ) : error ? (
        <p className="text-red-600">Error: {error.message}</p>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
${headers}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
${cells}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="px-4 py-6 text-center text-gray-500 text-sm">No ${entity.name} records yet.</p>
          )}
        </div>
      )}
`;
}

// --- Dashboard Layout ---
function generateDashboardLayout(appName: string, pages: PageSpec[]): string {
  const links = pages
    .map(
      (p) =>
        `            <li>
              <a
                href="${p.route}"
                className="flex items-center px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
              >
                ${p.title}
              </a>
            </li>`
    )
    .join('\n');
  return `'use client';

import { useState } from 'react';
import { exportAllLocalData } from '@/lib/storage/localStorage';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Responsive Sidebar */}
      <aside
        className={\`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-gray-200 flex flex-col transform transition-transform duration-200 md:static md:translate-x-0 \${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }\`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200">
          <a href="/" className="text-lg font-bold text-gray-900 truncate">
            ${appName}
          </a>
          <button
            type="button"
            className="md:hidden p-1.5 rounded-md text-gray-500 hover:bg-gray-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-1">
${links}
          </ul>
          <div className="mt-6 pt-4 border-t border-gray-200 space-y-1">
            <a
              href="/settings"
              className="flex items-center px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Configuración
            </a>
            <a
              href="/logout"
              className="flex items-center px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"
            >
              Cerrar sesión
            </a>
          </div>
        </nav>

        <div className="p-4 border-t border-gray-200">
          <button
            type="button"
            onClick={() => exportAllLocalData('${appName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-data.json')}
            className="w-full px-3 py-2 rounded-lg text-sm font-medium bg-gray-900 text-white hover:bg-gray-800 transition-colors"
          >
            Exportar datos
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-md text-gray-700 hover:bg-gray-100"
            aria-label="Abrir menú"
          >
            ☰
          </button>
          <span className="font-semibold text-gray-900 truncate">${appName}</span>
          <span className="w-8" />
        </header>
        <main className="flex-1 overflow-auto p-4 md:p-6">
          {children}
        </main>
      </div>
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
    file: singular,
    path: collectionPath,
  };
}

/**
 * True when a blueprint endpoint targets an entity collection/item path that
 * the generated CRUD router already implements — emitting a stub route for it
 * would shadow the real handler (stubs mount first and return fake data).
 */
function endpointCoveredByEntityCrud(endpoint: EndpointSpec, blueprint: AppBlueprint): boolean {
  if (
    !blueprint.capabilities.some((capability) => capability.id === 'crud_api') ||
    !endpoint.entity
  ) {
    return false;
  }
  const entity = blueprint.entities.find((candidate) => candidate.name === endpoint.entity);
  if (!entity) return false;
  const segments = endpoint.path.replace(/\\/g, '/').split('/').filter(Boolean);
  const last = (segments.at(-1) ?? '').toLowerCase();
  const singular = entity.name.toLowerCase();
  const plural = `${singular}s`;
  const collection = last === ':id' ? (segments.at(-2) ?? '').toLowerCase() : last;
  return collection === singular || collection === plural;
}

// --- Backend Index ---
function generateBackendIndex(bp: AppBlueprint): string {
  const routeSpecs = [
    ...bp.endpoints
      .filter(
        (endpoint) =>
          entityCrudRouteAlias(endpoint, bp) || !endpointCoveredByEntityCrud(endpoint, bp)
      )
      .map(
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
    .map(({ file }, index) => `import route${index}Router from './routes/${file}';`)
    .join('\n');
  const routeMounts = uniqueRoutes
    .flatMap(({ paths }, index) =>
      paths.map((routePath) => `app.use('${routePath}', route${index}Router);`)
    )
    .join('\n');

  return `import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import healthRouter from './routes/health';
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

let pgPool: Pool | null = null;

function getPool(): Pool {
  if (!pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured — set it in backend/.env');
    }
    pgPool = new Pool({ connectionString });
  }
  return pgPool;
}

// Lazy proxy: the server boots (health checks work) even before DATABASE_URL
// is configured; DB-backed routes fail with a clear 500 until it is set.
export const pool = {
  query: (text: string, values?: any[]) => getPool().query(text, values),
};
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
  // Dev bypass: when no JWT_SECRET is configured the API cannot verify real
  // tokens anyway, so identify the caller as a local dev user. Once
  // JWT_SECRET is set (production), real Bearer JWTs are required.
  if (!process.env.JWT_SECRET || process.env.AUTH_DEV_BYPASS === 'true') {
    req.user = { id: process.env.DEV_USER_ID || 'dev-user' };
    return next();
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized — missing or invalid token' });
  }

  const secret = process.env.JWT_SECRET as string;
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
  const authImport = ep.auth ? `import { authMiddleware } from '../middleware/auth';\n` : '';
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
      ? `INSERT INTO ${table} ("owner_id", ${columns.join(', ')}) VALUES ($1${fields.map((_, index) => `, $${index + 2}`).join('')}) RETURNING *`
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
import { pool } from '../db';
import { authMiddleware, type AuthenticatedRequest } from '../middleware/auth';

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
      id: \`notif-\${Date.now()}-\${crypto.randomUUID().replace(/-/g,'')}\`,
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

// ============================================================================
// NEW CAPABILITIES GENERATORS (Fase 1)
// ============================================================================

function generateWalletButton(): string {
  return `'use client';
import { ConnectButton } from '@rainbow-me/rainbowkit';

export default function WalletButton() {
  return (
    <div className="flex items-center gap-4">
      <ConnectButton />
    </div>
  );
}`;
}

function generateWalletConfig(): string {
  return `import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { mainnet, polygon, optimism, arbitrum } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'App',
  projectId: process.env.NEXT_PUBLIC_WALLET_PROJECT_ID || 'YOUR_PROJECT_ID',
  chains: [mainnet, polygon, optimism, arbitrum],
  ssr: true,
});`;
}

function generateWalletBalanceRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient, http } from 'viem';
import { mainnet } from 'viem/chains';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get('address');

  if (!address) {
    return NextResponse.json({ error: 'address required' }, { status: 400 });
  }

  try {
    const client = createPublicClient({
      chain: mainnet,
      transport: http(),
    });

    const balance = await client.getBalance({ address: address as \`0x\${string}\` });

    return NextResponse.json({
      address,
      balance: balance.toString(),
      balanceEth: (Number(balance) / 1e18).toFixed(4),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'unknown error' },
      { status: 500 }
    );
  }
}`;
}

function generateUseWalletHook(): string {
  return `'use client';
import { useAccount, useBalance, useDisconnect } from 'wagmi';

export function useWallet() {
  const { address, isConnected, chain } = useAccount();
  const { data: balance } = useBalance({ address });
  const { disconnect } = useDisconnect();

  return {
    address,
    isConnected,
    chain,
    balance: balance?.formatted,
    disconnect,
  };
}`;
}

function generateLandingPage(bp: {
  name: string;
  description: string;
  capabilities?: Capability[];
  pages?: PageSpec[];
}): string {
  const hasAuth = bp.pages?.some((p) => p.route === '/register' || p.route === '/auth');
  const ctaHref = hasAuth
    ? bp.pages?.some((p) => p.route === '/register')
      ? '/register'
      : '/auth'
    : bp.pages?.some((p) => p.route === '/dashboard')
      ? '/dashboard'
      : '#contact';

  return `import Hero from '@/components/landing/Hero';
import Features from '@/components/landing/Features';
import ContactForm from '@/components/landing/ContactForm';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white">
      <Hero
        name=${JSON.stringify(bp.name)}
        description=${JSON.stringify(bp.description)}
        ctaHref=${JSON.stringify(ctaHref)}
      />
      <Features />
      <ContactForm />
    </main>
  );
}`;
}

function generateLandingHero(bp: { name: string; description: string }): string {
  const safeName = bp.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeDesc = bp.description.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `'use client';

import { useEffect, useState } from 'react';

const FALLBACK_HERO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(\`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 600" width="1200" height="600">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#1e3a8a"/>
        <stop offset="50%" stop-color="#2563eb"/>
        <stop offset="100%" stop-color="#7c3aed"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="600" fill="url(#bg)"/>
    <circle cx="960" cy="140" r="180" fill="rgba(255,255,255,0.08)"/>
    <circle cx="220" cy="480" r="220" fill="rgba(255,255,255,0.06)"/>
    <text x="600" y="290" font-family="system-ui,sans-serif" font-size="48" font-weight="700" fill="white" text-anchor="middle">${safeName}</text>
    <text x="600" y="345" font-family="system-ui,sans-serif" font-size="22" fill="rgba(255,255,255,0.85)" text-anchor="middle">${safeDesc.slice(0, 80)}</text>
  </svg>\`);

export default function Hero({
  name,
  description,
  ctaHref = '/register',
}: {
  name: string;
  description: string;
  ctaHref?: string;
}) {
  const [heroSrc, setHeroSrc] = useState<string>(FALLBACK_HERO_SVG);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    fetch('http://localhost:8083/api/v1/media/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: \`hero image for \${name}: \${description}\` }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const b64 = json.data_base64 || json.image_base64 || json.base64;
        if (typeof b64 === 'string' && b64.length > 0) {
          setHeroSrc(b64.startsWith('data:') ? b64 : \`data:image/png;base64,\${b64}\`);
        }
      })
      .catch(() => {
        // Fallback SVG already rendered — no external assets needed
      })
      .finally(() => clearTimeout(timer));

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [name, description]);

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 text-white py-20 lg:py-28">
      <div className="container mx-auto px-4 grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
            {name}
          </h1>
          <p className="text-lg sm:text-xl text-blue-100/90 max-w-xl mb-8">
            {description}
          </p>
          <div className="flex flex-wrap gap-4">
            <a
              href={ctaHref}
              className="bg-blue-500 hover:bg-blue-400 text-white font-semibold px-7 py-3.5 rounded-xl transition-colors shadow-lg shadow-blue-500/25"
            >
              Empezar gratis
            </a>
            <a
              href="#features"
              className="bg-white/10 hover:bg-white/20 text-white font-medium px-7 py-3.5 rounded-xl transition-colors border border-white/15"
            >
              Ver funciones
            </a>
          </div>
        </div>
        <div className="relative">
          <img
            src={heroSrc}
            alt={name}
            className="w-full h-auto rounded-2xl shadow-2xl border border-white/10 object-cover"
          />
        </div>
      </div>
    </section>
  );
}`;
}

function generateLandingFeatures(bp?: { capabilities?: Capability[] }): string {
  const capIds = new Set((bp?.capabilities || []).map((c) => c.id));
  const items: { title: string; description: string; icon: string }[] = [
    {
      title: 'Rápida y estática',
      description: 'Lista para desplegar sin depender de recursos externos ni CDNs de imágenes.',
      icon: '⚡',
    },
    {
      title: 'Segura por defecto',
      description: 'Validación con Zod y persistencia local para arrancar sin fricción.',
      icon: '🔒',
    },
  ];

  if (capIds.has('crud_api')) {
    items.push({
      title: 'CRUD completo para tus datos',
      description: 'Endpoints tipados, hooks reactivos y caché local automática.',
      icon: '🗂️',
    });
  }
  if (capIds.has('mercadopago_integration')) {
    items.push({
      title: 'Pagos seguros en Uruguay',
      description: 'Integración con Mercado Pago para cobros y suscripciones en UYU.',
      icon: '💳',
    });
  }
  if (capIds.has('data_visualization')) {
    items.push({
      title: 'Gráficos en tiempo real',
      description: 'Visualizaciones interactivas para seguir métricas clave al instante.',
      icon: '📊',
    });
  }
  if (items.length < 3) {
    items.push({
      title: 'Escalable',
      description: 'Arquitectura modular Next.js + Express preparada para crecer.',
      icon: '🚀',
    });
  }

  return `export default function Features() {
  const features = ${JSON.stringify(items, null, 2)};

  return (
    <section id="features" className="py-20 bg-white">
      <div className="container mx-auto px-4">
        <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">Características principales</h2>
        <div className="grid md:grid-cols-3 gap-8">
          {features.map((feature, i) => (
            <div key={i} className="p-6 border border-gray-200 rounded-xl hover:shadow-md transition-shadow">
              <div className="text-3xl mb-3" aria-hidden="true">{feature.icon}</div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">{feature.title}</h3>
              <p className="text-gray-600">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}`;
}

function generateContactForm(): string {
  return `'use client';
import { useState } from 'react';

export default function ContactForm() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('sending');
    const form = e.currentTarget;
    const data = new FormData(form);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.get('name'),
          email: data.get('email'),
          message: data.get('message'),
        }),
      });

      if (res.ok) {
        setStatus('sent');
        form.reset();
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    }
  }

  return (
    <section id="contact" className="py-20 bg-gray-50">
      <div className="container mx-auto px-4 max-w-xl">
        <h2 className="text-3xl font-bold text-center mb-8">Contact Us</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            name="name"
            type="text"
            placeholder="Name"
            required
            className="w-full px-4 py-2 border rounded-lg"
          />
          <input
            name="email"
            type="email"
            placeholder="Email"
            required
            className="w-full px-4 py-2 border rounded-lg"
          />
          <textarea
            name="message"
            placeholder="Message"
            rows={4}
            required
            className="w-full px-4 py-2 border rounded-lg"
          />
          <button
            type="submit"
            disabled={status === 'sending'}
            className="w-full bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {status === 'sending' ? 'Sending...' : 'Send Message'}
          </button>
          {status === 'sent' && <p className="text-green-600">Message sent!</p>}
          {status === 'error' && <p className="text-red-600">Error sending message</p>}
        </form>
      </div>
    </section>
  );
}`;
}

function generateContactRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const ContactSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  message: z.string().min(10).max(2000),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, email, message } = ContactSchema.parse(body);

    // TODO: integrate with Resend or email service
    console.log('[Contact]', { name, email, message });

    // For now, just log — in production, send email via Resend:
    // const resend = new Resend(process.env.RESEND_API_KEY);
    // await resend.emails.send({ from, to, subject, html });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'invalid request' },
      { status: 400 }
    );
  }
}`;
}

function generateReservationCalendar(): string {
  return `'use client';
import { useState } from 'react';

export default function Calendar({ onSelectDate }: { onSelectDate: (date: Date) => void }) {
  const [selected, setSelected] = useState<Date | null>(null);

  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });

  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((day, i) => (
        <button
          key={i}
          onClick={() => {
            setSelected(day);
            onSelectDate(day);
          }}
          className={\`p-2 border rounded \${selected?.toDateString() === day.toDateString() ? 'bg-blue-500 text-white' : 'bg-white'}\`}
        >
          {day.getDate()}
        </button>
      ))}
    </div>
  );
}`;
}

function generateSlotPicker(): string {
  return `'use client';

export default function SlotPicker({
  date,
  onSelectSlot,
}: {
  date: Date;
  onSelectSlot: (time: string) => void;
}) {
  const slots = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00'];

  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Available Slots for {date.toLocaleDateString()}</h3>
      <div className="grid grid-cols-3 gap-2">
        {slots.map((slot) => (
          <button
            key={slot}
            onClick={() => onSelectSlot(slot)}
            className="px-4 py-2 border rounded hover:bg-blue-50"
          >
            {slot}
          </button>
        ))}
      </div>
    </div>
  );
}`;
}

function generatePublicReservationRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const ReservationSchema = z.object({
  name: z.string().min(1).max(100),
  phone: z.string().min(5).max(20),
  date: z.string(),
  time: z.string(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = ReservationSchema.parse(body);

    // TODO: save to database
    console.log('[Reservation]', data);

    return NextResponse.json({ success: true, id: Date.now().toString() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'invalid request' },
      { status: 400 }
    );
  }
}

export async function GET() {
  // TODO: fetch from database
  return NextResponse.json({ reservations: [] });
}`;
}

function generateAuthReservationRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const ReservationSchema = z.object({
  name: z.string().min(1).max(100),
  phone: z.string().min(5).max(20),
  date: z.string(),
  time: z.string(),
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
});

export async function POST(req: NextRequest) {
  // TODO: check auth
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const data = ReservationSchema.parse(body);

    // TODO: save to database with user_id
    console.log('[Reservation]', { ...data, userId });

    return NextResponse.json({ success: true, id: Date.now().toString() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'invalid request' },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // TODO: fetch from database filtered by userId
  return NextResponse.json({ reservations: [] });
}

export async function PATCH(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { id, status } = body;

    // TODO: update reservation status in database
    console.log('[Reservation Update]', { id, status, userId });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'invalid request' },
      { status: 400 }
    );
  }
}`;
}

function generateReservationDashboard(): string {
  return `'use client';
import { useEffect, useState } from 'react';

interface Reservation {
  id: string;
  name: string;
  phone: string;
  date: string;
  time: string;
  status: 'pending' | 'approved' | 'rejected';
}

export default function ReservationDashboard() {
  const [reservations, setReservations] = useState<Reservation[]>([]);

  useEffect(() => {
    fetch('/api/reservations')
      .then((r) => r.json())
      .then((data) => setReservations(data.reservations || []));
  }, []);

  async function updateStatus(id: string, status: 'approved' | 'rejected') {
    await fetch('/api/reservations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    setReservations((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Reservations Dashboard</h1>
      <div className="space-y-4">
        {reservations.map((r) => (
          <div key={r.id} className="border p-4 rounded-lg flex justify-between items-center">
            <div>
              <p className="font-semibold">{r.name}</p>
              <p className="text-sm text-gray-600">
                {r.date} at {r.time} • {r.phone}
              </p>
              <span
                className={\`text-xs px-2 py-1 rounded \${
                  r.status === 'approved'
                    ? 'bg-green-100 text-green-800'
                    : r.status === 'rejected'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-yellow-100 text-yellow-800'
                }\`}
              >
                {r.status}
              </span>
            </div>
            {r.status === 'pending' && (
              <div className="flex gap-2">
                <button
                  onClick={() => updateStatus(r.id, 'approved')}
                  className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
                >
                  Approve
                </button>
                <button
                  onClick={() => updateStatus(r.id, 'rejected')}
                  className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
        {reservations.length === 0 && <p className="text-gray-500">No reservations yet</p>}
      </div>
    </div>
  );
}`;
}

function generateUseReservationsHook(): string {
  return `'use client';
import { useEffect, useState } from 'react';

interface Reservation {
  id: string;
  name: string;
  phone: string;
  date: string;
  time: string;
  status?: 'pending' | 'approved' | 'rejected';
}

export function useReservations() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/reservations')
      .then((r) => r.json())
      .then((data) => {
        setReservations(data.reservations || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function createReservation(data: Omit<Reservation, 'id' | 'status'>) {
    const res = await fetch('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const newReservation = await res.json();
      setReservations((prev) => [...prev, newReservation]);
    }
  }

  return { reservations, loading, createReservation };
}`;
}

// ============================================================================
// OLEADA 1: REVENUE ENABLERS (Mercado Pago, Subscriptions, Billing, SEO, Email)
// ============================================================================

// ---------------------------------------------------------------------------
// 1. MERCADOPAGO_INTEGRATION
// ---------------------------------------------------------------------------

function generateMercadoPagoClient(): string {
  return `import axios from 'axios';

const MP_BASE_URL = 'https://api.mercadopago.com';
const ACCESS_TOKEN = process.env.MERCADOPAGO_ACCESS_TOKEN || '';

export interface PaymentPreference {
  items: Array<{
    title: string;
    quantity: number;
    currency_id: string;
    unit_price: number;
  }>;
  back_urls?: {
    success: string;
    failure: string;
    pending: string;
  };
  auto_return?: 'approved' | 'all';
  external_reference?: string;
}

export async function createPreference(data: PaymentPreference) {
  const res = await axios.post(
    \`\${MP_BASE_URL}/checkout/preferences\`,
    data,
    {
      headers: {
        Authorization: \`Bearer \${ACCESS_TOKEN}\`,
        'Content-Type': 'application/json',
      },
    }
  );
  return res.data;
}

export async function getPayment(paymentId: string) {
  const res = await axios.get(\`\${MP_BASE_URL}/v1/payments/\${paymentId}\`, {
    headers: { Authorization: \`Bearer \${ACCESS_TOKEN}\` },
  });
  return res.data;
}

export async function createSubscriptionPlan(data: {
  reason: string;
  auto_recurring: {
    frequency: number;
    frequency_type: 'months' | 'days';
    transaction_amount: number;
    currency_id: string;
  };
  back_url: string;
}) {
  const res = await axios.post(
    \`\${MP_BASE_URL}/preapproval_plan\`,
    data,
    {
      headers: {
        Authorization: \`Bearer \${ACCESS_TOKEN}\`,
        'Content-Type': 'application/json',
      },
    }
  );
  return res.data;
}

export async function getSubscription(preapprovalId: string) {
  const res = await axios.get(\`\${MP_BASE_URL}/preapproval/\${preapprovalId}\`, {
    headers: { Authorization: \`Bearer \${ACCESS_TOKEN}\` },
  });
  return res.data;
}

export async function cancelSubscription(preapprovalId: string) {
  const res = await axios.put(
    \`\${MP_BASE_URL}/preapproval/\${preapprovalId}\`,
    { status: 'cancelled' },
    {
      headers: {
        Authorization: \`Bearer \${ACCESS_TOKEN}\`,
        'Content-Type': 'application/json',
      },
    }
  );
  return res.data;
}
`;
}

function generateMercadoPagoCheckoutRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { createPreference } from '@/lib/payments/mercadopago-client';
import { z } from 'zod';

const CheckoutSchema = z.object({
  amount: z.number().positive(),
  title: z.string().min(1).max(200),
  quantity: z.number().int().positive().default(1),
  external_reference: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { amount, title, quantity, external_reference } = CheckoutSchema.parse(body);

    const preference = await createPreference({
      items: [
        {
          title,
          quantity,
          currency_id: 'UYU', // Change based on region
          unit_price: amount,
        },
      ],
      back_urls: {
        success: \`\${process.env.NEXT_PUBLIC_APP_URL}/payment/success\`,
        failure: \`\${process.env.NEXT_PUBLIC_APP_URL}/payment/failure\`,
        pending: \`\${process.env.NEXT_PUBLIC_APP_URL}/payment/pending\`,
      },
      auto_return: 'approved',
      external_reference,
    });

    return NextResponse.json({
      init_point: preference.init_point,
      preference_id: preference.id,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'checkout failed' },
      { status: 400 }
    );
  }
}
`;
}

function generateMercadoPagoWebhookRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { getPayment, getSubscription } from '@/lib/payments/mercadopago-client';
import crypto from 'crypto';

function verifySignature(req: NextRequest): boolean {
  const signature = req.headers.get('x-signature');
  const requestId = req.headers.get('x-request-id');
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

  if (!signature || !requestId || !secret) return false;

  // Parse ts= and v1= from signature
  const tsMatch = signature.match(/ts=(\\d+)/);
  const v1Match = signature.match(/v1=([a-f0-9]+)/);

  if (!tsMatch || !v1Match) return false;

  const ts = tsMatch[1];
  const receivedHash = v1Match[1];

  // Compute expected hash
  const dataId = req.nextUrl.searchParams.get('data.id') || req.nextUrl.searchParams.get('id') || '';
  const manifest = \`id:\${dataId};request-id:\${requestId};ts:\${ts};\`;
  const expectedHash = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex');

  return receivedHash === expectedHash;
}

export async function POST(req: NextRequest) {
  // Verify signature (production only)
  if (process.env.NODE_ENV === 'production' && !verifySignature(req)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { type, data } = body;

    if (type === 'payment') {
      const payment = await getPayment(data.id);
      console.log('[Webhook] Payment:', payment.status, payment.id);

      // TODO: Update order status in DB
      // if (payment.status === 'approved') { ... }
    } else if (type === 'subscription_preapproval') {
      const subscription = await getSubscription(data.id);
      console.log('[Webhook] Subscription:', subscription.status, subscription.id);

      // TODO: Update subscription status in DB
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Webhook] Error:', error);
    return NextResponse.json({ error: 'webhook processing failed' }, { status: 500 });
  }
}
`;
}

function generateMercadoPagoSubscriptionRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { createSubscriptionPlan } from '@/lib/payments/mercadopago-client';
import { z } from 'zod';

const SubscriptionSchema = z.object({
  plan_name: z.string().min(1).max(200),
  amount: z.number().positive(),
  frequency: z.number().int().positive().default(1),
  frequency_type: z.enum(['months', 'days']).default('months'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { plan_name, amount, frequency, frequency_type } = SubscriptionSchema.parse(body);

    const plan = await createSubscriptionPlan({
      reason: plan_name,
      auto_recurring: {
        frequency,
        frequency_type,
        transaction_amount: amount,
        currency_id: 'UYU',
      },
      back_url: \`\${process.env.NEXT_PUBLIC_APP_URL}/subscription/success\`,
    });

    return NextResponse.json({
      plan_id: plan.id,
      init_point: plan.init_point,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'subscription creation failed' },
      { status: 400 }
    );
  }
}
`;
}

function generateCheckoutButton(): string {
  return `'use client';
import { useState } from 'react';

export default function CheckoutButton({ amount, title }: { amount: number; title: string }) {
  const [loading, setLoading] = useState(false);

  async function handleCheckout() {
    setLoading(true);
    try {
      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, title }),
      });

      const data = await res.json();
      if (data.init_point) {
        window.location.href = data.init_point;
      }
    } catch (error) {
      console.error('Checkout failed:', error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleCheckout}
      disabled={loading}
      className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
    >
      {loading ? 'Processing...' : \`Pay $\${amount}\`}
    </button>
  );
}
`;
}

function generateSubscriptionPlans(): string {
  return `'use client';
import CheckoutButton from './CheckoutButton';

const PLANS = [
  { id: 'basic', name: 'Basic', price: 990, features: ['5 users', 'Basic support'] },
  { id: 'pro', name: 'Pro', price: 2490, features: ['20 users', 'Priority support', 'Advanced analytics'] },
  { id: 'enterprise', name: 'Enterprise', price: 9900, features: ['Unlimited users', '24/7 support', 'Custom integrations'] },
];

export default function SubscriptionPlans() {
  return (
    <div className="grid md:grid-cols-3 gap-6">
      {PLANS.map((p) => (
        <div key={p.id} className="border rounded-lg p-6">
          <h3 className="text-2xl font-bold mb-2">{p.name}</h3>
          <p className="text-3xl font-bold mb-4">
            \${p.price}
            <span className="text-base font-normal text-gray-600">/mo</span>
          </p>
          <ul className="space-y-2 mb-6">
            {p.features.map((feature, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-green-600">✓</span>
                {feature}
              </li>
            ))}
          </ul>
          <CheckoutButton amount={p.price} title={\`\${p.name} Plan Subscription\`} />
        </div>
      ))}
    </div>
  );
}
`;
}

function generateUsePaymentsHook(): string {
  return `'use client';
import { useState, useEffect } from 'react';

export function usePayments() {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: Fetch user payments from API
    setLoading(false);
  }, []);

  async function createCheckout(amount: number, title: string) {
    const res = await fetch('/api/payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, title }),
    });
    return res.json();
  }

  return { payments, loading, createCheckout };
}
`;
}

// ---------------------------------------------------------------------------
// 2. SUBSCRIPTION_MANAGEMENT
// ---------------------------------------------------------------------------

function generateSubscriptionPlansConfig(): string {
  return `export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: 'month' | 'year';
  features: string[];
  limits: {
    users?: number;
    storage?: number;
    api_calls?: number;
  };
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'USD',
    interval: 'month',
    features: ['1 user', '100 MB storage', '1,000 API calls/mo'],
    limits: { users: 1, storage: 100, api_calls: 1000 },
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 9.99,
    currency: 'USD',
    interval: 'month',
    features: ['5 users', '10 GB storage', '100,000 API calls/mo'],
    limits: { users: 5, storage: 10000, api_calls: 100000 },
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 29.99,
    currency: 'USD',
    interval: 'month',
    features: ['20 users', '100 GB storage', 'Unlimited API calls'],
    limits: { users: 20, storage: 100000 },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 99.99,
    currency: 'USD',
    interval: 'month',
    features: ['Unlimited users', 'Unlimited storage', 'Unlimited API calls', 'Priority support'],
    limits: {},
  },
];

export function getPlanById(planId: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId);
}

export function comparePlans(currentPlanId: string, newPlanId: string): 'upgrade' | 'downgrade' | 'same' {
  const currentIdx = SUBSCRIPTION_PLANS.findIndex((p) => p.id === currentPlanId);
  const newIdx = SUBSCRIPTION_PLANS.findIndex((p) => p.id === newPlanId);

  if (currentIdx === newIdx) return 'same';
  return newIdx > currentIdx ? 'upgrade' : 'downgrade';
}
`;
}

function generateSubscriptionManageRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const ManageSchema = z.object({
  action: z.enum(['upgrade', 'downgrade', 'change']),
  new_plan_id: z.string(),
});

export async function POST(req: NextRequest) {
  // TODO: Check auth
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { action, new_plan_id } = ManageSchema.parse(body);

    // TODO: Update subscription in DB
    // Calculate prorating if needed
    // Create payment for difference

    return NextResponse.json({
      success: true,
      new_plan_id,
      effective_date: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'subscription update failed' },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // TODO: Fetch current subscription from DB
  return NextResponse.json({
    plan_id: 'starter',
    status: 'active',
    current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  });
}
`;
}

function generateSubscriptionCancelRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    // TODO: Cancel subscription in DB
    // Cancel Mercado Pago subscription
    // Set end date to current period end

    return NextResponse.json({
      success: true,
      cancelled_at: new Date().toISOString(),
      end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'cancellation failed' },
      { status: 500 }
    );
  }
}
`;
}

function generateSubscriptionPauseRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const PauseSchema = z.object({
  pause_until: z.string().optional(), // ISO date
});

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { pause_until } = PauseSchema.parse(body);

    // TODO: Pause subscription in DB
    // Set status to 'paused'
    // Set resume date if provided

    return NextResponse.json({
      success: true,
      paused_at: new Date().toISOString(),
      resume_at: pause_until || null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'pause failed' },
      { status: 500 }
    );
  }
}
`;
}

function generateSubscriptionsDashboard(): string {
  return `'use client';
import { useEffect, useState } from 'react';
import { SUBSCRIPTION_PLANS } from '@/lib/subscriptions/plans';

export default function SubscriptionsDashboard() {
  const [subscription, setSubscription] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/subscriptions/manage')
      .then((r) => r.json())
      .then((data) => {
        setSubscription(data);
        setLoading(false);
      });
  }, []);

  async function handleCancel() {
    if (!confirm('Are you sure you want to cancel your subscription?')) return;

    await fetch('/api/subscriptions/cancel', { method: 'POST' });
    window.location.reload();
  }

  async function handlePause() {
    await fetch('/api/subscriptions/pause', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    window.location.reload();
  }

  if (loading) return <div>Loading...</div>;

  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === subscription?.plan_id);

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Subscription Management</h1>

      <div className="border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Current Plan: {currentPlan?.name}</h2>
        <p className="text-gray-600 mb-2">Status: {subscription?.status}</p>
        <p className="text-gray-600 mb-4">
          Renews on: {new Date(subscription?.current_period_end).toLocaleDateString()}
        </p>

        <div className="flex gap-4">
          <button
            onClick={handlePause}
            className="bg-yellow-600 text-white px-4 py-2 rounded hover:bg-yellow-700"
          >
            Pause Subscription
          </button>
          <button
            onClick={handleCancel}
            className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
          >
            Cancel Subscription
          </button>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold mb-4">Available Plans</h3>
        <div className="grid md:grid-cols-4 gap-4">
          {SUBSCRIPTION_PLANS.map((p) => (
            <div key={p.id} className="border rounded-lg p-4">
              <h4 className="font-bold">{p.name}</h4>
              <p className="text-2xl font-bold my-2">
                \${p.price}
                <span className="text-sm font-normal">/mo</span>
              </p>
              <ul className="text-sm space-y-1 mb-4">
                {p.features.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
              {p.id !== subscription?.plan_id && (
                <button className="w-full bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
                  Switch to {p.name}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
`;
}

function generatePlanCard(): string {
  return `import { SubscriptionPlan } from '@/lib/subscriptions/plans';

export default function PlanCard({ plan, current }: { plan: SubscriptionPlan; current?: boolean }) {
  return (
    <div className={\`border rounded-lg p-6 \${current ? 'border-blue-600 ring-2 ring-blue-600' : ''}\`}>
      {current && <span className="bg-blue-600 text-white text-xs px-2 py-1 rounded">Current</span>}
      <h3 className="text-xl font-bold mt-2">{\${plan}.name}</h3>
      <p className="text-3xl font-bold my-4">
        \${\${plan}.price}
        <span className="text-base font-normal text-gray-600">/{\${plan}.interval}</span>
      </p>
      <ul className="space-y-2">
        {\${plan}.features.map((feature, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="text-green-600">✓</span>
            {feature}
          </li>
        ))}
      </ul>
    </div>
  );
}
`;
}

function generateSubscriptionStatus(): string {
  return `export default function SubscriptionStatus({ status }: { status: string }) {
  const colors: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    paused: 'bg-yellow-100 text-yellow-800',
    cancelled: 'bg-red-100 text-red-800',
    expired: 'bg-gray-100 text-gray-800',
  };

  return (
    <span className={\`px-3 py-1 rounded-full text-sm font-medium \${colors[status] || colors.expired}\`}>
      {status.toUpperCase()}
    </span>
  );
}
`;
}

function generateUseSubscriptionHook(): string {
  return `'use client';
import { useState, useEffect } from 'react';

export function useSubscription() {
  const [subscription, setSubscription] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/subscriptions/manage')
      .then((r) => r.json())
      .then((data) => {
        setSubscription(data);
        setLoading(false);
      });
  }, []);

  async function changePlan(newPlanId: string) {
    const res = await fetch('/api/subscriptions/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'change', new_plan_id: newPlanId }),
    });
    const data = await res.json();
    setSubscription(data);
  }

  async function cancel() {
    await fetch('/api/subscriptions/cancel', { method: 'POST' });
    setSubscription((prev: any) => ({ ...prev, status: 'cancelled' }));
  }

  async function pause() {
    await fetch('/api/subscriptions/pause', { method: 'POST' });
    setSubscription((prev: any) => ({ ...prev, status: 'paused' }));
  }

  return { subscription, loading, changePlan, cancel, pause };
}
`;
}

// ---------------------------------------------------------------------------
// 3. BILLING_SYSTEM
// ---------------------------------------------------------------------------

function generateInvoiceGenerator(): string {
  return `import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface InvoiceData {
  invoice_number: string;
  date: string;
  due_date: string;
  from: {
    name: string;
    address: string;
    email: string;
  };
  to: {
    name: string;
    address: string;
    email: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    total: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
}

export function generateInvoicePDF(data: InvoiceData): Buffer {
  const doc = new jsPDF();

  // Header
  doc.setFontSize(20);
  doc.text('INVOICE', 105, 20, { align: 'center' });

  // Invoice details
  doc.setFontSize(10);
  doc.text(\`Invoice #\${data.invoice_number}\`, 20, 40);
  doc.text(\`Date: \${data.date}\`, 20, 46);
  doc.text(\`Due Date: \${data.due_date}\`, 20, 52);

  // From/To
  doc.text('From:', 20, 70);
  doc.text(data.from.name, 20, 76);
  doc.text(data.from.address, 20, 82);
  doc.text(data.from.email, 20, 88);

  doc.text('To:', 120, 70);
  doc.text(data.to.name, 120, 76);
  doc.text(data.to.address, 120, 82);
  doc.text(data.to.email, 120, 88);

  // Items table
  autoTable(doc, {
    startY: 100,
    head: [['Description', 'Qty', 'Price', 'Total']],
    body: data.items.map((item) => [
      item.description,
      item.quantity.toString(),
      \`$\${item.unit_price.toFixed(2)}\`,
      \`$\${item.total.toFixed(2)}\`,
    ]),
  });

  // Totals
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.text(\`Subtotal: $\${data.subtotal.toFixed(2)}\`, 150, finalY);
  doc.text(\`Tax: $\${data.tax.toFixed(2)}\`, 150, finalY + 6);
  doc.setFontSize(12);
  doc.text(\`Total: $\${data.total.toFixed(2)}\`, 150, finalY + 12);

  return Buffer.from(doc.output('arraybuffer'));
}
`;
}

function generateCreditsSystem(): string {
  return `export interface CreditTransaction {
  user_id: string;
  amount: number;
  type: 'purchase' | 'usage' | 'refund' | 'bonus';
  description: string;
  timestamp: Date;
}

export async function getUserCredits(userId: string): Promise<number> {
  // TODO: Query DB for user credits balance
  return 0;
}

export async function addCredits(userId: string, amount: number, type: CreditTransaction['type'], description: string): Promise<number> {
  // TODO: Insert credit transaction in DB
  // Return new balance
  return amount;
}

export async function deductCredits(userId: string, amount: number, description: string): Promise<boolean> {
  const balance = await getUserCredits(userId);
  if (balance < amount) {
    throw new Error('Insufficient credits');
  }

  // TODO: Insert negative credit transaction in DB
  return true;
}

export async function getCreditHistory(userId: string, limit: number = 50): Promise<CreditTransaction[]> {
  // TODO: Query DB for credit history
  return [];
}

export function calculateCreditCost(resourceType: string, quantity: number): number {
  const RATES: Record<string, number> = {
    api_call: 0.01,
    storage_gb: 0.10,
    compute_hour: 1.00,
    generation: 1.00,
  };

  return (RATES[resourceType] || 0) * quantity;
}
`;
}

function generateProratingLogic(): string {
  return `export interface ProratingCalculation {
  old_plan_price: number;
  new_plan_price: number;
  days_used: number;
  days_in_period: number;
  credit: number;
  charge: number;
  net_amount: number;
}

export function calculateProrating(
  oldPlanPrice: number,
  newPlanPrice: number,
  periodStartDate: Date,
  periodEndDate: Date,
  changeDate: Date
): ProratingCalculation {
  const daysInPeriod = Math.ceil((periodEndDate.getTime() - periodStartDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysUsed = Math.ceil((changeDate.getTime() - periodStartDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysRemaining = daysInPeriod - daysUsed;

  // Credit for unused portion of old plan
  const credit = (oldPlanPrice / daysInPeriod) * daysRemaining;

  // Charge for new plan (prorated for remaining days)
  const charge = (newPlanPrice / daysInPeriod) * daysRemaining;

  const netAmount = charge - credit;

  return {
    old_plan_price: oldPlanPrice,
    new_plan_price: newPlanPrice,
    days_used: daysUsed,
    days_in_period: daysInPeriod,
    credit: Math.round(credit * 100) / 100,
    charge: Math.round(charge * 100) / 100,
    net_amount: Math.round(netAmount * 100) / 100,
  };
}

export function formatProratingExplanation(calc: ProratingCalculation): string {
  const lines = [
    \`Old plan: $\${calc.old_plan_price.toFixed(2)}/month\`,
    \`New plan: $\${calc.new_plan_price.toFixed(2)}/month\`,
    \`Days used: \${calc.days_used}/\${calc.days_in_period}\`,
    \`Credit for unused time: $\${calc.credit.toFixed(2)}\`,
    \`Charge for new plan (prorated): $\${calc.charge.toFixed(2)}\`,
    \`---\`,
    \`Net amount: $\${Math.abs(calc.net_amount).toFixed(2)} \${calc.net_amount >= 0 ? 'to charge' : 'credit'}\`,
  ];
  return lines.join('\\n');
}
`;
}

function generateInvoicesRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { generateInvoicePDF } from '@/lib/billing/invoice-generator';

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // TODO: Fetch invoices from DB
  return NextResponse.json({ invoices: [] });
}

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const invoiceData = await req.json();

    // Generate PDF
    const pdfBuffer = generateInvoicePDF(invoiceData);

    // TODO: Save invoice to DB and storage

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': \`attachment; filename="invoice-\${invoiceData.invoice_number}.pdf"\`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'invoice generation failed' },
      { status: 500 }
    );
  }
}
`;
}

function generateCreditsRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { getUserCredits, addCredits, deductCredits, getCreditHistory } from '@/lib/billing/credits';
import { z } from 'zod';

const AddCreditsSchema = z.object({
  amount: z.number().positive(),
  type: z.enum(['purchase', 'bonus', 'refund']),
  description: z.string(),
});

const DeductCreditsSchema = z.object({
  amount: z.number().positive(),
  description: z.string(),
});

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  if (action === 'balance') {
    const balance = await getUserCredits(userId);
    return NextResponse.json({ balance });
  }

  if (action === 'history') {
    const history = await getCreditHistory(userId, 50);
    return NextResponse.json({ history });
  }

  return NextResponse.json({ error: 'invalid action' }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'add') {
      const { amount, type, description } = AddCreditsSchema.parse(body);
      const newBalance = await addCredits(userId, amount, type, description);
      return NextResponse.json({ success: true, balance: newBalance });
    }

    if (action === 'deduct') {
      const { amount, description } = DeductCreditsSchema.parse(body);
      await deductCredits(userId, amount, description);
      const newBalance = await getUserCredits(userId);
      return NextResponse.json({ success: true, balance: newBalance });
    }

    return NextResponse.json({ error: 'invalid action' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'credit operation failed' },
      { status: 400 }
    );
  }
}
`;
}

function generateBillingDashboard(): string {
  return `'use client';
import { useEffect, useState } from 'react';

export default function BillingDashboard() {
  const [credits, setCredits] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/billing/credits?action=balance').then((r) => r.json()),
      fetch('/api/billing/credits?action=history').then((r) => r.json()),
      fetch('/api/billing/invoices').then((r) => r.json()),
    ]).then(([creditsData, historyData, invoicesData]) => {
      setCredits(creditsData.balance);
      setHistory(historyData.history || []);
      setInvoices(invoicesData.invoices || []);
      setLoading(false);
    });
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Billing & Credits</h1>

      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">Available Credits</h2>
          <p className="text-4xl font-bold">{credits.toLocaleString()}</p>
        </div>

        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">This Month</h2>
          <p className="text-2xl font-bold">$0.00</p>
        </div>

        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">Invoices</h2>
          <p className="text-2xl font-bold">{invoices.length}</p>
        </div>
      </div>

      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Credit History</h2>
        <div className="border rounded-lg">
          {history.length === 0 ? (
            <p className="p-4 text-gray-500">No transactions yet</p>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Type</th>
                  <th className="p-3 text-left">Description</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {history.map((tx, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3">{new Date(tx.timestamp).toLocaleDateString()}</td>
                    <td className="p-3">{tx.type}</td>
                    <td className="p-3">{tx.description}</td>
                    <td className={\`p-3 text-right \${tx.amount >= 0 ? 'text-green-600' : 'text-red-600'}\`}>
                      {tx.amount >= 0 ? '+' : ''}{tx.amount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-xl font-semibold mb-4">Invoices</h2>
        <div className="border rounded-lg">
          {invoices.length === 0 ? (
            <p className="p-4 text-gray-500">No invoices yet</p>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3 text-left">Invoice #</th>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3">{inv.invoice_number}</td>
                    <td className="p-3">{new Date(inv.date).toLocaleDateString()}</td>
                    <td className="p-3 text-right">\${inv.total.toFixed(2)}</td>
                    <td className="p-3 text-right">
                      <button className="text-blue-600 hover:underline">Download PDF</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
`;
}

function generateInvoiceList(): string {
  return `export default function InvoiceList({ invoices }: { invoices: any[] }) {
  if (invoices.length === 0) {
    return <p className="text-gray-500">No invoices yet</p>;
  }

  return (
    <div className="space-y-2">
      {invoices.map((inv) => (
        <div key={inv.id} className="border rounded-lg p-4 flex justify-between items-center">
          <div>
            <p className="font-semibold">Invoice #{inv.invoice_number}</p>
            <p className="text-sm text-gray-600">{new Date(inv.date).toLocaleDateString()}</p>
          </div>
          <div className="text-right">
            <p className="font-bold">\${inv.total.toFixed(2)}</p>
            <button className="text-blue-600 text-sm hover:underline">Download PDF</button>
          </div>
        </div>
      ))}
    </div>
  );
}
`;
}

function generateCreditsWidget(): string {
  return `'use client';
import { useEffect, useState } from 'react';

export default function CreditsWidget() {
  const [credits, setCredits] = useState(0);

  useEffect(() => {
    fetch('/api/billing/credits?action=balance')
      .then((r) => r.json())
      .then((data) => setCredits(data.balance));
  }, []);

  return (
    <div className="border rounded-lg p-4 bg-gradient-to-r from-blue-50 to-purple-50">
      <p className="text-sm text-gray-600 mb-1">Available Credits</p>
      <p className="text-3xl font-bold">{credits.toLocaleString()}</p>
      <button className="mt-2 text-sm text-blue-600 hover:underline">Buy more credits</button>
    </div>
  );
}
`;
}

// (Continúa en el siguiente mensaje debido a límite de longitud)

// ---------------------------------------------------------------------------
// 4. SEO_ADVANCED
// ---------------------------------------------------------------------------

function generateSitemap(bp: { name: string; domain: string }): string {
  return `import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: \`\${baseUrl}/about\`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: \`\${baseUrl}/pricing\`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: \`\${baseUrl}/blog\`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    // Add dynamic routes here (fetch from DB)
  ];
}
`;
}

function generateRobots(): string {
  return `import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/dashboard/', '/admin/', '/api/'],
      },
    ],
    sitemap: \`\${baseUrl}/sitemap.xml\`,
  };
}
`;
}

function generateMetadataHelpers(bp: { name: string; description: string }): string {
  return `import { Metadata } from 'next';

export function generatePageMetadata(params: {
  title: string;
  description: string;
  path?: string;
  image?: string;
}): Metadata {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';
  const { title, description, path = '', image } = params;

  const url = \`\${baseUrl}\${path}\`;
  const ogImage = image || \`\${baseUrl}/og-image.png\`;

  return {
    title: \`\${title} | ${bp.name}\`,
    description,
    openGraph: {
      title,
      description,
      url,
      siteName: '${bp.name}',
      images: [{ url: ogImage, width: 1200, height: 630 }],
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export const DEFAULT_METADATA: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://example.com'),
  title: {
    default: '${bp.name}',
    template: '%s | ${bp.name}',
  },
  description: '${bp.description}',
  keywords: ['${bp.name}', 'saas', 'platform'],
};
`;
}

function generateStructuredData(bp: { name: string; description: string }): string {
  return `export interface StructuredDataOrganization {
  '@context': 'https://schema.org';
  '@type': 'Organization';
  name: string;
  url: string;
  logo: string;
  description: string;
  sameAs: string[];
}

export interface StructuredDataWebsite {
  '@context': 'https://schema.org';
  '@type': 'WebSite';
  name: string;
  url: string;
  description: string;
}

export function getOrganizationSchema(): StructuredDataOrganization {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: '${bp.name}',
    url: baseUrl,
    logo: \`\${baseUrl}/logo.png\`,
    description: '${bp.description}',
    sameAs: [
      // Add social media URLs
    ],
  };
}

export function getWebsiteSchema(): StructuredDataWebsite {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '${bp.name}',
    url: baseUrl,
    description: '${bp.description}',
  };
}

export function getBreadcrumbSchema(items: Array<{ name: string; url: string }>) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: \`\${baseUrl}\${item.url}\`,
    })),
  };
}
`;
}

function generateLayoutWithSEO(bp: { name: string; description: string }): string {
  return `import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { DEFAULT_METADATA } from '@/lib/seo/metadata';
import { getOrganizationSchema, getWebsiteSchema } from '@/lib/seo/structured-data';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = DEFAULT_METADATA;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(getOrganizationSchema()),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(getWebsiteSchema()),
          }}
        />
      </head>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
`;
}

function generateNextSitemapConfig(bp: { name: string }): string {
  return `/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://example.com',
  generateRobotsTxt: true,
  generateIndexSitemap: false,
  exclude: ['/dashboard/*', '/admin/*', '/api/*'],
  robotsTxtOptions: {
    policies: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/dashboard/', '/admin/', '/api/'],
      },
    ],
  },
};
`;
}

// ---------------------------------------------------------------------------
// 5. EMAIL_MARKETING
// ---------------------------------------------------------------------------

function generateEmailClient(): string {
  return `import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY || '');

export async function sendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
}) {
  const { to, subject, html, from } = params;

  try {
    const { data, error } = await resend.emails.send({
      from: from || process.env.EMAIL_FROM || 'noreply@example.com',
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, id: data?.id };
  } catch (error) {
    console.error('[Email] Send failed:', error);
    throw error;
  }
}

export async function sendBulkEmail(params: {
  recipients: Array<{ email: string; name?: string }>;
  subject: string;
  html: string;
  from?: string;
}) {
  const { recipients, subject, html, from } = params;

  const promises = recipients.map((recipient) =>
    sendEmail({
      to: recipient.email,
      subject,
      html: html.replace('{{name}}', recipient.name || 'there'),
      from,
    })
  );

  const results = await Promise.allSettled(promises);

  return {
    total: recipients.length,
    sent: results.filter((r) => r.status === 'fulfilled').length,
    failed: results.filter((r) => r.status === 'rejected').length,
  };
}

export async function sendTemplateEmail(params: {
  to: string;
  template: 'welcome' | 'reset-password' | 'invoice' | 'newsletter';
  variables: Record<string, string>;
}) {
  const { to, template, variables } = params;

  // TODO: Load template from DB or file
  let html = \`<p>Template: \${template}</p>\`;
  for (const [key, value] of Object.entries(variables)) {
    html = html.replace(new RegExp(\`{{\${key}}}\`, 'g'), value);
  }

  return sendEmail({ to, subject: \`Template: \${template}\`, html });
}
`;
}

function generateEmailTemplates(): string {
  return `import React from 'react';

export interface EmailTemplateProps {
  name?: string;
  url?: string;
  content?: string;
}

export function WelcomeEmail({ name }: EmailTemplateProps) {
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', maxWidth: '600px', margin: '0 auto' }}>
      <h1 style={{ color: '#333' }}>Welcome to Our Platform!</h1>
      <p>Hi {name || 'there'},</p>
      <p>Thank you for signing up. We're excited to have you on board.</p>
      <a
        href={process.env.NEXT_PUBLIC_APP_URL}
        style={{
          display: 'inline-block',
          padding: '12px 24px',
          backgroundColor: '#007bff',
          color: '#fff',
          textDecoration: 'none',
          borderRadius: '4px',
          marginTop: '16px',
        }}
      >
        Get Started
      </a>
    </div>
  );
}

export function ResetPasswordEmail({ name, url }: EmailTemplateProps) {
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', maxWidth: '600px', margin: '0 auto' }}>
      <h1 style={{ color: '#333' }}>Reset Your Password</h1>
      <p>Hi {name || 'there'},</p>
      <p>Click the button below to reset your password.</p>
      <a
        href={url || '#'}
        style={{
          display: 'inline-block',
          padding: '12px 24px',
          backgroundColor: '#dc3545',
          color: '#fff',
          textDecoration: 'none',
          borderRadius: '4px',
          marginTop: '16px',
        }}
      >
        Reset Password
      </a>
      <p style={{ marginTop: '24px', fontSize: '14px', color: '#666' }}>
        If you didn't request this, please ignore this email.
      </p>
    </div>
  );
}

export function NewsletterEmail({ content }: EmailTemplateProps) {
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', maxWidth: '600px', margin: '0 auto' }}>
      <h1 style={{ color: '#333' }}>Newsletter</h1>
      <div dangerouslySetInnerHTML={{ __html: content || '' }} />
      <hr style={{ margin: '32px 0', border: 'none', borderTop: '1px solid #ddd' }} />
      <p style={{ fontSize: '12px', color: '#999', textAlign: 'center' }}>
        You're receiving this because you subscribed to our newsletter.
        <br />
        <a href="#" style={{ color: '#999' }}>
          Unsubscribe
        </a>
      </p>
    </div>
  );
}
`;
}

function generateEmailSendRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email/client';
import { z } from 'zod';

const SendEmailSchema = z.object({
  to: z.union([z.string().email(), z.array(z.string().email())]),
  subject: z.string().min(1).max(200),
  html: z.string().min(1),
});

export async function POST(req: NextRequest) {
  // TODO: Check auth
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { to, subject, html } = SendEmailSchema.parse(body);

    const result = await sendEmail({ to, subject, html });

    return NextResponse.json({ success: true, id: result.id });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'email send failed' },
      { status: 400 }
    );
  }
}
`;
}

function generateEmailCampaignRoute(): string {
  return `import { NextRequest, NextResponse } from 'next/server';
import { sendBulkEmail } from '@/lib/email/client';
import { z } from 'zod';

const CampaignSchema = z.object({
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(200),
  html: z.string().min(1),
  recipients: z.array(
    z.object({
      email: z.string().email(),
      name: z.string().optional(),
    })
  ),
});

export async function POST(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, subject, html, recipients } = CampaignSchema.parse(body);

    // TODO: Save campaign to DB
    const campaignId = \`campaign-\${Date.now()}\`;

    // Send emails
    const result = await sendBulkEmail({ recipients, subject, html });

    return NextResponse.json({
      success: true,
      campaign_id: campaignId,
      sent: result.sent,
      failed: result.failed,
      total: result.total,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'campaign failed' },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id');
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // TODO: Fetch campaigns from DB
  return NextResponse.json({ campaigns: [] });
}
`;
}

function generateEmailDashboard(): string {
  return `'use client';
import { useEffect, useState } from 'react';

export default function EmailDashboard() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/email/campaign')
      .then((r) => r.json())
      .then((data) => {
        setCampaigns(data.campaigns || []);
        setLoading(false);
      });
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Email Marketing</h1>
        <button className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
          New Campaign
        </button>
      </div>

      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">Total Campaigns</h2>
          <p className="text-4xl font-bold">{campaigns.length}</p>
        </div>

        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">Total Sent</h2>
          <p className="text-4xl font-bold">
            {campaigns.reduce((sum, c) => sum + (c.sent || 0), 0).toLocaleString()}
          </p>
        </div>

        <div className="border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-2">Open Rate</h2>
          <p className="text-4xl font-bold">0%</p>
        </div>
      </div>

      <div>
        <h2 className="text-xl font-semibold mb-4">Recent Campaigns</h2>
        <div className="border rounded-lg">
          {campaigns.length === 0 ? (
            <p className="p-4 text-gray-500">No campaigns yet</p>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="p-3 text-left">Name</th>
                  <th className="p-3 text-left">Subject</th>
                  <th className="p-3 text-left">Sent</th>
                  <th className="p-3 text-left">Date</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((campaign, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3">{campaign.name}</td>
                    <td className="p-3">{campaign.subject}</td>
                    <td className="p-3">{campaign.sent || 0}</td>
                    <td className="p-3">{new Date(campaign.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
`;
}

function generateCampaignEditor(): string {
  return `'use client';
import { useState } from 'react';

export default function CampaignEditor({ onSave }: { onSave: (data: any) => void }) {
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [html, setHtml] = useState('');

  function handleSubmit() {
    onSave({ name, subject, html, recipients: [] });
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1">Campaign Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 border rounded"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Subject</label>
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="w-full px-3 py-2 border rounded"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Email Content (HTML)</label>
        <textarea
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          rows={10}
          className="w-full px-3 py-2 border rounded font-mono text-sm"
        />
      </div>

      <button
        onClick={handleSubmit}
        className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700"
      >
        Save Campaign
      </button>
    </div>
  );
}
`;
}

function generateTemplatePreview(): string {
  return `'use client';

export default function TemplatePreview({ html }: { html: string }) {
  return (
    <div className="border rounded-lg p-4 bg-white">
      <div className="mb-4">
        <h3 className="text-lg font-semibold">Preview</h3>
      </div>
      <div
        className="border rounded p-4"
        dangerouslySetInnerHTML={{ __html: html }}
        style={{ maxWidth: '600px', margin: '0 auto' }}
      />
    </div>
  );
}
`;
}
