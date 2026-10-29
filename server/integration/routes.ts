/**
 * Centralized Route Registry
 *
 * Purpose:
 * - Single source of truth for all GDPR and security routes
 * - Route metadata for documentation and monitoring
 * - Middleware configuration for each route group
 *
 * Requirements: P0 - GDPR compliance, Device Agent Security
 */

import { Express, Router } from 'express';
import gdprSecurityIntegration from './gdprSecurityIntegration.js';

type GDPRSecurityIntegration = typeof gdprSecurityIntegration;

// ============================================
// ROUTE METADATA TYPES
// ============================================

export interface RouteMetadata {
  path: string;
  methods: string[];
  description: string;
  requirements?: string[];
  rateLimit?: {
    windowMs: number;
    max: number;
  };
  authentication?: boolean;
  middleware?: string[];
}

export interface RouteGroup {
  prefix: string;
  description: string;
  routes: RouteMetadata[];
  enabled: boolean;
}

// ============================================
// ROUTE DEFINITIONS
// ============================================

export const SECURITY_ROUTES: RouteGroup[] = [
  // ============================================
  // PARENTAL VERIFICATION ROUTES (GDPR Art. 8)
  // ============================================
  {
    prefix: '/api/verification',
    description: 'Parental consent verification - GDPR Art. 8',
    enabled: true,
    routes: [
      {
        path: '/generate',
        methods: ['POST'],
        description: 'Generate and send 6-digit verification code',
        requirements: ['GDPR Art. 8 - Parental consent'],
        rateLimit: { windowMs: 60000, max: 5 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
      {
        path: '/verify',
        methods: ['POST'],
        description: 'Verify code with timing-safe comparison',
        requirements: ['GDPR Art. 8 - Parental consent'],
        rateLimit: { windowMs: 60000, max: 10 },
        authentication: false,
        middleware: ['rateLimiter', 'lockoutProtection'],
      },
      {
        path: '/status/:email',
        methods: ['GET'],
        description: 'Check verification status and lockout',
        requirements: ['GDPR Art. 8 - Parental consent'],
        rateLimit: { windowMs: 60000, max: 30 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
    ],
  },

  // ============================================
  // DATA EXPORT ROUTES (GDPR Art. 20)
  // ============================================
  {
    prefix: '/api/gdpr/export',
    description: 'Data portability - GDPR Art. 20',
    enabled: true,
    routes: [
      {
        path: '/',
        methods: ['POST'],
        description: 'Create data export request (JSON or CSV)',
        requirements: ['GDPR Art. 20 - Data portability'],
        rateLimit: { windowMs: 3600000, max: 3 },
        authentication: true,
        middleware: [
          'requireAuth',
          'requireDPACompliance:Supabase',
          'requireDPACompliance:Cloudflare R2',
        ],
      },
      {
        path: '/:exportId/progress',
        methods: ['GET'],
        description: 'Get export progress status',
        requirements: ['GDPR Art. 20 - Data portability'],
        rateLimit: { windowMs: 60000, max: 60 },
        authentication: true,
        middleware: ['requireAuth'],
      },
      {
        path: '/:exportId/download',
        methods: ['GET'],
        description: 'Get signed download URL for export',
        requirements: ['GDPR Art. 20 - Data portability'],
        rateLimit: { windowMs: 60000, max: 10 },
        authentication: true,
        middleware: ['requireAuth'],
      },
    ],
  },

  // ============================================
  // DATA DELETION ROUTES (GDPR Art. 17)
  // ============================================
  {
    prefix: '/api/gdpr/deletion',
    description: 'Right to erasure - GDPR Art. 17',
    enabled: true,
    routes: [
      {
        path: '/request',
        methods: ['POST'],
        description: 'Create deletion request with grace period',
        requirements: ['GDPR Art. 17 - Right to erasure'],
        rateLimit: { windowMs: 3600000, max: 3 },
        authentication: true,
        middleware: ['requireAuth', 'requireDPACompliance:Supabase'],
      },
      {
        path: '/:requestId/cancel',
        methods: ['POST'],
        description: 'Cancel pending deletion request',
        requirements: ['GDPR Art. 17 - Right to erasure'],
        rateLimit: { windowMs: 60000, max: 10 },
        authentication: true,
        middleware: ['requireAuth'],
      },
      {
        path: '/:requestId/status',
        methods: ['GET'],
        description: 'Get deletion request status',
        requirements: ['GDPR Art. 17 - Right to erasure'],
        rateLimit: { windowMs: 60000, max: 30 },
        authentication: true,
        middleware: ['requireAuth'],
      },
    ],
  },

  // ============================================
  // DPA PROVIDER ROUTES (GDPR Art. 28)
  // ============================================
  {
    prefix: '/api/dpa',
    description: 'Data Processing Agreement management - GDPR Art. 28',
    enabled: true,
    routes: [
      {
        path: '/providers',
        methods: ['GET'],
        description: 'List all DPA providers',
        requirements: ['GDPR Art. 28 - Data Processing Agreements'],
        rateLimit: { windowMs: 60000, max: 60 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
      {
        path: '/providers/:providerName',
        methods: ['GET'],
        description: 'Get DPA status for specific provider',
        requirements: ['GDPR Art. 28 - Data Processing Agreements'],
        rateLimit: { windowMs: 60000, max: 60 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
      {
        path: '/alerts',
        methods: ['GET'],
        description: 'Get providers needing attention (unsigned, expired, pending renewal)',
        requirements: ['GDPR Art. 28 - Data Processing Agreements'],
        rateLimit: { windowMs: 60000, max: 30 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
    ],
  },

  // ============================================
  // CHECKSUM VALIDATION ROUTES
  // ============================================
  {
    prefix: '/api/security/checksum',
    description: 'Binary integrity validation - SHA-256 checksums',
    enabled: true,
    routes: [
      {
        path: '/:platform/:architecture/:version',
        methods: ['GET'],
        description: 'Get cached checksum for binary',
        requirements: ['P0 - Binary Integrity Validation'],
        rateLimit: { windowMs: 60000, max: 120 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
      {
        path: '/validate',
        methods: ['POST'],
        description: 'Validate binary checksum with timing-safe comparison',
        requirements: ['P0 - Binary Integrity Validation'],
        rateLimit: { windowMs: 60000, max: 60 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
    ],
  },

  // ============================================
  // WEBHOOK SECURITY ROUTES
  // ============================================
  {
    prefix: '/api/webhooks',
    description: 'Webhook security and tracking',
    enabled: true,
    routes: [
      {
        path: '/verify-nonce',
        methods: ['POST'],
        description: 'Verify webhook nonce (replay attack prevention)',
        requirements: ['P0 - Webhook Security'],
        rateLimit: { windowMs: 60000, max: 120 },
        authentication: false,
        middleware: ['rateLimiter'],
      },
      {
        path: '/track',
        methods: ['POST'],
        description: 'Track webhook delivery event',
        requirements: ['P0 - Webhook Security'],
        rateLimit: { windowMs: 60000, max: 120 },
        authentication: true,
        middleware: ['requireAuth'],
      },
    ],
  },

  // ============================================
  // HEALTH CHECK ROUTES
  // ============================================
  {
    prefix: '/api/health',
    description: 'Security component health checks',
    enabled: true,
    routes: [
      {
        path: '/security',
        methods: ['GET'],
        description: 'Get health status of all security components',
        requirements: ['P0 - Monitoring'],
        rateLimit: { windowMs: 60000, max: 30 },
        authentication: false,
        middleware: [],
      },
    ],
  },
];

// ============================================
// ROUTE REGISTRY CLASS
// ============================================

export class RouteRegistry {
  private integration: GDPRSecurityIntegration;
  private registeredRoutes: Map<string, RouteMetadata> = new Map();

  constructor(integration: GDPRSecurityIntegration) {
    this.integration = integration;
  }

  /**
   * Get all route groups
   */
  getRouteGroups(): RouteGroup[] {
    return SECURITY_ROUTES;
  }

  /**
   * Get all routes as flat list
   */
  getAllRoutes(): RouteMetadata[] {
    return SECURITY_ROUTES.flatMap((group) => group.routes);
  }

  /**
   * Get routes by prefix
   */
  getRoutesByPrefix(prefix: string): RouteMetadata[] {
    const group = SECURITY_ROUTES.find((g) => g.prefix === prefix);
    return group?.routes || [];
  }

  /**
   * Get route metadata by full path
   */
  getRouteMetadata(method: string, path: string): RouteMetadata | undefined {
    const fullKey = `${method.toUpperCase()} ${path}`;
    return this.registeredRoutes.get(fullKey);
  }

  /**
   * Get enabled routes only
   */
  getEnabledRoutes(): RouteMetadata[] {
    return SECURITY_ROUTES.filter((group) => group.enabled).flatMap((group) => group.routes);
  }

  /**
   * Get routes requiring authentication
   */
  getAuthenticatedRoutes(): RouteMetadata[] {
    return this.getAllRoutes().filter((route) => route.authentication);
  }

  /**
   * Get routes by requirement
   */
  getRoutesByRequirement(requirement: string): RouteMetadata[] {
    return this.getAllRoutes().filter((route) =>
      route.requirements?.some((r) => r.includes(requirement))
    );
  }

  /**
   * Generate OpenAPI paths for all routes
   */
  generateOpenAPIPaths(): Record<string, any> {
    const paths: Record<string, any> = {};

    for (const group of SECURITY_ROUTES) {
      if (!group.enabled) continue;

      for (const route of group.routes) {
        const fullPath = group.prefix.replace('/api', '') + route.path;

        if (!paths[fullPath]) {
          paths[fullPath] = {};
        }

        for (const method of route.methods) {
          paths[fullPath][method.toLowerCase()] = {
            summary: route.description,
            tags: [group.prefix.replace('/api/', '')],
            security: route.authentication ? [{ bearerAuth: [] }] : [],
            responses: {
              '200': {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object', properties: { success: { type: 'boolean' } } },
                  },
                },
              },
              '400': { description: 'Bad Request' },
              '401': { description: 'Unauthorized' },
              '429': { description: 'Too Many Requests' },
              '500': { description: 'Internal Server Error' },
            },
          };
        }
      }
    }

    return paths;
  }

  /**
   * Generate route documentation markdown
   */
  generateDocumentation(): string {
    let md = '# GDPR & Security API Routes\n\n';
    md += 'This document lists all GDPR and security-related API endpoints.\n\n';
    md += '---\n\n';

    for (const group of SECURITY_ROUTES) {
      if (!group.enabled) continue;

      md += `## ${group.description}\n\n`;
      md += `**Prefix:** \`${group.prefix}\`\n\n`;

      for (const route of group.routes) {
        const methods = route.methods.join(', ');
        md += `### ${methods} ${route.path}\n\n`;
        md += `${route.description}\n\n`;

        if (route.requirements?.length) {
          md += '**Requirements:**\n';
          for (const req of route.requirements) {
            md += `- ${req}\n`;
          }
          md += '\n';
        }

        if (route.authentication) {
          md += '**Authentication:** Required\n\n';
        }

        if (route.rateLimit) {
          const { windowMs, max } = route.rateLimit;
          const windowSec = windowMs / 1000;
          md += `**Rate Limit:** ${max} requests per ${windowSec} seconds\n\n`;
        }

        md += '---\n\n';
      }
    }

    return md;
  }

  /**
   * Validate route configuration
   */
  validateConfiguration(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    for (const group of SECURITY_ROUTES) {
      for (const route of group.routes) {
        // Check path format
        if (!route.path.startsWith('/')) {
          errors.push(`Invalid path format: ${group.prefix}${route.path}`);
        }

        // Check methods
        const validMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
        for (const method of route.methods) {
          if (!validMethods.includes(method)) {
            errors.push(`Invalid HTTP method: ${method} for ${group.prefix}${route.path}`);
          }
        }

        // Check rate limit
        if (route.rateLimit) {
          if (route.rateLimit.max < 1) {
            errors.push(
              `Invalid rate limit max: ${route.rateLimit.max} for ${group.prefix}${route.path}`
            );
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

// ============================================
// SINGLETON INSTANCE
// ============================================

let registryInstance: RouteRegistry | null = null;

/**
 * Get singleton route registry
 */
export function getRouteRegistry(integration?: GDPRSecurityIntegration): RouteRegistry {
  if (!registryInstance && integration) {
    registryInstance = new RouteRegistry(integration);
  }
  if (!registryInstance) {
    throw new Error('RouteRegistry not initialized. Call getRouteRegistry with integration first.');
  }
  return registryInstance;
}

/**
 * Initialize route registry
 */
export function initializeRouteRegistry(integration: GDPRSecurityIntegration): RouteRegistry {
  registryInstance = new RouteRegistry(integration);
  return registryInstance;
}

// ============================================
// EXPORTS
// ============================================

export default {
  SECURITY_ROUTES,
  RouteRegistry,
  getRouteRegistry,
  initializeRouteRegistry,
};
