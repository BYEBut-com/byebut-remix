/**
 * Rollback Manager for Automated Rollbacks
 * 
 * Provides utilities for managing rollbacks in production.
 * Supports automatic rollback on health check failures.
 */

import { execSync } from 'child_process';
import { logger } from '../services/logger.js';

export interface RollbackConfig {
  service: 'frontend' | 'backend' | 'both';
  reason: string;
  sha?: string;
  skipHealthCheck?: boolean;
}

export async function executeRollback(config: RollbackConfig): Promise<boolean> {
  try {
    logger.info('Starting rollback', config as unknown as Record<string, unknown>);
    
    const sha = config.sha || getPreviousCommitSha();
    
    if (config.service === 'frontend' || config.service === 'both') {
      await rollbackFrontend(sha, config.reason);
    }
    
    if (config.service === 'backend' || config.service === 'both') {
      await rollbackBackend(sha, config.reason, config.skipHealthCheck);
    }
    
    logger.info('Rollback completed successfully', config as unknown as Record<string, unknown>);
    return true;
  } catch (error: any) {
    logger.error('Rollback failed', { error, config: config as unknown as Record<string, unknown> });
    return false;
  }
}

function getPreviousCommitSha(): string {
  try {
    return execSync('git rev-parse HEAD~1', { encoding: 'utf-8' }).trim();
  } catch (error) {
    logger.error('Failed to get previous commit SHA');
    throw new Error('Cannot determine previous commit SHA');
  }
}

async function rollbackFrontend(sha: string, reason: string): Promise<void> {
  logger.info('Rolling back frontend to', { sha, reason });
  
  // Checkout the rollback commit
  execSync(`git checkout ${sha}`, { stdio: 'inherit' });
  
  // Build frontend
  execSync('cd landing-next && npm run build', { stdio: 'inherit' });
  
  // Deploy to Vercel
  execSync('npx vercel --prod', { stdio: 'inherit' });
  
  logger.info('Frontend rollback completed');
}

async function rollbackBackend(sha: string, reason: string, skipHealthCheck = false): Promise<void> {
  logger.info('Rolling back backend to', { sha, reason });
  
  // Checkout the rollback commit
  execSync(`git checkout ${sha}`, { stdio: 'inherit' });
  
  // Deploy to Railway
  execSync('railway up --service byebut-remix', { stdio: 'inherit' });

  if (!skipHealthCheck) {
    // Wait for deployment to complete
    await new Promise(resolve => setTimeout(resolve, 30000));
    
    // Run health check
    const backendUrl = getBackendServiceUrl();
    const healthCheck = execSync(`curl -f ${backendUrl}/api/health`, { encoding: 'utf-8' });
    
    if (!healthCheck.includes('healthy')) {
      throw new Error('Health check failed after rollback');
    }
  }
  
  logger.info('Backend rollback completed');
}

export async function rollbackOnHealthCheckFailure(service: 'frontend' | 'backend'): Promise<boolean> {
  logger.warn('Health check failed, initiating automatic rollback', { service });
  
  return executeRollback({
    service,
    reason: 'Automatic rollback due to health check failure',
    skipHealthCheck: true, // Skip health check to avoid infinite loop
  });
}

function getBackendServiceUrl(): string {
  if (process.env.RAILWAY_BACKEND_URL) {
    return process.env.RAILWAY_BACKEND_URL;
  }

  try {
    const domain = execSync('railway domain --service backend', { encoding: 'utf-8' }).trim();
    if (domain) {
      return domain;
    }
  } catch {
    // Fall back to the known production URL if Railway CLI is unavailable.
  }

  return 'https://byebut-remix-production.up.railway.app';
}

export async function listRecentDeployments(): Promise<Array<{ sha: string; message: string; date: string }>> {
  try {
    const output = execSync('git log --oneline -10', { encoding: 'utf-8' });
    return output.split('\n').map(line => {
      const [sha, ...messageParts] = line.split(' ');
      return {
        sha: sha ?? '',
        message: messageParts.join(' '),
        date: new Date().toISOString(),
      };
    });
  } catch (error) {
    logger.error('Failed to list recent deployments');
    return [];
  }
}
