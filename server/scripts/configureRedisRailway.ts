/**
 * Configure Redis Addon on Railway
 * 
 * This script helps configure Redis for production use in Railway.
 * Redis is used for:
 * - Distributed rate limiting
 * - Caching
 * - Session management
 */

import { execSync } from 'child_process';
import { logger } from '../services/logger.js';

export async function configureRedisRailway() {
  try {
    logger.info('Configuring Redis addon on Railway...');
    
    // Check if Railway CLI is installed
    try {
      execSync('railway --version', { stdio: 'inherit' });
    } catch {
      logger.error('Railway CLI not found. Install it with: npm install -g @railway/cli');
      return false;
    }
    
    // Get current project
    const projectId = execSync('railway project', { encoding: 'utf-8' }).trim();
    logger.info(`Current project: ${projectId}`);
    
    // Add Redis addon
    logger.info('Adding Redis addon to project...');
    execSync('railway add redis', { stdio: 'inherit' });
    
    // Get Redis connection string
    logger.info('Getting Redis connection string...');
    const redisUrl = execSync('railway variables get REDIS_URL', { encoding: 'utf-8' }).trim();
    
    logger.info('Redis addon configured successfully');
    logger.info(`Redis URL: ${redisUrl.substring(0, 20)}...`);
    
    return true;
  } catch (error: any) {
    logger.error('Failed to configure Redis addon:', error.message);
    return false;
  }
}

// Alternative: Configure Upstash Redis (serverless, pay-per-request)
export async function configureUpstashRedis() {
  try {
    logger.info('Configuring Upstash Redis (serverless)...');
    
    // Upstash Redis can be configured via environment variables
    // REDIS_URL = "redis://default:PASSWORD@HOST:PORT"
    
    logger.info('To configure Upstash Redis:');
    logger.info('1. Create a free account at https://upstash.com');
    logger.info('2. Create a Redis database');
    logger.info('3. Copy the REST URL and Redis URL');
    logger.info('4. Add REDIS_URL to your Railway environment variables');
    logger.info('5. Add UPSTASH_REST_API_URL and UPSTASH_REST_API_TOKEN for REST API access');
    
    return true;
  } catch (error: any) {
    logger.error('Failed to configure Upstash Redis:', error.message);
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const provider = args[0] || 'railway';
  
  if (provider === 'railway') {
    const success = await configureRedisRailway();
    process.exit(success ? 0 : 1);
  } else if (provider === 'upstash') {
    const success = await configureUpstashRedis();
    process.exit(success ? 0 : 1);
  } else {
    logger.error('Invalid provider. Use: railway or upstash');
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}