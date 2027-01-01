/**
 * Deployment Service — Phase 3
 * Generates deployment configurations dynamically based on capabilities
 * and app metadata. Handles Vercel, Supabase, and GitHub Actions configs.
 */

import { v4 as uuidv4 } from 'uuid';
import { pool } from './dbPool.js';
import { logger } from './logger.js';

// Vercel API configuration
const VERCEL_API_URL = 'https://api.vercel.com';
const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID;

// Types
export interface GeneratedApp {
  id: string;
  app_name: string;
  domain: string;
  capabilities: string[];
  tech_stack: Record<string, any>;
  created_at: string;
}

export interface DeployConfig {
  vercel_config: VercelConfig;
  supabase_config: SupabaseConfig;
  github_config: GitHubConfig;
  capabilities_snapshot: string[];
  tech_stack_snapshot: Record<string, any>;
}

export interface VercelConfig {
  projectName: string;
  buildCommand: string;
  startCommand: string;
  env: Array<{ key: string; value: string; target: string[] }>;
  regions: string[];
  headers: Array<{ key: string; value: string }>;
}

export interface SupabaseConfig {
  projectName: string;
  schema: string;
  migrations: string[];
  postgresVersion: string;
}

export interface GitHubConfig {
  repoName: string;
  workflows: Array<{ name: string; file: string; content: string }>;
}

export interface DeploymentRecord {
  id: string;
  app_id: string;
  owner_id: string;
  status: 'draft' | 'pending' | 'live' | 'failed';
  config: DeployConfig;
  deployment_url?: string;
  error_log?: string;
}

export class DeploymentService {
  /**
   * Generate full deployment configuration from app metadata
   */
  async generateDeployConfig(app: GeneratedApp): Promise<DeployConfig> {
    return {
      vercel_config: this.generateVercelJson(app),
      supabase_config: this.generateSupabaseConfig(app),
      github_config: this.generateGitHubActions(app),
      capabilities_snapshot: app.capabilities,
      tech_stack_snapshot: app.tech_stack,
    };
  }

  /**
   * Generate Vercel configuration
   * Detects capabilities and configures environment variables accordingly
   */
  private generateVercelJson(app: GeneratedApp): VercelConfig {
    const envVars = this.capabilitiesToEnvVars(app.capabilities);

    return {
      projectName: `${this.sanitizeName(app.app_name)}-${app.id.slice(0, 8)}`,
      buildCommand: 'npm run build',
      startCommand: 'npm start',
      env: Object.entries(envVars).map(([key, value]) => ({
        key,
        value,
        target: ['production', 'preview'],
      })),
      regions: ['iad1'], // Vercel SJC region (closest to Uruguay)
      headers: this.generateSecurityHeaders(app.capabilities),
    };
  }

  /**
   * Generate Supabase configuration
   * References capability migrations to inject into generated app schema
   */
  private generateSupabaseConfig(app: GeneratedApp): SupabaseConfig {
    const migrations = app.capabilities
      .map((cap) => this.capabilityToMigration(cap))
      .filter((m): m is string => m !== null);

    return {
      projectName: `${this.sanitizeName(app.app_name)}-${app.id.slice(0, 8)}`,
      schema: `app_${app.id.replace(/-/g, '').slice(0, 16)}`,
      migrations,
      postgresVersion: '14',
    };
  }

  /**
   * Generate GitHub Actions CI/CD configuration
   */
  private generateGitHubActions(app: GeneratedApp): GitHubConfig {
    return {
      repoName: `${this.sanitizeName(app.app_name)}-generated`,
      workflows: [
        {
          name: 'CI',
          file: '.github/workflows/ci.yml',
          content: this.generateCIWorkflow(app),
        },
        {
          name: 'Deploy',
          file: '.github/workflows/deploy.yml',
          content: this.generateDeployWorkflow(app),
        },
      ],
    };
  }

  /**
   * Convert capabilities to environment variables
   * Each capability may require specific env vars for Vercel
   */
  private capabilitiesToEnvVars(capabilities: string[]): Record<string, string> {
    const vars: Record<string, string> = {
      NEXT_PUBLIC_API_URL: 'https://${VERCEL_URL}',
      NODE_ENV: 'production',
    };

    for (const cap of capabilities) {
      if (cap === 'auth_system') {
        vars.NEXTAUTH_URL = 'https://${VERCEL_URL}';
        vars.NEXTAUTH_SECRET = '[SET_IN_VERCEL_DASHBOARD]';
      }

      if (cap === 'crypto_wallet') {
        vars.NEXT_PUBLIC_WC_PROJECT_ID = '[SET_IN_VERCEL_DASHBOARD]';
      }

      if (cap === 'reservation_public' || cap === 'booking_system') {
        vars.NEXT_PUBLIC_BOOKING_ENABLED = 'true';
      }
    }

    return vars;
  }

  /**
   * Map capability to Supabase migration file
   */
  private capabilityToMigration(cap: string): string | null {
    const migrationMap: Record<string, string> = {
      auth_system: 'supabase/migrations/capability_definitions/auth_system.sql',
      crypto_wallet: 'supabase/migrations/capability_definitions/crypto_wallet.sql',
      landing_only: 'supabase/migrations/capability_definitions/landing_only.sql',
      reservation_public: 'supabase/migrations/capability_definitions/reservation_public.sql',
      booking_system: 'supabase/migrations/capability_definitions/booking_system.sql',
    };

    return migrationMap[cap] || null;
  }

  /**
   * Generate security headers based on capabilities
   */
  private generateSecurityHeaders(capabilities: string[]): Array<{
    key: string;
    value: string;
  }> {
    const headers: Array<{ key: string; value: string }> = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-XSS-Protection', value: '1; mode=block' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ];

    // Web3 wallets require CORS
    if (capabilities.includes('crypto_wallet')) {
      headers.push({
        key: 'Access-Control-Allow-Origin',
        value: '*',
      });
    }

    return headers;
  }

  /**
   * Generate GitHub Actions CI workflow
   */
  private generateCIWorkflow(app: GeneratedApp): string {
    return `name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run linter
        run: npm run lint
      
      - name: Run type check
        run: npm run type-check
      
      - name: Run tests
        run: npm run test
      
      - name: Check code coverage
        run: npm run test -- --coverage || true
`;
  }

  /**
   * Generate GitHub Actions deploy workflow
   */
  private generateDeployWorkflow(app: GeneratedApp): string {
    return `name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Build
        run: npm run build
      
      - name: Deploy to Vercel
        uses: vercel/action@master
        with:
          vercel-token: \${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: \${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: \${{ secrets.VERCEL_PROJECT_ID }}
`;
  }

  /**
   * Sanitize name for use in URLs/project names
   */
  private sanitizeName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
  }

  /**
   * Start a deployment (persist config and return ID)
   */
  async startDeployment(params: {
    app_id: string;
    config: DeployConfig;
    userId: string;
  }): Promise<DeploymentRecord> {
    const deploymentId = uuidv4();

    try {
      const result = await pool.query(
        `INSERT INTO deploy_configs 
         (id, app_id, vercel_config, supabase_config, github_config, 
          capabilities_snapshot, tech_stack_snapshot, owner_id, deployment_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          deploymentId,
          params.app_id,
          JSON.stringify(params.config.vercel_config),
          JSON.stringify(params.config.supabase_config),
          JSON.stringify(params.config.github_config),
          JSON.stringify(params.config.capabilities_snapshot),
          JSON.stringify(params.config.tech_stack_snapshot),
          params.userId,
          'pending',
        ]
      );

      logger.info('[Deployment] started', {
        deployment_id: deploymentId,
        app_id: params.app_id,
      });

      return {
        id: deploymentId,
        app_id: params.app_id,
        owner_id: params.userId,
        status: 'pending',
        config: params.config,
      };
    } catch (error) {
      logger.error('[Deployment] start failed', error);
      throw error;
    }
  }

  /**
   * Get deployment status and details
   */
  async getDeploymentStatus(appId: string, userId: string): Promise<DeploymentRecord | null> {
    try {
      const result = await pool.query(
        `SELECT * FROM deploy_configs 
         WHERE app_id = $1 AND owner_id = $2
         ORDER BY generated_at DESC
         LIMIT 1`,
        [appId, userId]
      );

      if (result.rows.length === 0) return null;

      const row = result.rows[0];
      return {
        id: row.id,
        app_id: row.app_id,
        owner_id: row.owner_id,
        status: row.deployment_status,
        config: {
          vercel_config: row.vercel_config,
          supabase_config: row.supabase_config,
          github_config: row.github_config,
          capabilities_snapshot: row.capabilities_snapshot,
          tech_stack_snapshot: row.tech_stack_snapshot,
        },
        deployment_url: row.deployment_url,
        error_log: row.deployment_error_log,
      };
    } catch (error) {
      logger.error('[Deployment] get status failed', error);
      return null;
    }
  }

  /**
   * List all deployments for a user
   */
  async listDeployments(userId: string): Promise<DeploymentRecord[]> {
    try {
      const result = await pool.query(
        `SELECT dc.*, ga.app_name 
         FROM deploy_configs dc
         JOIN generated_apps ga ON dc.app_id = ga.id
         WHERE dc.owner_id = $1
         ORDER BY dc.generated_at DESC`,
        [userId]
      );

      return result.rows.map((row) => ({
        id: row.id,
        app_id: row.app_id,
        owner_id: row.owner_id,
        status: row.deployment_status,
        config: {
          vercel_config: row.vercel_config,
          supabase_config: row.supabase_config,
          github_config: row.github_config,
          capabilities_snapshot: row.capabilities_snapshot,
          tech_stack_snapshot: row.tech_stack_snapshot,
        },
        deployment_url: row.deployment_url,
        error_log: row.deployment_error_log,
      }));
    } catch (error) {
      logger.error('[Deployment] list failed', error);
      return [];
    }
  }

  /**
   * Update deployment status (called by background worker)
   */
  async updateDeploymentStatus(
    deploymentId: string,
    status: 'live' | 'failed',
    updates?: { deployment_url?: string; error_log?: string }
  ): Promise<boolean> {
    try {
      await pool.query(
        `UPDATE deploy_configs
         SET deployment_status = $1,
             deployment_url = COALESCE($2, deployment_url),
             deployment_error_log = COALESCE($3, deployment_error_log),
             deployed_at = CASE WHEN $1 = 'live' THEN now() ELSE deployed_at END
         WHERE id = $4`,
        [status, updates?.deployment_url, updates?.error_log, deploymentId]
      );

      logger.info('[Deployment] status updated', {
        deployment_id: deploymentId,
        status,
      });

      return true;
    } catch (error) {
      logger.error('[Deployment] update status failed', error);
      return false;
    }
  }

  /**
   * Create a project in Vercel via API
   */
  async createVercelProject(
    projectName: string,
    framework: string = 'nextjs'
  ): Promise<{ projectId: string; projectUrl: string } | null> {
    if (!VERCEL_TOKEN) {
      logger.warn('[Deployment] VERCEL_TOKEN not set, skipping Vercel API integration');
      return null;
    }

    try {
      const response = await fetch(
        `${VERCEL_API_URL}/v10/projects${VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ''}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${VERCEL_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: projectName,
            framework,
            source: {
              type: 'git',
              repo: {
                provider: 'github',
                url: `https://github.com/${process.env.GITHUB_USERNAME || 'byebut'}/${projectName}`,
              },
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        logger.error('[Deployment] Vercel project creation failed', {
          status: response.status,
          error,
        });
        return null;
      }

      const data = await response.json();
      return {
        projectId: data.id,
        projectUrl: `https://vercel.com/${data.username}/${data.name}`,
      };
    } catch (error) {
      logger.error('[Deployment] Vercel API error', error);
      return null;
    }
  }

  /**
   * Deploy to Vercel via API (one-click deploy)
   */
  async deployToVercel(
    deploymentId: string,
    app: GeneratedApp
  ): Promise<{ success: boolean; deploymentUrl?: string; error?: string }> {
    if (!VERCEL_TOKEN) {
      return {
        success: false,
        error: 'VERCEL_TOKEN not configured',
      };
    }

    try {
      // Step 1: Create project if not exists
      const projectName = `${this.sanitizeName(app.app_name)}-${app.id.slice(0, 8)}`;
      const project = await this.createVercelProject(projectName);

      if (!project) {
        return {
          success: false,
          error: 'Failed to create Vercel project',
        };
      }

      // Step 2: Trigger deployment (simplified - in production would push to Git first)
      const deployResponse = await fetch(
        `${VERCEL_API_URL}/v13/deployments${VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ''}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${VERCEL_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: projectName,
            project: project.projectId,
            target: 'production',
          }),
        }
      );

      if (!deployResponse.ok) {
        const error = await deployResponse.text();
        logger.error('[Deployment] Vercel deploy failed', { status: deployResponse.status, error });
        return {
          success: false,
          error: `Deploy failed: ${error}`,
        };
      }

      const deployData = await deployResponse.json();
      const deploymentUrl = deployData.url || `https://${projectName}.vercel.app`;

      // Update deployment record
      await this.updateDeploymentStatus(deploymentId, 'live', { deployment_url });

      return {
        success: true,
        deploymentUrl,
      };
    } catch (error) {
      logger.error('[Deployment] Vercel deploy error', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const deploymentService = new DeploymentService();
