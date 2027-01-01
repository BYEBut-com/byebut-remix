/**
 * Tests for Studio Deploy Routes (Phase 3)
 * POST /api/v1/studio/apps/:id/deploy
 * GET /api/v1/studio/apps/:id/deployment-status
 * GET /api/v1/studio/deployments
 * GET /api/v1/studio/apps/:id/deployment-config
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { pool } from '../services/dbPool.js';
import { deploymentService } from '../services/deploymentService.js';

describe('Studio Deploy Routes', () => {
  const testAppId = '00000000-0000-0000-0000-000000000001';
  const testUserId = '00000000-0000-0000-0000-000000000099';

  beforeAll(async () => {
    // Setup: insert test app in generated_apps
    try {
      await pool.query(
        `INSERT INTO generated_apps 
         (id, app_name, domain, owner_id, capabilities, tech_stack, is_public)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET updated_at = now()`,
        [
          testAppId,
          'test-deploy-app',
          'testing',
          testUserId,
          JSON.stringify(['auth_system', 'crypto_wallet']),
          JSON.stringify({ next_version: '16.3.0', node_version: '18' }),
          false,
        ]
      );
    } catch (error) {
      console.warn('Setup failed (non-critical):', error);
    }
  });

  afterAll(async () => {
    // Cleanup
    try {
      await pool.query(`DELETE FROM deploy_configs WHERE app_id = $1`, [testAppId]);
      await pool.query(`DELETE FROM generated_apps WHERE id = $1`, [testAppId]);
    } catch (error) {
      console.warn('Cleanup failed (non-critical):', error);
    }
  });

  describe('deploymentService.generateDeployConfig', () => {
    it('should generate Vercel config with capability-specific env vars', async () => {
      const app = {
        id: testAppId,
        app_name: 'test-app',
        domain: 'testing',
        capabilities: ['auth_system', 'crypto_wallet'],
        tech_stack: { next_version: '16.3.0' },
        created_at: new Date().toISOString(),
      };

      const config = await deploymentService.generateDeployConfig(app);

      expect(config).toBeDefined();
      expect(config.vercel_config).toBeDefined();
      expect(config.vercel_config.projectName).toMatch(/test-app-/);
      expect(config.vercel_config.env).toContainEqual(
        expect.objectContaining({ key: 'NEXTAUTH_URL' })
      );
      expect(config.vercel_config.env).toContainEqual(
        expect.objectContaining({ key: 'NEXT_PUBLIC_WC_PROJECT_ID' })
      );
    });

    it('should generate Supabase config with correct migrations', async () => {
      const app = {
        id: testAppId,
        app_name: 'test-app',
        domain: 'testing',
        capabilities: ['auth_system', 'booking_system'],
        tech_stack: {},
        created_at: new Date().toISOString(),
      };

      const config = await deploymentService.generateDeployConfig(app);

      expect(config.supabase_config).toBeDefined();
      expect(config.supabase_config.migrations).toContain(
        'supabase/migrations/capability_definitions/auth_system.sql'
      );
      expect(config.supabase_config.migrations).toContain(
        'supabase/migrations/capability_definitions/booking_system.sql'
      );
    });

    it('should generate GitHub Actions workflows', async () => {
      const app = {
        id: testAppId,
        app_name: 'test-app',
        domain: 'testing',
        capabilities: [],
        tech_stack: {},
        created_at: new Date().toISOString(),
      };

      const config = await deploymentService.generateDeployConfig(app);

      expect(config.github_config).toBeDefined();
      expect(config.github_config.workflows).toHaveLength(2);
      expect(config.github_config.workflows[0].name).toBe('CI');
      expect(config.github_config.workflows[1].name).toBe('Deploy');
    });
  });

  describe('deploymentService.startDeployment', () => {
    it('should persist deployment config and return deployment ID', async () => {
      const config = {
        vercel_config: {
          projectName: 'test-project',
          buildCommand: 'npm run build',
          startCommand: 'npm start',
          env: [],
          regions: ['iad1'],
          headers: [],
        },
        supabase_config: {
          projectName: 'test-project',
          schema: 'app_test',
          migrations: [],
          postgresVersion: '14',
        },
        github_config: {
          repoName: 'test-project-generated',
          workflows: [],
        },
        capabilities_snapshot: ['auth_system'],
        tech_stack_snapshot: { next_version: '16.3.0' },
      };

      const deployment = await deploymentService.startDeployment({
        app_id: testAppId,
        config,
        userId: testUserId,
      });

      expect(deployment).toBeDefined();
      expect(deployment.id).toBeDefined();
      expect(deployment.status).toBe('pending');
      expect(deployment.config).toEqual(config);
    });
  });

  describe('deploymentService.getDeploymentStatus', () => {
    it('should retrieve deployment status by app ID', async () => {
      // First create a deployment
      const config = {
        vercel_config: {
          projectName: 'test-project-status',
          buildCommand: 'npm run build',
          startCommand: 'npm start',
          env: [],
          regions: ['iad1'],
          headers: [],
        },
        supabase_config: {
          projectName: 'test-project-status',
          schema: 'app_test_status',
          migrations: [],
          postgresVersion: '14',
        },
        github_config: {
          repoName: 'test-project-status-generated',
          workflows: [],
        },
        capabilities_snapshot: [],
        tech_stack_snapshot: {},
      };

      const deployment = await deploymentService.startDeployment({
        app_id: testAppId,
        config,
        userId: testUserId,
      });

      // Then retrieve it
      const retrieved = await deploymentService.getDeploymentStatus(testAppId, testUserId);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBeDefined();
      expect(retrieved?.status).toBe('pending');
    });

    it('should return null for non-existent deployment', async () => {
      const fakeAppId = '00000000-0000-0000-0000-000000000000';
      const result = await deploymentService.getDeploymentStatus(fakeAppId, testUserId);
      expect(result).toBeNull();
    });
  });

  describe('deploymentService.updateDeploymentStatus', () => {
    it('should update deployment status to live', async () => {
      // Create a deployment
      const config = {
        vercel_config: {
          projectName: 'test',
          buildCommand: '',
          startCommand: '',
          env: [],
          regions: [],
          headers: [],
        },
        supabase_config: {
          projectName: 'test',
          schema: 'app_test',
          migrations: [],
          postgresVersion: '14',
        },
        github_config: { repoName: 'test-generated', workflows: [] },
        capabilities_snapshot: [],
        tech_stack_snapshot: {},
      };

      const deployment = await deploymentService.startDeployment({
        app_id: testAppId,
        config,
        userId: testUserId,
      });

      // Update status
      const updated = await deploymentService.updateDeploymentStatus(deployment.id, 'live', {
        deployment_url: 'https://test-deploy-app.vercel.app',
      });

      expect(updated).toBe(true);

      // Verify update
      const retrieved = await deploymentService.getDeploymentStatus(testAppId, testUserId);
      expect(retrieved?.status).toBe('live');
      expect(retrieved?.deployment_url).toBe('https://test-deploy-app.vercel.app');
    });
  });
});
