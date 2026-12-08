/**
 * System Health Check Script
 *
 * Professional health check that verifies:
 * - Frontend server status
 * - Backend server status  
 * - Rust sidecar status
 * - Database connectivity
 * - Environment variables
 * - Build artifacts
 *
 * Usage:
 *   npm run health-check
 *   node --import tsx scripts/system-health-check.ts
 */

import http from 'http';
import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface HealthCheckResult {
  service: string;
  status: 'healthy' | 'unhealthy' | 'degraded';
  message: string;
  details?: any;
}

class SystemHealthCheck {
  private results: HealthCheckResult[] = [];
  private startTime: number = Date.now();

  async runAllChecks(): Promise<void> {
    console.log('🏥 Starting System Health Check...\n');

    // Check environment variables
    await this.checkEnvironmentVariables();

    // Check build artifacts
    await this.checkBuildArtifacts();

    // Check database connectivity
    await this.checkDatabase();

    // Check frontend server
    await this.checkFrontendServer();

    // Check backend server
    await this.checkBackendServer();

    // Check Rust sidecar
    await this.checkRustSidecar();

    // Print summary
    this.printSummary();
  }

  private async checkEnvironmentVariables(): Promise<void> {
    console.log('🔍 Checking environment variables...');

    const requiredVars = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'JWT_SECRET'];

    const missingVars: string[] = [];
    const presentVars: string[] = [];

    for (const varName of requiredVars) {
      if (process.env[varName]) {
        presentVars.push(varName);
      } else {
        missingVars.push(varName);
      }
    }

    if (missingVars.length === 0) {
      this.results.push({
        service: 'Environment Variables',
        status: 'healthy',
        message: `All ${requiredVars.length} required variables set`,
        details: { present: presentVars },
      });
      console.log('   ✅ All required environment variables set\n');
    } else {
      this.results.push({
        service: 'Environment Variables',
        status: 'unhealthy',
        message: `${missingVars.length} required variables missing`,
        details: { missing: missingVars, present: presentVars },
      });
      console.log(`   ❌ Missing variables: ${missingVars.join(', ')}\n`);
    }
  }

  private async checkBuildArtifacts(): Promise<void> {
    console.log('🔍 Checking build artifacts...');

    const checks = [
      { name: 'Frontend build', path: path.join(__dirname, '..', 'dist') },
      {
        name: 'Rust sidecar build',
        path: path.join(__dirname, '..', 'rust-sidecar', 'target', 'release'),
      },
    ];

    const missing: string[] = [];
    const present: string[] = [];

    for (const check of checks) {
      if (fs.existsSync(check.path)) {
        present.push(check.name);
      } else {
        missing.push(check.name);
      }
    }

    if (missing.length === 0) {
      this.results.push({
        service: 'Build Artifacts',
        status: 'healthy',
        message: 'All build artifacts present',
        details: { present },
      });
      console.log('   ✅ All build artifacts present\n');
    } else {
      this.results.push({
        service: 'Build Artifacts',
        status: 'degraded',
        message: `${missing.length} build artifacts missing`,
        details: { missing, present },
      });
      console.log(`   ⚠️  Missing: ${missing.join(', ')}\n`);
    }
  }

  private async checkDatabase(): Promise<void> {
    console.log('🔍 Checking database connectivity...');

    try {
      const databaseUrl = process.env.DATABASE_URL;
      if (!databaseUrl) {
        throw new Error('DATABASE_URL not set');
      }

      const pool = new Pool({
        connectionString: databaseUrl.replace('postgres://', 'postgresql://'),
        ssl:
          process.env.DB_SSL === 'false'
            ? false
            : {
                rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
              },
      });

      const result = await pool.query('SELECT NOW()');
      await pool.end();

      this.results.push({
        service: 'Database',
        status: 'healthy',
        message: 'Database connection successful',
        details: { timestamp: result.rows[0].now },
      });
      console.log('   ✅ Database connection successful\n');
    } catch (error) {
      this.results.push({
        service: 'Database',
        status: 'unhealthy',
        message: `Database connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
      console.log(`   ❌ Database connection failed\n`);
    }
  }

  private async checkFrontendServer(): Promise<void> {
    console.log('🔍 Checking frontend server (port 3100)...');

    try {
      const response = await this.httpGet('http://localhost:3100');

      if (response.statusCode === 200) {
        this.results.push({
          service: 'Frontend Server',
          status: 'healthy',
          message: 'Frontend server responding',
          details: { port: 3100, statusCode: response.statusCode },
        });
        console.log('   ✅ Frontend server responding\n');
      } else {
        this.results.push({
          service: 'Frontend Server',
          status: 'degraded',
          message: `Frontend server returned status ${response.statusCode}`,
          details: { port: 3100, statusCode: response.statusCode },
        });
        console.log(`   ⚠️  Frontend server returned status ${response.statusCode}\n`);
      }
    } catch (error) {
      this.results.push({
        service: 'Frontend Server',
        status: 'unhealthy',
        message: `Frontend server not responding: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
      console.log('   ❌ Frontend server not responding\n');
    }
  }

  private async checkBackendServer(): Promise<void> {
    console.log('🔍 Checking backend server (port 3001)...');

    try {
      const response = await this.httpGet('http://localhost:3001/api/health');

      if (response.statusCode === 200) {
        this.results.push({
          service: 'Backend Server',
          status: 'healthy',
          message: 'Backend server responding',
          details: { port: 3001, statusCode: response.statusCode },
        });
        console.log('   ✅ Backend server responding\n');
      } else {
        this.results.push({
          service: 'Backend Server',
          status: 'degraded',
          message: `Backend server returned status ${response.statusCode}`,
          details: { port: 3001, statusCode: response.statusCode },
        });
        console.log(`   ⚠️  Backend server returned status ${response.statusCode}\n`);
      }
    } catch (error) {
      this.results.push({
        service: 'Backend Server',
        status: 'unhealthy',
        message: `Backend server not responding: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
      console.log('   ❌ Backend server not responding\n');
    }
  }

  private async checkRustSidecar(): Promise<void> {
    console.log('🔍 Checking Rust sidecar (port 8080)...');

    try {
      const response = await this.httpGet('http://localhost:8080/api/health');

      if (response.statusCode === 200) {
        this.results.push({
          service: 'Rust Sidecar',
          status: 'healthy',
          message: 'Rust sidecar responding',
          details: { port: 8080, statusCode: response.statusCode },
        });
        console.log('   ✅ Rust sidecar responding\n');
      } else {
        this.results.push({
          service: 'Rust Sidecar',
          status: 'degraded',
          message: `Rust sidecar returned status ${response.statusCode}`,
          details: { port: 8080, statusCode: response.statusCode },
        });
        console.log(`   ⚠️  Rust sidecar returned status ${response.statusCode}\n`);
      }
    } catch (error) {
      this.results.push({
        service: 'Rust Sidecar',
        status: 'unhealthy',
        message: `Rust sidecar not responding: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
      console.log('   ❌ Rust sidecar not responding\n');
    }
  }

  private httpGet(url: string): Promise<{ statusCode: number }> {
    return new Promise((resolve, reject) => {
      const req = http.get(url, (res) => {
        resolve({ statusCode: res.statusCode || 0 });
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.setTimeout(5000, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });
    });
  }

  private printSummary(): void {
    const duration = Date.now() - this.startTime;

    console.log('\n' + '='.repeat(60));
    console.log('📊 HEALTH CHECK SUMMARY');
    console.log('='.repeat(60));
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log(`📋 Total checks: ${this.results.length}`);

    const healthy = this.results.filter((r) => r.status === 'healthy').length;
    const degraded = this.results.filter((r) => r.status === 'degraded').length;
    const unhealthy = this.results.filter((r) => r.status === 'unhealthy').length;

    console.log(`✅ Healthy: ${healthy}`);
    console.log(`⚠️  Degraded: ${degraded}`);
    console.log(`❌ Unhealthy: ${unhealthy}`);
    console.log('='.repeat(60));

    for (const result of this.results) {
      const icon = result.status === 'healthy' ? '✅' : result.status === 'degraded' ? '⚠️' : '❌';
      console.log(`${icon} ${result.service}: ${result.message}`);
    }

    console.log('='.repeat(60));

    if (unhealthy === 0 && degraded === 0) {
      console.log('🎉 All systems operational!\n');
      process.exit(0);
    } else if (unhealthy === 0) {
      console.log('⚠️  System operational with some degradations\n');
      process.exit(0);
    } else {
      console.log('🚨 System has critical issues that need attention\n');
      process.exit(1);
    }
  }
}

// Load environment variables
dotenv.config();

// Run health check
const healthCheck = new SystemHealthCheck();
healthCheck.runAllChecks().catch(console.error);
