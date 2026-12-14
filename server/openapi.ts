// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * ByeBut Public API — OpenAPI 3.1 specification
 *
 * This file is the single source of truth for the public API documentation.
 * Served at /api/docs (Swagger UI) and /api/openapi.json (raw spec).
 *
 * Verticales documentadas:
 *   - Health / Auth / Organizations (core)
 *   - Devices Unified (Empresas + Familias)
 *   - Schools (Vertical Educativa)
 *   - ESG Certificates (Sostenibilidad)
 *   - Predictions (Mercados de predicción)
 *   - Payments: MercadoPago, dLocal
 *   - Carbon Credits
 *   - Subagents (Rust Autonomous Sidecar)
 *   - Verifiable Credentials (W3C VC)
 *   - White Label / Analytics
 *
 * To regenerate static file: npm run generate:openapi
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';

// Read version dynamically from server/package.json or root
// Safe resolution for both CommonJS and ESM environments without TS1470
const currentDirname =
  typeof __dirname !== 'undefined'
    ? __dirname
    : process.cwd().endsWith('server')
      ? process.cwd()
      : join(process.cwd(), 'server');

const serverPkgPath = join(currentDirname, 'package.json');
const rootPkgPath = join(currentDirname, '../package.json');
let version = '1.0.0';
try {
  const pkgToRead = existsSync(serverPkgPath) ? serverPkgPath : rootPkgPath;
  const pkg = JSON.parse(readFileSync(pkgToRead, 'utf-8'));
  version = pkg.version && pkg.version !== '0.0.0' ? pkg.version : '1.0.0';
} catch {
  version = '1.0.0';
}

// ── Reusable response fragments ──────────────────────────────────────────────
const errorRef = { $ref: '#/components/schemas/Error' };
const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: errorRef } },
});
const commonErrors = {
  '400': errorResponse('Validation error'),
  '401': errorResponse('Unauthorized — missing or invalid JWT/API-Key'),
  '403': errorResponse('Forbidden — insufficient permissions'),
  '500': errorResponse('Internal server error'),
};

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'ByeBut API',
    version,
    description: `
## ByeBut API Reference

This specification documents selected ByeBut API operations. The OpenAPI JSON and Swagger UI routes are admin-gated; the documented operations retain the authentication requirements shown per operation.

### Authentication
Protected endpoints require the authentication scheme documented for that operation. Bearer JWT examples use the \`Authorization\` header:
\`\`\`
Authorization: Bearer <your-token>
\`\`\`

Organization-scoped product endpoints may accept an **API Key** only when the operation lists that scheme:
\`\`\`
X-API-Key: <your-api-key>
\`\`\`

### Multi-Tenancy
Pass \`X-Tenant-ID\` only on endpoints that document organization scoping:
\`\`\`
X-Tenant-ID: org_xxxxxxxxxxxx
\`\`\`

### Rate Limits
- General: 100 req/min per IP
- Auth endpoints: 5 req/15min per IP
- Webhooks: 200 req/min
- Device heartbeat: 1 req/30s per device

### Environments
| Environment | Base URL |
|---|---|
| Production | \`https://api.byebut.com\` |
| Staging | \`https://api-staging.byebut.com\` |
| Local | \`http://localhost:3102\` |
    `.trim(),
    contact: { name: 'ByeBut Support', email: 'dev@byebut.com', url: 'https://byebut.com' },
    license: { name: 'Proprietary', url: 'https://byebut.com/terms' },
    'x-logo': { url: 'https://byebut.com/byebut-logo.svg' },
  },
  servers: [
    { url: 'https://api.byebut.com', description: 'Production' },
    { url: 'https://api-staging.byebut.com', description: 'Staging' },
    { url: 'http://localhost:3102', description: 'Local development' },
  ],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Supabase JWT token obtained from /api/auth/login',
      },
      apiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description:
          'Organization-scoped product key; accepted only by operations listing this scheme.',
      },
    },
    schemas: {
      // ── Common ──────────────────────────────────────────────────────
      Error: {
        type: 'object',
        required: ['error', 'message'],
        properties: {
          error: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string', example: 'Missing required field: email' },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          total: { type: 'integer' },
          page: { type: 'integer' },
          pageSize: { type: 'integer' },
          hasMore: { type: 'boolean' },
        },
      },
      // ── Auth ─────────────────────────────────────────────────────────
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@corp.com' },
          password: { type: 'string', format: 'password', minLength: 8 },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          token: { type: 'string' },
          user: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              email: { type: 'string', format: 'email' },
              role: { type: 'string', enum: ['user', 'admin', 'owner'] },
            },
          },
        },
      },
      // ── Organizations ────────────────────────────────────────────────
      Organization: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Acme Corp' },
          slug: { type: 'string', example: 'acme-corp' },
          plan_tier: { type: 'string', enum: ['free', 'family', 'enterprise'] },
          industry: { type: 'string', example: 'technology' },
          size: { type: 'integer', example: 500 },
          country: { type: 'string', example: 'UY' },
          timezone: { type: 'string', example: 'America/Montevideo' },
          is_active: { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      CreateOrganizationRequest: {
        type: 'object',
        required: ['name', 'slug'],
        properties: {
          name: { type: 'string', minLength: 2, example: 'My Company' },
          slug: { type: 'string', pattern: '^[a-z0-9-]+$', example: 'my-company' },
          plan_tier: { type: 'string', enum: ['free', 'enterprise'], default: 'free' },
          industry: { type: 'string', example: 'healthcare' },
          size: { type: 'integer', minimum: 1, example: 250 },
          country: { type: 'string', example: 'UY' },
          timezone: { type: 'string', example: 'America/Montevideo' },
        },
      },
      // ── Devices (legacy list endpoint) ────────────────────────────────
      Device: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          device_id: { type: 'string' },
          device_name: { type: 'string' },
          device_type: { type: 'string', enum: ['android', 'ios', 'web', 'desktop'] },
          is_active: { type: 'boolean' },
          enforcement_status: { type: 'string', enum: ['unlocked', 'locked', 'pending'] },
          last_seen_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      // ── Devices Unified (devices_unified table) ───────────────────────
      DeviceUnified: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          device_id: { type: 'string', example: 'android-abc123' },
          user_id: { type: 'string', format: 'uuid' },
          device_type: {
            type: 'string',
            enum: ['laptop', 'tv', 'tablet', 'phone', 'other'],
            example: 'phone',
          },
          device_name: { type: 'string', example: 'Mi Samsung A52' },
          storage_mode: {
            type: 'string',
            enum: ['local', 'cloud', 'hybrid'],
            default: 'cloud',
          },
          agent_version: { type: 'string', example: '1.4.2' },
          os_info: { type: 'string', example: 'Android 14' },
          is_active: { type: 'boolean' },
          enforcement_status: { type: 'string', enum: ['unlocked', 'locked', 'pending'] },
          last_heartbeat: { type: 'string', format: 'date-time', nullable: true },
          metadata: { type: 'object', additionalProperties: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      DeviceRegisterRequest: {
        type: 'object',
        required: ['device_id', 'device_type'],
        properties: {
          device_id: { type: 'string', minLength: 1, example: 'android-abc123' },
          device_type: {
            type: 'string',
            enum: ['laptop', 'tv', 'tablet', 'phone', 'other'],
            example: 'phone',
          },
          device_name: { type: 'string', example: 'Mi Samsung A52' },
          storage_mode: { type: 'string', enum: ['local', 'cloud', 'hybrid'], default: 'cloud' },
          agent_version: { type: 'string', example: '1.4.2' },
          os_info: { type: 'string', example: 'Android 14' },
          hardware_info: { type: 'object', additionalProperties: true },
          metadata: { type: 'object', additionalProperties: true },
        },
      },
      // ── Schools ──────────────────────────────────────────────────────
      SchoolInstitution: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Colegio San Martín' },
          country: { type: 'string', example: 'AR' },
          student_count: { type: 'integer', example: 800 },
          plan: { type: 'string', enum: ['pilot', 'basic', 'pro'], example: 'basic' },
          admin_user_id: { type: 'string', format: 'uuid' },
          contact_email: { type: 'string', format: 'email' },
          contact_phone: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      SchoolInstitutionRequest: {
        type: 'object',
        required: ['name', 'country', 'contactEmail'],
        properties: {
          name: { type: 'string', example: 'Colegio San Martín' },
          country: { type: 'string', example: 'AR' },
          studentCount: { type: 'integer', example: 800 },
          plan: { type: 'string', enum: ['pilot', 'basic', 'pro'], default: 'pilot' },
          contactEmail: { type: 'string', format: 'email', example: 'admin@sanmartin.edu.ar' },
          contactPhone: { type: 'string', example: '+54911234567' },
        },
      },
      SchoolClassroom: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          institution_id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: '3°A Turno mañana' },
          grade: { type: 'string', example: '3°' },
          capacity: { type: 'integer', example: 30 },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      SchoolSession: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          classroom_id: { type: 'string', format: 'uuid' },
          teacher_id: { type: 'string', format: 'uuid' },
          subject: { type: 'string', example: 'Matemáticas' },
          started_at: { type: 'string', format: 'date-time' },
          ended_at: { type: 'string', format: 'date-time', nullable: true },
          status: { type: 'string', enum: ['active', 'ended'] },
        },
      },
      DeviceEnforcement: {
        type: 'object',
        properties: {
          device_id: { type: 'string' },
          enforcement_status: { type: 'string', enum: ['unlocked', 'locked', 'pending'] },
          active_session_id: { type: 'string', format: 'uuid', nullable: true },
          locked_apps: { type: 'array', items: { type: 'string' } },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      // ── ESG Certificates ─────────────────────────────────────────────
      ESGCertificate: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          user_id: { type: 'string', format: 'uuid' },
          co2_saved_kg: { type: 'number', description: 'kg CO2e saved', example: 12.4 },
          period_start: { type: 'string', format: 'date' },
          period_end: { type: 'string', format: 'date' },
          region: {
            type: 'string',
            enum: [
              'ES',
              'PT',
              'FR',
              'DE',
              'UK',
              'US',
              'CA',
              'AU',
              'BR',
              'EU',
              'LATAM',
              'APAC',
              'global',
            ],
          },
          merkle_root: { type: 'string', description: 'SHA-256 Merkle root for authenticity' },
          certificate_url: { type: 'string', format: 'uri', nullable: true },
          issued_at: { type: 'string', format: 'date-time' },
          status: { type: 'string', enum: ['pending', 'issued', 'revoked'] },
        },
      },
      ESGCertificateClaimRequest: {
        type: 'object',
        required: ['region'],
        properties: {
          region: {
            type: 'string',
            enum: [
              'ES',
              'PT',
              'FR',
              'DE',
              'UK',
              'US',
              'CA',
              'AU',
              'BR',
              'EU',
              'LATAM',
              'APAC',
              'global',
            ],
            example: 'LATAM',
          },
          year: { type: 'integer', example: 2026 },
          month: { type: 'integer', minimum: 1, maximum: 12, example: 10 },
        },
      },
      // ── Predictions ──────────────────────────────────────────────────
      PredictionMarket: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string', example: 'Will screen time < 2h/day for Q4?' },
          description: { type: 'string' },
          category: { type: 'string', example: 'wellness' },
          status: { type: 'string', enum: ['open', 'closed', 'resolved'] },
          initial_odds: { type: 'number', example: 0.65 },
          total_volume: { type: 'number', example: 1000.0 },
          created_at: { type: 'string', format: 'date-time' },
          closes_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      PredictionMarketRequest: {
        type: 'object',
        required: ['title', 'category'],
        properties: {
          title: { type: 'string', minLength: 5, example: 'Will screen time < 2h/day for Q4?' },
          description: { type: 'string' },
          category: { type: 'string', example: 'wellness' },
          initialOdds: { type: 'number', minimum: 0, maximum: 1, example: 0.65 },
          closesAt: { type: 'string', format: 'date-time' },
        },
      },
      BetRequest: {
        type: 'object',
        required: ['amount', 'position'],
        properties: {
          amount: { type: 'number', minimum: 1, example: 50 },
          position: { type: 'string', enum: ['yes', 'no'], example: 'yes' },
        },
      },
      // ── dLocal ───────────────────────────────────────────────────────
      DLocalCheckoutRequest: {
        type: 'object',
        required: ['amount', 'payer', 'orderId'],
        properties: {
          amount: { type: 'number', minimum: 0.01, example: 9.99 },
          currency: { type: 'string', default: 'USD', example: 'USD' },
          country: { type: 'string', default: 'UY', example: 'UY' },
          payer: {
            type: 'object',
            required: ['name', 'email'],
            properties: {
              name: { type: 'string', example: 'Juan Pérez' },
              email: { type: 'string', format: 'email', example: 'juan@example.com' },
              document: { type: 'string', example: '12345678' },
              address: {
                type: 'object',
                properties: {
                  state: { type: 'string', example: 'Montevideo' },
                  city: { type: 'string', example: 'Montevideo' },
                  zip_code: { type: 'string', example: '11000' },
                  street: { type: 'string', example: 'Av. 18 de Julio' },
                  number: { type: 'string', example: '1234' },
                },
              },
            },
          },
          orderId: { type: 'string', minLength: 1, example: 'order_abc123' },
          paymentMethodId: { type: 'string', enum: ['CARD', 'TICKET'], example: 'CARD' },
          description: { type: 'string', example: 'Suscripción ByeBut Family' },
        },
      },
      DLocalCheckoutResponse: {
        type: 'object',
        properties: {
          payment_id: { type: 'string', example: 'PAY-abc123' },
          redirect_url: { type: 'string', format: 'uri' },
          status: { type: 'string', enum: ['pending', 'paid', 'rejected'] },
        },
      },
      // ── Subagents ────────────────────────────────────────────────────
      SubagentRequest: {
        type: 'object',
        required: ['agent', 'action'],
        properties: {
          agent: {
            type: 'string',
            enum: ['DIANA', 'SPARK', 'OMNI-TEST', 'NEXUS', 'CHRONOS', 'GUARDIAN'],
            example: 'DIANA',
          },
          action: { type: 'string', example: 'scan' },
          payload: { type: 'object', additionalProperties: true },
        },
      },
      // ── Verifiable Credentials ───────────────────────────────────────
      VCIssueRequest: {
        type: 'object',
        required: ['vc_type', 'credential_subject'],
        properties: {
          organization_id: { type: 'string', format: 'uuid', nullable: true },
          vc_type: {
            type: 'string',
            enum: ['ScreenTimeCompliance', 'ESGAchievement', 'DigitalWellness', 'SchoolAttendance'],
            example: 'ESGAchievement',
          },
          credential_subject: { type: 'object', additionalProperties: true },
          expiration_days: { type: 'integer', minimum: 1, default: 365, example: 365 },
        },
      },
      VerifiableCredential: {
        type: 'object',
        properties: {
          vc_id: { type: 'string', format: 'uuid' },
          user_id: { type: 'string', format: 'uuid' },
          vc_type: { type: 'string' },
          credential: { type: 'object', additionalProperties: true, description: 'W3C VC payload' },
          status: { type: 'string', enum: ['active', 'revoked', 'expired'] },
          issued_at: { type: 'string', format: 'date-time' },
          expires_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      // ── Payments ─────────────────────────────────────────────────────
      SubscriptionPlanRequest: {
        type: 'object',
        required: ['payerEmail', 'seats', 'totalAmount', 'currency'],
        properties: {
          reason: { type: 'string', example: 'Suscripción ByeBut Enterprise' },
          payerEmail: { type: 'string', format: 'email', example: 'billing@corp.com' },
          seats: { type: 'integer', minimum: 1, example: 150 },
          amountPerSeat: { type: 'number', example: 4.5 },
          totalAmount: { type: 'number', example: 675 },
          currency: {
            type: 'string',
            enum: ['ARS', 'BRL', 'MXN', 'USD', 'COP', 'CLP', 'PEN', 'UYU'],
          },
          billingCycle: { type: 'string', enum: ['monthly', 'annual'], default: 'monthly' },
          clientName: { type: 'string', example: 'Acme Corp' },
          segment: {
            type: 'string',
            enum: ['enterprise', 'hospital', 'government', 'office', 'family'],
          },
          taxId: { type: 'string', example: '30-12345678-9' },
        },
      },
      // ── Carbon Credits ────────────────────────────────────────────────
      CarbonCredit: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          registry: {
            type: 'string',
            enum: ['verra', 'gold_standard', 'climatetrade', 'puro_earth'],
          },
          projectId: { type: 'string' },
          projectName: { type: 'string' },
          vintage: { type: 'integer', example: 2024 },
          quantity: { type: 'number', description: 'Tons of CO2e' },
          pricePerTon: { type: 'number', description: 'USD per ton' },
          status: { type: 'string', enum: ['available', 'retired', 'pending'] },
          certificationUrl: { type: 'string', format: 'uri', nullable: true },
        },
      },
      // ── White Label ───────────────────────────────────────────────────
      WhiteLabelConfig: {
        type: 'object',
        properties: {
          tenantId: { type: 'string' },
          brandName: { type: 'string', example: 'FiberNet Control' },
          logoUrl: { type: 'string', format: 'uri' },
          primaryColor: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$', example: '#0057B7' },
          accentColor: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
          supportEmail: { type: 'string', format: 'email' },
          domain: { type: 'string', example: 'control.fibernet.com' },
          features: {
            type: 'object',
            properties: {
              carbonCredits: { type: 'boolean' },
              swarmAI: { type: 'boolean' },
              parentalControls: { type: 'boolean' },
              enterpriseSso: { type: 'boolean' },
            },
          },
        },
      },
      LandingContentMeta: {
        type: 'object',
        required: ['segment', 'version', 'updated_at'],
        properties: {
          segment: { type: 'string' },
          version: { type: 'integer' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      LandingContentResponse: {
        type: 'object',
        required: ['success', 'segment', 'locale', 'sections', 'meta', 'generated_at'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          segment: { type: 'string' },
          locale: { type: 'string' },
          sections: {
            type: 'object',
            additionalProperties: { type: 'object', additionalProperties: true },
          },
          meta: {
            type: 'object',
            additionalProperties: { $ref: '#/components/schemas/LandingContentMeta' },
          },
          generated_at: { type: 'string', format: 'date-time' },
        },
      },
      LandingNavigationEventRequest: {
        type: 'object',
        required: ['sessionId', 'section', 'action'],
        properties: {
          sessionId: { type: 'string', format: 'uuid' },
          userId: { type: 'string', format: 'uuid' },
          section: { type: 'string' },
          action: {
            type: 'string',
            enum: ['view', 'scroll', 'click', 'hover', 'form_submit', 'abandon'],
          },
          durationMs: { type: 'number' },
          metadata: { type: 'object', additionalProperties: true },
        },
      },
      LandingNavigationEventResponse: {
        type: 'object',
        required: ['success', 'message'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string', example: 'Navigation event tracked' },
        },
      },
    },
  },
  paths: {
    // ── Health ──────────────────────────────────────────────────────────
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Service health check',
        security: [],
        responses: {
          '200': {
            description: 'All services healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', enum: ['healthy', 'degraded', 'unhealthy'] },
                    timestamp: { type: 'string', format: 'date-time' },
                    uptime: { type: 'number' },
                    sidecar: { type: 'string', enum: ['up', 'down'] },
                  },
                },
              },
            },
          },
          '503': { description: 'One or more services degraded' },
        },
      },
    },
    '/api/ping': {
      get: {
        tags: ['Health'],
        summary: 'Liveness ping',
        security: [],
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
              },
            },
          },
        },
      },
    },
    '/api/v1/landing/content': {
      get: {
        tags: ['Landing'],
        summary: 'Read published landing content',
        description:
          "Returns live sections only, merging the requested segment over the global '*' fallback. This endpoint is public; draft and approval routes require an administrator.",
        security: [],
        parameters: [
          {
            name: 'segment',
            in: 'query',
            required: false,
            schema: { type: 'string', default: '*' },
            description: "Segment to load; '*' selects global content.",
          },
          {
            name: 'locale',
            in: 'query',
            required: false,
            schema: { type: 'string', default: 'es' },
          },
        ],
        responses: {
          '200': {
            description: 'Published content and per-section metadata',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LandingContentResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid segment',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['success', 'error'],
                  properties: {
                    success: { type: 'boolean', enum: [false] },
                    error: { type: 'string' },
                  },
                },
              },
            },
          },
          '500': {
            description: 'Failed to load landing content',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['success', 'error'],
                  properties: {
                    success: { type: 'boolean', enum: [false] },
                    error: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/landing/intelligence/track': {
      post: {
        tags: ['Landing'],
        summary: 'Record a landing navigation event',
        description:
          'Public endpoint used by the home page. The current client sends a random per-tab session UUID, section, action, route and aggregate interaction metadata; it does not send userId.',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LandingNavigationEventRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Event accepted',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LandingNavigationEventResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid request data',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['success', 'error'],
                  properties: {
                    success: { type: 'boolean', enum: [false] },
                    error: { type: 'string' },
                  },
                },
              },
            },
          },
          '500': {
            description: 'Failed to track navigation event',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['success', 'error'],
                  properties: {
                    success: { type: 'boolean', enum: [false] },
                    error: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    // ── Auth ────────────────────────────────────────────────────────────
    '/api/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Login with email & password',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '200': {
            description: 'Authentication successful',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } },
            },
          },
          '401': errorResponse('Invalid credentials'),
          '400': errorResponse('Validation error'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register a new account',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '201': { description: 'Account created' },
          '400': errorResponse('Validation error'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    // ── Organizations ────────────────────────────────────────────────────
    '/api/organizations': {
      get: {
        tags: ['Organizations'],
        summary: 'List organizations for authenticated user',
        responses: {
          '200': {
            description: 'Organizations list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    organizations: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Organization' },
                    },
                  },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
      post: {
        tags: ['Organizations'],
        summary: 'Create a new organization',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateOrganizationRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Organization created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Organization' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/organizations/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Organizations'],
        summary: 'Get organization by ID',
        responses: {
          '200': {
            description: 'Organization details',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Organization' } },
            },
          },
          '404': { description: 'Not found' },
          ...commonErrors,
        },
      },
      put: {
        tags: ['Organizations'],
        summary: 'Update organization',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateOrganizationRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Updated' },
          '404': { description: 'Not found' },
          ...commonErrors,
        },
      },
      delete: {
        tags: ['Organizations'],
        summary: 'Delete organization',
        responses: {
          '200': { description: 'Deleted' },
          '404': { description: 'Not found' },
          ...commonErrors,
        },
      },
    },
    // ── Devices (legacy) ─────────────────────────────────────────────────
    '/api/devices': {
      get: {
        tags: ['Devices'],
        summary: 'List managed devices (legacy)',
        responses: {
          '200': {
            description: 'Device list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    devices: { type: 'array', items: { $ref: '#/components/schemas/Device' } },
                  },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/devices/{id}/pause': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Devices'],
        summary: 'Pause device (enforce screen-time lock)',
        responses: {
          '200': { description: 'Device paused' },
          '404': { description: 'Device not found' },
          ...commonErrors,
        },
      },
    },
    '/api/devices/{id}/resume': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Devices'],
        summary: 'Resume device (unlock)',
        responses: {
          '200': { description: 'Device resumed' },
          '404': { description: 'Device not found' },
          ...commonErrors,
        },
      },
    },
    // ── Devices Unified ──────────────────────────────────────────────────
    '/api/v1/devices/register': {
      post: {
        tags: ['Devices (Unified)'],
        summary: 'Register or update a device (upsert)',
        description:
          'Registers a new device or updates an existing one by `device_id`. ' +
          'Returns 201 for new devices and 200 for updates.\n\n' +
          'Requires the authenticated account owner’s Bearer JWT.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/DeviceRegisterRequest' },
              example: {
                device_id: 'android-abc123',
                device_type: 'phone',
                device_name: 'Mi Samsung A52',
                storage_mode: 'cloud',
                agent_version: '1.4.2',
                os_info: 'Android 14',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Device updated (existing device)',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeviceUnified' } },
            },
          },
          '201': {
            description: 'Device registered (new device)',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeviceUnified' } },
            },
          },
          '400': errorResponse('Validation error — missing device_id or device_type'),
          '401': errorResponse('Unauthorized — missing or invalid user JWT'),
          '403': errorResponse('Forbidden — cannot register device for another user'),
          '409': errorResponse('Conflict — device already registered to a different user'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    '/api/v1/devices/heartbeat': {
      post: {
        tags: ['Devices (Unified)'],
        summary: 'Device heartbeat (update last_heartbeat timestamp)',
        description:
          'Requires a Device JWT Bearer token. The device identifier and owner are read from the token; they are not supplied in the request body.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['online', 'offline', 'locked', 'suspended'] },
                  battery_level: { type: 'number', minimum: 0, maximum: 100 },
                  metadata: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Heartbeat accepted — enforcement state returned',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: { type: 'string', example: 'Heartbeat received' },
                    device: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        status: {
                          type: 'string',
                          enum: ['online', 'offline', 'locked', 'suspended'],
                        },
                        last_heartbeat: { type: 'string', format: 'date-time' },
                        metadata: { type: 'object', additionalProperties: true },
                      },
                    },
                    cached: { type: 'boolean', example: true },
                  },
                },
              },
            },
          },
          '400': errorResponse('Validation error'),
          '401': errorResponse('Unauthorized'),
          '404': errorResponse('Device not found'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    '/api/v1/devices/list': {
      get: {
        tags: ['Devices (Unified)'],
        summary: "List the authenticated user's devices",
        parameters: [
          {
            name: 'type',
            in: 'query',
            schema: { type: 'string', enum: ['laptop', 'tv', 'tablet', 'phone', 'other'] },
          },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'inactive'] },
          },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          '200': {
            description: 'Device list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    devices: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/DeviceUnified' },
                    },
                    total: { type: 'integer' },
                  },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/v1/devices/{device_id}': {
      parameters: [{ name: 'device_id', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        tags: ['Devices (Unified)'],
        summary: 'Get a single device by ID',
        responses: {
          '200': {
            description: 'Device details',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeviceUnified' } },
            },
          },
          '404': { description: 'Device not found' },
          ...commonErrors,
        },
      },
    },
    // ── Schools ──────────────────────────────────────────────────────────
    '/api/schools/institutions': {
      post: {
        tags: ['Schools (Vertical)'],
        summary: 'Create an educational institution',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SchoolInstitutionRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Institution created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SchoolInstitution' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/schools/institutions/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Schools (Vertical)'],
        summary: 'Get institution by ID',
        responses: {
          '200': {
            description: 'Institution details',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SchoolInstitution' } },
            },
          },
          '404': { description: 'Institution not found' },
          ...commonErrors,
        },
      },
    },
    '/api/schools/institutions/{id}/dashboard': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Schools (Vertical)'],
        summary: 'Administrative dashboard — enrollment, sessions, enforcement metrics',
        responses: {
          '200': {
            description: 'Dashboard data',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    institution: { $ref: '#/components/schemas/SchoolInstitution' },
                    active_sessions: { type: 'integer' },
                    total_devices: { type: 'integer' },
                    locked_devices: { type: 'integer' },
                    weekly_screen_time_saved_minutes: { type: 'number' },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '403': errorResponse('Access restricted to institution admin'),
          '404': { description: 'Institution not found' },
        },
      },
    },
    '/api/schools/classrooms': {
      post: {
        tags: ['Schools (Vertical)'],
        summary: 'Create a classroom',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['institution_id', 'name'],
                properties: {
                  institution_id: { type: 'string', format: 'uuid' },
                  name: { type: 'string', example: '3°A Turno mañana' },
                  grade: { type: 'string', example: '3°' },
                  capacity: { type: 'integer', example: 30 },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Classroom created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SchoolClassroom' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/schools/classrooms/{id}/devices': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Schools (Vertical)'],
        summary: 'List devices enrolled in a classroom',
        responses: {
          '200': {
            description: 'Devices list',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/DeviceUnified' },
                },
              },
            },
          },
          '404': { description: 'Classroom not found' },
          ...commonErrors,
        },
      },
    },
    '/api/schools/sessions': {
      post: {
        tags: ['Schools (Vertical)'],
        summary: 'Start a class session (locks enrolled devices)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['classroom_id'],
                properties: {
                  classroom_id: { type: 'string', format: 'uuid' },
                  subject: { type: 'string', example: 'Matemáticas' },
                  duration_minutes: { type: 'integer', example: 45 },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Session started',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SchoolSession' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/schools/sessions/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      delete: {
        tags: ['Schools (Vertical)'],
        summary: 'End a class session (unlocks devices)',
        responses: {
          '200': { description: 'Session ended — devices unlocked' },
          '404': { description: 'Session not found' },
          ...commonErrors,
        },
      },
    },
    '/api/schools/enforcement/{deviceId}': {
      parameters: [{ name: 'deviceId', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        tags: ['Schools (Vertical)'],
        summary: 'Device enforcement polling (public — called by device agent)',
        description:
          'Long-polled by device agents every 15–30s to retrieve current enforcement state. ' +
          'Does **not** require authentication — identified by device_id.',
        security: [],
        responses: {
          '200': {
            description: 'Enforcement state',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeviceEnforcement' } },
            },
          },
          '404': { description: 'Device not registered' },
          '500': errorResponse('Internal server error'),
        },
      },
    },
    '/api/schools/reports/{institutionId}/weekly': {
      parameters: [
        {
          name: 'institutionId',
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
        {
          name: 'week',
          in: 'query',
          description: 'ISO week date (e.g. 2026-W44)',
          schema: { type: 'string', example: '2026-W44' },
        },
      ],
      get: {
        tags: ['Schools (Vertical)'],
        summary: 'Weekly enforcement & screen-time report for an institution',
        responses: {
          '200': {
            description: 'Weekly report',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    institution_id: { type: 'string', format: 'uuid' },
                    week: { type: 'string', example: '2026-W44' },
                    total_sessions: { type: 'integer' },
                    total_devices: { type: 'integer' },
                    enforcement_rate_pct: { type: 'number', example: 94.2 },
                    screen_time_saved_minutes: { type: 'number', example: 18000 },
                    co2_saved_kg: { type: 'number', example: 3.6 },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '403': errorResponse('Access restricted to institution admin'),
          '404': { description: 'Institution not found' },
        },
      },
    },
    // ── ESG Certificates ─────────────────────────────────────────────────
    '/api/v1/esg/certificate-claim': {
      post: {
        tags: ['ESG Certificates'],
        summary: 'Generate ESG certificate from CO2 savings (Merkle-authenticated)',
        description:
          'Calculates CO2 savings for the given user/period using IPCC 2023 data, ' +
          'generates a Merkle-authenticated certificate, and optionally uploads it to R2 storage.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ESGCertificateClaimRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'ESG certificate issued',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ESGCertificate' } },
            },
          },
          '400': errorResponse('Validation error — invalid region or period'),
          '401': errorResponse('Unauthorized'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    '/api/v1/esg/certificates': {
      get: {
        tags: ['ESG Certificates'],
        summary: "List the authenticated user's ESG certificates",
        parameters: [
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          '200': {
            description: 'Certificates list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    certificates: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/ESGCertificate' },
                    },
                    total: { type: 'integer' },
                  },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/v1/esg/certificates/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['ESG Certificates'],
        summary: 'Get ESG certificate details with Merkle proof',
        responses: {
          '200': {
            description: 'Certificate with Merkle proof',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/ESGCertificate' },
                    {
                      type: 'object',
                      properties: {
                        merkle_proof: {
                          type: 'array',
                          items: { type: 'string' },
                          description: 'SHA-256 Merkle proof hashes',
                        },
                      },
                      '/api/v1/esg/certificates/{id}/audit': {
                        parameters: [
                          {
                            name: 'id',
                            in: 'path',
                            required: true,
                            schema: { type: 'string', format: 'uuid' },
                          },
                        ],
                        get: {
                          tags: ['ESG Certificates'],
                          summary: 'Publicly verify an ESG certificate',
                          description:
                            'Public, shareable verification endpoint. Returns certificate status, revocation state, validity dates and proof metadata.',
                          security: [],
                          responses: {
                            '200': {
                              description: 'Certificate and verification result',
                              content: {
                                'application/json': {
                                  schema: {
                                    type: 'object',
                                    required: ['certificate', 'verification'],
                                    properties: {
                                      certificate: { $ref: '#/components/schemas/ESGCertificate' },
                                      verification: {
                                        type: 'object',
                                        required: [
                                          'certificate_id',
                                          'status',
                                          'is_revoked',
                                          'audited_at',
                                        ],
                                        properties: {
                                          certificate_id: { type: 'string', format: 'uuid' },
                                          status: {
                                            type: 'string',
                                            enum: ['valid', 'revoked', 'expired'],
                                          },
                                          is_revoked: { type: 'boolean' },
                                          merkle_root: { type: 'string', nullable: true },
                                          merkle_proof_present: { type: 'boolean' },
                                          issued_date: { type: 'string', nullable: true },
                                          valid_until: { type: 'string', nullable: true },
                                          co2_claimed_kg: { type: 'number', nullable: true },
                                          data_source: { type: 'string' },
                                          audited_at: { type: 'string', format: 'date-time' },
                                        },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                            '400': { description: 'Invalid certificate id' },
                            '404': { description: 'Certificate not found' },
                            '500': { description: 'Internal server error' },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          '404': { description: 'Certificate not found' },
          ...commonErrors,
        },
      },
    },
    // ── Predictions ──────────────────────────────────────────────────────
    '/api/v1/predictions/ensemble/predict': {
      post: {
        tags: ['Predictions'],
        summary: 'Run the prediction ensemble',
        description:
          'Runs registered prediction backends. Evidence gates may return insufficient_evidence without a decision-grade estimate.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['domain'],
                properties: {
                  domain: { type: 'string', example: 'EnergySystems' },
                  features: { type: 'object', additionalProperties: { type: 'number' } },
                  timestamp: { type: 'string', format: 'date-time' },
                  allow_low_evidence: { type: 'boolean', default: false },
                  horizons: {
                    type: 'array',
                    description:
                      'Optional days-ahead horizons. Values are clamped to 1..730 and at most four unique values are evaluated.',
                    items: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description:
              'Ensemble votes, fused prediction, evidence and optional horizon coherence',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['status', 'domain'],
                  properties: {
                    status: {
                      type: 'string',
                      enum: ['ok', 'insufficient_evidence', 'no_backends'],
                    },
                    domain: { type: 'string' },
                    members: { type: 'array', items: { type: 'object' } },
                    fused: { type: ['object', 'null'] },
                    multi_horizon: { type: ['object', 'null'] },
                    evidence_samples: { type: 'integer' },
                    min_samples: { type: 'integer' },
                    note: { type: 'string' },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/ensemble/weights': {
      get: {
        tags: ['Predictions'],
        summary: 'Get learned ensemble weights by domain',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Weights grouped by domain and backend',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string' },
                    weights_by_domain: { type: 'object', additionalProperties: { type: 'object' } },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/ensemble/drift': {
      get: {
        tags: ['Predictions'],
        summary: 'Get ensemble drift indicators',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Drift statistics for tracked prediction dimensions',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string' },
                    drift: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/ml/status': {
      get: {
        tags: ['Predictions'],
        summary: 'Get registered ML model status',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Registered models and training metadata',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string' },
                    models: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/calibration/latest': {
      get: {
        tags: ['Predictions'],
        summary: 'Get the latest calibration report',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Calibration report with its verification references',
            content: {
              'application/json': { schema: { type: 'object', additionalProperties: true } },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/oracles/status': {
      get: {
        tags: ['Predictions'],
        summary: 'Get outcome-oracle registry and scheduler status',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Enabled oracles, pending outcomes, per-oracle statistics and last cycle',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['engine', 'enabled', 'interval_secs', 'pending_total', 'oracles'],
                  properties: {
                    engine: { type: 'string', const: 'outcome_oracles' },
                    enabled: { type: 'boolean' },
                    interval_secs: { type: 'integer' },
                    pending_total: { type: 'integer' },
                    pending_by_oracle: {
                      type: 'object',
                      additionalProperties: { type: 'integer' },
                    },
                    pending_by_domain: {
                      type: 'object',
                      additionalProperties: { type: 'integer' },
                    },
                    oracle_codes: { type: 'object', additionalProperties: { type: 'number' } },
                    oracle_stats: { type: 'object', additionalProperties: { type: 'object' } },
                    oracles: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: [
                          'id',
                          'env_key',
                          'domain',
                          'enabled',
                          'delay_secs',
                          'min_create_interval_secs',
                        ],
                      },
                    },
                    last_cycle: { type: ['object', 'null'] },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/v1/predictions/oracles/run': {
      post: {
        tags: ['Predictions'],
        summary: 'Run one outcome-oracle cycle',
        description:
          'Admin-only. Resolves mature outcomes and may query eligible upstream data providers, subject to each oracle’s cadence, health gate and pending cap.',
        security: [{ bearerAuth: [] }],
        'x-required-roles': ['admin', 'super_admin', 'owner'],
        responses: {
          '200': {
            description: 'Cycle summary with resolved, failed, dropped, created and pending counts',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: [
                    'status',
                    'engine',
                    'resolved',
                    'resolve_failed',
                    'dropped',
                    'created',
                    'pending',
                  ],
                  properties: {
                    status: { type: 'string', const: 'ok' },
                    engine: { type: 'string', const: 'outcome_oracles' },
                    resolved: { type: 'integer' },
                    resolve_failed: { type: 'integer' },
                    dropped: { type: 'integer' },
                    created: { type: 'integer' },
                    created_by_oracle: {
                      type: 'object',
                      additionalProperties: { type: 'integer' },
                    },
                    pending: { type: 'integer' },
                    pending_by_oracle: {
                      type: 'object',
                      additionalProperties: { type: 'integer' },
                    },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '502': errorResponse('Prediction sidecar unavailable'),
        },
      },
    },
    '/api/predictions/markets': {
      get: {
        tags: ['Predictions'],
        summary: 'List active prediction markets',
        parameters: [
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          { name: 'category', in: 'query', schema: { type: 'string', example: 'wellness' } },
        ],
        responses: {
          '200': {
            description: 'Markets list',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/PredictionMarket' },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
      post: {
        tags: ['Predictions'],
        summary: 'Create a new prediction market',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PredictionMarketRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Market created',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PredictionMarket' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/predictions/markets/{id}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Predictions'],
        summary: 'Get prediction market details',
        responses: {
          '200': {
            description: 'Market details',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/PredictionMarket' } },
            },
          },
          '404': { description: 'Market not found' },
          ...commonErrors,
        },
      },
    },
    '/api/predictions/markets/{id}/bets': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      post: {
        tags: ['Predictions'],
        summary: 'Place a bet on a prediction market',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/BetRequest' } },
          },
        },
        responses: {
          '201': {
            description: 'Bet placed',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    bet_id: { type: 'string', format: 'uuid' },
                    market_id: { type: 'string', format: 'uuid' },
                    amount: { type: 'number' },
                    position: { type: 'string', enum: ['yes', 'no'] },
                    odds: { type: 'number' },
                    placed_at: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          ...commonErrors,
          '400': errorResponse('Validation error or market is closed'),
        },
      },
    },
    // ── Payments (MercadoPago) ────────────────────────────────────────────
    '/api/payments/config': {
      get: {
        tags: ['Payments — MercadoPago (LATAM)'],
        summary: 'Get MercadoPago config and pricing tiers',
        security: [],
        responses: { '200': { description: 'Config returned' } },
      },
    },
    '/api/payments/subscription-plan': {
      post: {
        tags: ['Payments — MercadoPago (LATAM)'],
        summary: 'Create a recurring MercadoPago subscription plan',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SubscriptionPlanRequest' },
            },
          },
        },
        responses: {
          '201': { description: 'Subscription plan created with checkout URL' },
          ...commonErrors,
        },
      },
    },
    '/api/payments/webhook': {
      post: {
        tags: ['Payments — MercadoPago (LATAM)'],
        summary: 'MercadoPago webhook receiver',
        security: [],
        description:
          'MercadoPago signs requests with X-Signature header. Do not call this directly.',
        responses: { '200': { description: 'Webhook acknowledged' } },
      },
    },
    // ── Payments (dLocal) ─────────────────────────────────────────────────
    '/api/dlocal/config': {
      get: {
        tags: ['Payments — dLocal (UY)'],
        summary: 'Get dLocal public config and pricing (Uruguay — Visa, OCA, Abitab, Redpagos)',
        security: [],
        responses: {
          '200': {
            description: 'dLocal config and available payment methods',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    configured: { type: 'boolean' },
                    production: { type: 'boolean' },
                    country: { type: 'string', example: 'UY' },
                    currencies: { type: 'array', items: { type: 'string' } },
                    payment_methods: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/dlocal/checkout': {
      post: {
        tags: ['Payments — dLocal (UY)'],
        summary: 'Create a dLocal Checkout Session',
        description:
          'Supports CARD (Visa, Mastercard, OCA, Lider, Amex) and TICKET (Abitab, Redpagos) payment methods.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/DLocalCheckoutRequest' } },
          },
        },
        responses: {
          '201': {
            description: 'Checkout session created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DLocalCheckoutResponse' },
              },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/dlocal/payment/{id}': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        tags: ['Payments — dLocal (UY)'],
        summary: 'Get dLocal payment details by ID',
        responses: {
          '200': {
            description: 'Payment details',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DLocalCheckoutResponse' },
              },
            },
          },
          '404': { description: 'Payment not found' },
          ...commonErrors,
        },
      },
    },
    '/api/dlocal/webhook': {
      post: {
        tags: ['Payments — dLocal (UY)'],
        summary: 'dLocal webhook receiver',
        security: [],
        description: 'dLocal signs requests with X-dLocal-Signature. Do not call this directly.',
        responses: { '200': { description: 'Webhook acknowledged' } },
      },
    },
    // ── Carbon Credits ─────────────────────────────────────────────────────
    '/api/carbon/credits/search': {
      get: {
        tags: ['Carbon Credits'],
        summary: 'Search available carbon credits (Verra, Gold Standard, ClimateTrade)',
        parameters: [
          {
            name: 'registries',
            in: 'query',
            schema: { type: 'string', example: 'verra,gold_standard' },
          },
          {
            name: 'projectType',
            in: 'query',
            schema: { type: 'string', example: 'renewable_energy' },
          },
          { name: 'vintage', in: 'query', schema: { type: 'integer', example: 2024 } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number', example: 20 } },
        ],
        responses: {
          '200': {
            description: 'Credits list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    credits: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/CarbonCredit' },
                    },
                  },
                },
              },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/carbon/credits/purchase': {
      post: {
        tags: ['Carbon Credits'],
        summary: 'Purchase carbon credits for an organization',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['organizationId', 'credits'],
                properties: {
                  organizationId: { type: 'string', format: 'uuid' },
                  credits: { type: 'array', items: { $ref: '#/components/schemas/CarbonCredit' } },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Purchase completed' },
          ...commonErrors,
        },
      },
    },
    '/api/carbon/savings/calculate': {
      get: {
        tags: ['Carbon Credits'],
        summary: 'Calculate carbon savings for a device/period',
        parameters: [
          { name: 'userId', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'deviceId', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'startDate', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'endDate', in: 'query', schema: { type: 'string', format: 'date' } },
        ],
        responses: { '200': { description: 'Carbon savings calculation' }, ...commonErrors },
      },
    },
    // ── Subagents ─────────────────────────────────────────────────────────
    '/api/subagents/list': {
      get: {
        tags: ['Subagents'],
        summary: 'List available autonomous subagents (Rust Autonomous Sidecar)',
        responses: {
          '200': {
            description: 'Subagent list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    agents: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: {
                            type: 'string',
                            enum: ['DIANA', 'SPARK', 'OMNI-TEST', 'NEXUS', 'CHRONOS', 'GUARDIAN'],
                          },
                          status: { type: 'string', enum: ['online', 'offline', 'busy'] },
                          description: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          '502': { description: 'Rust sidecar unreachable' },
          ...commonErrors,
        },
      },
    },
    '/api/subagents/execute': {
      post: {
        tags: ['Subagents'],
        summary: 'Execute an autonomous subagent task',
        description:
          'Proxies the request to the Rust Autonomous Sidecar (port 8084). ' +
          'Available agents: DIANA (security scan), SPARK (innovation), ' +
          'OMNI-TEST (quality), NEXUS (routing), CHRONOS (scheduling), GUARDIAN (compliance).',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SubagentRequest' } },
          },
        },
        responses: {
          '200': {
            description: 'Subagent task result',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    agent: { type: 'string' },
                    action: { type: 'string' },
                    result: { type: 'object', additionalProperties: true },
                    duration_ms: { type: 'integer' },
                  },
                },
              },
            },
          },
          '502': { description: 'Rust sidecar unreachable' },
          '504': { description: 'Subagent task timed out' },
          ...commonErrors,
        },
      },
    },
    // ── Verifiable Credentials ────────────────────────────────────────────
    '/api/vc/issue': {
      post: {
        tags: ['Verifiable Credentials'],
        summary: 'Issue a W3C Verifiable Credential via Rust VC engine',
        description:
          'Creates a signed W3C VC, stores it in Supabase, and returns the full credential payload. ' +
          'Supported types: ScreenTimeCompliance, ESGAchievement, DigitalWellness, SchoolAttendance.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/VCIssueRequest' } },
          },
        },
        responses: {
          '201': {
            description: 'Verifiable Credential issued',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/VerifiableCredential' } },
            },
          },
          ...commonErrors,
        },
      },
    },
    '/api/vc/{vc_id}': {
      parameters: [
        { name: 'vc_id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        tags: ['Verifiable Credentials'],
        summary: 'Get a Verifiable Credential by ID',
        responses: {
          '200': {
            description: 'Verifiable Credential',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/VerifiableCredential' } },
            },
          },
          '404': { description: 'Credential not found' },
          ...commonErrors,
        },
      },
    },
    '/api/vc/verify': {
      post: {
        tags: ['Verifiable Credentials'],
        summary: 'Verify the signature and status of a Verifiable Credential',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['credential'],
                properties: {
                  credential: {
                    type: 'object',
                    additionalProperties: true,
                    description: 'Full W3C VC payload',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Verification result',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    valid: { type: 'boolean' },
                    status: { type: 'string', enum: ['active', 'revoked', 'expired'] },
                    errors: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
          '400': errorResponse('Invalid credential format'),
          '500': errorResponse('Internal server error'),
        },
      },
    },
    // ── White Label ─────────────────────────────────────────────────────────
    '/api/white-label/config': {
      get: {
        tags: ['White Label'],
        summary: 'Get white-label brand config for the current tenant',
        parameters: [
          { name: 'X-Tenant-ID', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            description: 'Brand config',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/WhiteLabelConfig' } },
            },
          },
          ...commonErrors,
        },
      },
      put: {
        tags: ['White Label'],
        summary: 'Update white-label brand config (admin only)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/WhiteLabelConfig' } },
          },
        },
        responses: {
          '200': { description: 'Config updated' },
          ...commonErrors,
          '403': errorResponse('Forbidden'),
        },
      },
    },
    // ── Analytics ──────────────────────────────────────────────────────────
    '/api/analytics/event': {
      post: {
        tags: ['Analytics'],
        summary: 'Retired: external event telemetry is disabled',
        security: [],
        responses: { '410': { description: 'External event telemetry is disabled' } },
      },
    },
    '/api/analytics/conversion': {
      get: {
        tags: ['Analytics'],
        summary: 'Get conversion funnel metrics (administrator only)',
        responses: {
          '200': { description: 'Verified funnel metrics returned' },
          '403': errorResponse('Administrator role required'),
          '503': { description: 'Metrics source could not be verified' },
        },
      },
    },
  },
  tags: [
    { name: 'Landing', description: 'Public landing content and navigation telemetry' },
    { name: 'Health', description: 'Liveness and readiness probes' },
    { name: 'Authentication', description: 'Login, registration, and token management' },
    { name: 'Organizations', description: 'Multi-tenant organization management' },
    { name: 'Devices', description: 'Managed device enrollment and control (legacy)' },
    {
      name: 'Devices (Unified)',
      description:
        'Unified device registry (`devices_unified` table). Registration uses a user JWT; heartbeat uses a Device JWT.',
    },
    {
      name: 'Schools (Vertical)',
      description:
        'Vertical educativa: instituciones, aulas, sesiones de clase y enforcement de dispositivos. ' +
        'Segmento Escuelas.',
    },
    {
      name: 'ESG Certificates',
      description:
        'Certificados ESG con Merkle proof — calculados con datos IPCC 2023. ' +
        'Segmento Familias y Empresas.',
    },
    {
      name: 'Predictions',
      description: 'Mercados de predicción sobre métricas de bienestar digital.',
    },
    {
      name: 'Payments — MercadoPago (LATAM)',
      description: 'Subscriptions in ARS/BRL/MXN/UYU via MercadoPago',
    },
    {
      name: 'Payments — dLocal (UY)',
      description:
        'Pagos en Uruguay: Visa, Mastercard, OCA, Lider, American Express, Abitab, Redpagos via dLocal',
    },
    {
      name: 'Carbon Credits',
      description: 'Real carbon credit marketplace — Verra, Gold Standard, ClimateTrade',
    },
    {
      name: 'Subagents',
      description:
        'Proxy to Rust Autonomous Sidecar (port 8084). Agents: DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN.',
    },
    {
      name: 'Verifiable Credentials',
      description:
        'W3C Verifiable Credentials — issuance, retrieval and verification via Rust VC engine.',
    },
    { name: 'White Label', description: 'Brand configuration and theming for ISP/telco resellers' },
    { name: 'Analytics', description: 'Administrator-only conversion metrics; no event telemetry' },
  ],
};
