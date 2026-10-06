// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * ByeBut Public API — OpenAPI 3.1 specification
 *
 * This file is the single source of truth for the public API documentation.
 * Served at /api/docs (Swagger UI) and /api/openapi.json (raw spec).
 *
 * To regenerate after changes: npm run generate:docs
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Read version dynamically from package.json
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const packageJsonPath = join(__dirname, '../package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
const version = packageJson.version || '0.0.0';

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'ByeBut API',
    version,
    description: `
## ByeBut Public API

Control digital wellness across your organization with ByeBut's enterprise API.

### Authentication
All protected endpoints require a **Bearer JWT** token in the \`Authorization\` header:
\`\`\`
Authorization: Bearer <your-token>
\`\`\`

### Multi-Tenancy
Pass \`X-Tenant-ID\` on every request to scope data to your organization:
\`\`\`
X-Tenant-ID: org_xxxxxxxxxxxx
\`\`\`

### Rate Limits
- General: 100 req/min per IP
- Auth endpoints: 5 req/15min per IP
- Webhooks: 200 req/min

### Environments
| Environment | Base URL |
|---|---|
| Production | \`https://api.byebut.com\` |
| Staging | \`https://api-staging.byebut.com\` |
| Local | \`http://localhost:3002\` |
    `.trim(),
    contact: { name: 'ByeBut Support', email: 'dev@byebut.com', url: 'https://byebut.com' },
    license: { name: 'Proprietary', url: 'https://byebut.com/terms' },
    'x-logo': { url: 'https://byebut.com/logo.png' },
  },
  servers: [
    { url: 'https://api.byebut.com', description: 'Production' },
    { url: 'https://api-staging.byebut.com', description: 'Staging' },
    { url: 'http://localhost:3002', description: 'Local development' },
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
          country: { type: 'string', example: 'AR' },
          timezone: { type: 'string', example: 'America/Argentina/Buenos_Aires' },
        },
      },
      // ── Devices ──────────────────────────────────────────────────────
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
      StripeCheckoutRequest: {
        type: 'object',
        required: ['customerEmail', 'customerName', 'seats'],
        properties: {
          customerEmail: { type: 'string', format: 'email' },
          customerName: { type: 'string' },
          seats: { type: 'integer', minimum: 1 },
          billingCycle: { type: 'string', enum: ['monthly', 'annual'], default: 'monthly' },
          externalReference: { type: 'string', description: 'Optional idempotency key' },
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
          '200': { description: 'All services healthy' },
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
          '401': {
            description: 'Invalid credentials',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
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
          '400': {
            description: 'Validation error',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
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
          '400': {
            description: 'Validation error',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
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
        responses: { '200': { description: 'Updated' }, '404': { description: 'Not found' } },
      },
      delete: {
        tags: ['Organizations'],
        summary: 'Delete organization',
        responses: { '200': { description: 'Deleted' }, '404': { description: 'Not found' } },
      },
    },
    // ── Devices ──────────────────────────────────────────────────────────
    '/api/devices': {
      get: {
        tags: ['Devices'],
        summary: 'List managed devices',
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
        },
      },
    },
    '/api/devices/{id}/resume': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Devices'],
        summary: 'Resume device (unlock)',
        responses: { '200': { description: 'Device resumed' } },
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
          '400': { description: 'Validation error' },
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
    // ── Payments (Stripe) ─────────────────────────────────────────────────
    '/api/stripe/config': {
      get: {
        tags: ['Payments — Stripe (International / USD)'],
        summary: 'Get Stripe public config and pricing tiers',
        security: [],
        responses: { '200': { description: 'Config returned' } },
      },
    },
    '/api/stripe/checkout': {
      post: {
        tags: ['Payments — Stripe (International / USD)'],
        summary: 'Create a Stripe Checkout Session (USD subscription)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/StripeCheckoutRequest' } },
          },
        },
        responses: {
          '201': { description: 'Checkout session created with redirect URL' },
          '400': { description: 'Validation error' },
        },
      },
    },
    '/api/stripe/portal': {
      post: {
        tags: ['Payments — Stripe (International / USD)'],
        summary: 'Open Stripe Customer Portal (self-serve billing)',
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { customerEmail: { type: 'string', format: 'email' } },
              },
            },
          },
        },
        responses: { '200': { description: 'Portal session URL returned' } },
      },
    },
    '/api/stripe/webhook': {
      post: {
        tags: ['Payments — Stripe (International / USD)'],
        summary: 'Stripe webhook receiver',
        security: [],
        description:
          'Stripe signs requests with Stripe-Signature header. Do not call this directly.',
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
          '400': { description: 'Validation error' },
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
        responses: { '200': { description: 'Carbon savings calculation' } },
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
          '403': { description: 'Forbidden' },
        },
      },
    },
    // ── Analytics ──────────────────────────────────────────────────────────
    '/api/analytics/event': {
      post: {
        tags: ['Analytics'],
        summary: 'Track a custom analytics event',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['event'],
                properties: {
                  event: { type: 'string', example: 'plan_viewed' },
                  distinctId: { type: 'string', example: 'user_abc123' },
                  properties: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Event tracked' } },
      },
    },
    '/api/analytics/conversion': {
      get: {
        tags: ['Analytics'],
        summary: 'Get freemium conversion funnel metrics (admin)',
        responses: { '200': { description: 'Funnel metrics returned' } },
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Liveness and readiness probes' },
    { name: 'Authentication', description: 'Login, registration, and token management' },
    { name: 'Organizations', description: 'Multi-tenant organization management' },
    { name: 'Devices', description: 'Managed device enrollment and control' },
    {
      name: 'Payments — MercadoPago (LATAM)',
      description: 'Subscriptions in ARS/BRL/MXN/UYU via MercadoPago',
    },
    {
      name: 'Payments — Stripe (International / USD)',
      description: 'Subscriptions in USD via Stripe — for US, EU, and international clients',
    },
    {
      name: 'Carbon Credits',
      description: 'Real carbon credit marketplace — Verra, Gold Standard, ClimateTrade',
    },
    { name: 'White Label', description: 'Brand configuration and theming for ISP/telco resellers' },
    { name: 'Analytics', description: 'Freemium conversion funnel tracking via PostHog' },
  ],
};
