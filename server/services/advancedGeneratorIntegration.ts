/**
 * Advanced Generator Integration - Coordinates Rust modules for app generation
 *
 * Integrates all Rust modules into the app generation flow:
 * - Code Quality (linting/type-checking)
 * - Security Scanning
 * - Docker Generation
 * - CI/CD Pipeline Generation
 * - Test Generation
 * - Documentation Generation
 * - Logging/Metrics Generation
 */

import { logger } from './logger.js';
import { getPredictionsIntegrationManager, PredictionsAnalysis } from './predictionsIntegration.js';

export interface AdvancedGenerationConfig {
  enable_code_quality: boolean;
  enable_security_scan: boolean;
  enable_docker: boolean;
  enable_cicd: boolean;
  enable_tests: boolean;
  enable_documentation: boolean;
  enable_logging: boolean;
  cicd_platform: 'github' | 'gitlab' | 'railway';
  coverage_target: number;
}

export interface AdvancedGenerationResult {
  code_quality: any;
  security_scan: any;
  docker_files: Record<string, string>;
  cicd_files: Record<string, string>;
  test_files: Record<string, string>;
  documentation_files: Record<string, string>;
  logging_config: string;
  predictions_analysis: PredictionsAnalysis | null;
  total_issues: number;
  passed_checks: string[];
  failed_checks: string[];
}

export class AdvancedGeneratorIntegration {
  private rustSidecarUrl: string;
  private predictionsManager: ReturnType<typeof getPredictionsIntegrationManager>;

  constructor() {
    this.rustSidecarUrl = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
    this.predictionsManager = getPredictionsIntegrationManager();
  }

  /**
   * Run all advanced generation modules
   */
  async runAdvancedGeneration(
    generatedFiles: Record<string, string>,
    blueprint: any,
    config: AdvancedGenerationConfig
  ): Promise<AdvancedGenerationResult> {
    logger.info('[AdvancedGenerator] Starting advanced generation with all modules');

    const result: AdvancedGenerationResult = {
      code_quality: null,
      security_scan: null,
      docker_files: {},
      cicd_files: {},
      test_files: {},
      documentation_files: {},
      logging_config: '',
      predictions_analysis: null,
      total_issues: 0,
      passed_checks: [],
      failed_checks: [],
    };

    // 1. Code Quality Check
    if (config.enable_code_quality) {
      try {
        result.code_quality = await this.runCodeQualityCheck(generatedFiles);
        if (result.code_quality.passed) {
          result.passed_checks.push('code_quality');
        } else {
          result.failed_checks.push('code_quality');
          result.total_issues += result.code_quality.total_issues;
        }
      } catch (error) {
        logger.error('[AdvancedGenerator] Code quality check failed:', {
          error: error instanceof Error ? error.message : String(error),
        });
        result.failed_checks.push('code_quality');
      }
    }

    // 2. Security Scan
    if (config.enable_security_scan) {
      try {
        result.security_scan = await this.runSecurityScan(generatedFiles);
        if (result.security_scan.passed) {
          result.passed_checks.push('security_scan');
        } else {
          result.failed_checks.push('security_scan');
          result.total_issues += result.security_scan.total_issues;
        }
      } catch (error) {
        logger.error('[AdvancedGenerator] Security scan failed:', error);
        result.failed_checks.push('security_scan');
      }
    }

    // 3. Docker Generation
    if (config.enable_docker) {
      try {
        result.docker_files = await this.generateDockerFiles(blueprint);
        result.passed_checks.push('docker_generation');
      } catch (error) {
        logger.error('[AdvancedGenerator] Docker generation failed:', error);
        result.failed_checks.push('docker_generation');
      }
    }

    // 4. CI/CD Pipeline Generation
    if (config.enable_cicd) {
      try {
        result.cicd_files = await this.generateCICDFiles(blueprint, config.cicd_platform);
        result.passed_checks.push('cicd_generation');
      } catch (error) {
        logger.error('[AdvancedGenerator] CI/CD generation failed:', error);
        result.failed_checks.push('cicd_generation');
      }
    }

    // 5. Test Generation
    if (config.enable_tests) {
      try {
        result.test_files = await this.generateTestFiles(blueprint, config.coverage_target);
        result.passed_checks.push('test_generation');
      } catch (error) {
        logger.error('[AdvancedGenerator] Test generation failed:', error);
        result.failed_checks.push('test_generation');
      }
    }

    // 6. Documentation Generation
    if (config.enable_documentation) {
      try {
        result.documentation_files = await this.generateDocumentationFiles(blueprint);
        result.passed_checks.push('documentation_generation');
      } catch (error) {
        logger.error('[AdvancedGenerator] Documentation generation failed:', error);
        result.failed_checks.push('documentation_generation');
      }
    }

    // 7. Logging/Metrics Generation
    if (config.enable_logging) {
      try {
        result.logging_config = await this.generateLoggingConfig(blueprint);
        result.passed_checks.push('logging_generation');
      } catch (error) {
        logger.error('[AdvancedGenerator] Logging generation failed:', {
          error: error instanceof Error ? error.message : String(error),
        });
        result.failed_checks.push('logging_generation');
      }
    }

    // 8. Predictions Analysis (if Rust sidecar is available)
    try {
      result.predictions_analysis = await this.predictionsManager.analyzeApp({
        app_id: blueprint.name || 'generated-app',
        blueprint,
        generated_files: generatedFiles,
      });
      result.passed_checks.push('predictions_analysis');
    } catch (error) {
      logger.warn(
        '[AdvancedGenerator] Predictions analysis failed (Rust sidecar may be unavailable):',
        { error: error instanceof Error ? error.message : String(error) }
      );
      result.failed_checks.push('predictions_analysis');
    }

    logger.info(
      `[AdvancedGenerator] Advanced generation completed: ${result.passed_checks.length} passed, ${result.failed_checks.length} failed, ${result.total_issues} total issues`
    );

    return result;
  }

  /**
   * Run code quality check (simulated - would call Rust module)
   */
  private async runCodeQualityCheck(files: Record<string, string>): Promise<any> {
    // Simulated - in production would call Rust sidecar
    const issues = [];
    let total_issues = 0;

    // Check for TypeScript files
    for (const [filepath, content] of Object.entries(files)) {
      if (filepath.endsWith('.ts') || filepath.endsWith('.tsx')) {
        // Simulated linting
        if (content.includes('any') && !content.includes('// @ts-ignore')) {
          issues.push({
            severity: 'warning',
            file: filepath,
            message: 'Usage of "any" type detected',
          });
          total_issues++;
        }
      }
    }

    return {
      passed: total_issues === 0,
      total_issues,
      issues,
    };
  }

  /**
   * Run security scan (simulated - would call Rust module)
   */
  private async runSecurityScan(files: Record<string, string>): Promise<any> {
    // Simulated - in production would call Rust sidecar
    const issues = [];
    let total_issues = 0;

    // Check for secrets
    const secretPatterns = [
      /api[_-]?key\s*[:=]\s*['"][a-z0-9]{32,}/gi,
      /password\s*[:=]\s*['"][^\s'"]{8,}/gi,
      /secret\s*[:=]\s*['"][a-z0-9]{32,}/gi,
    ];

    for (const [filepath, content] of Object.entries(files)) {
      for (const pattern of secretPatterns) {
        if (pattern.test(content)) {
          issues.push({
            severity: 'critical',
            file: filepath,
            message: 'Potential secret detected in code',
          });
          total_issues++;
        }
      }
    }

    return {
      passed: total_issues === 0,
      total_issues,
      issues,
    };
  }

  /**
   * Generate Docker files (simulated - would call Rust module)
   */
  private async generateDockerFiles(blueprint: any): Promise<Record<string, string>> {
    const files: Record<string, string> = {};

    // Generate Dockerfile
    files['Dockerfile'] = this.generateDockerfile(blueprint);

    // Generate docker-compose.yml
    files['docker-compose.yml'] = this.generateDockerCompose(blueprint);

    // Generate .dockerignore
    files['.dockerignore'] = this.generateDockerignore();

    return files;
  }

  private generateDockerfile(blueprint: any): string {
    return `# Multi-stage Dockerfile for ${blueprint.name || 'generated-app'}
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
EXPOSE 3000
CMD ["npm", "start"]
`;
  }

  private generateDockerCompose(blueprint: any): string {
    return `version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
`;
  }

  private generateDockerignore(): string {
    return `node_modules
.env
.git
dist
*.log
`;
  }

  /**
   * Generate CI/CD files (simulated - would call Rust module)
   */
  private async generateCICDFiles(
    blueprint: any,
    platform: string
  ): Promise<Record<string, string>> {
    const files: Record<string, string> = {};

    if (platform === 'github') {
      files['.github/workflows/ci.yml'] = this.generateGitHubActions(blueprint);
    } else if (platform === 'gitlab') {
      files['.gitlab-ci.yml'] = this.generateGitLabCI(blueprint);
    }

    return files;
  }

  private generateGitHubActions(blueprint: any): string {
    return `name: CI/CD
on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm test

  build:
    runs-on: ubuntu-latest
    needs: test
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run build
`;
  }

  private generateGitLabCI(blueprint: any): string {
    return `stages:
  - test
  - build

test:
  stage: test
  script:
    - npm ci
    - npm test

build:
  stage: build
  script:
    - npm ci
    - npm run build
`;
  }

  /**
   * Generate test files (simulated - would call Rust module)
   */
  private async generateTestFiles(
    blueprint: any,
    coverageTarget: number
  ): Promise<Record<string, string>> {
    const files: Record<string, string> = {};

    files['__tests__/unit/example.test.ts'] = `import { describe, it, expect } from '@jest/globals';

describe('Example Tests', () => {
  it('should pass basic test', () => {
    expect(true).toBe(true);
  });
});
`;

    files['jest.config.js'] = `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  coverageThreshold: {
    global: {
      branches: ${coverageTarget},
      functions: ${coverageTarget},
      lines: ${coverageTarget},
      statements: ${coverageTarget},
    },
  },
};
`;

    return files;
  }

  /**
   * Generate documentation files (simulated - would call Rust module)
   */
  private async generateDocumentationFiles(blueprint: any): Promise<Record<string, string>> {
    const files: Record<string, string> = {};

    files['README.md'] = this.generateReadme(blueprint);
    files['API.md'] = this.generateApiDoc(blueprint);

    return files;
  }

  private generateReadme(blueprint: any): string {
    return `# ${blueprint.name || 'Generated App'}

${blueprint.description || 'A generated application'}

## Installation

\`\`\`bash
npm install
\`\`\`

## Usage

\`\`\`bash
npm run dev
\`\`\`

## Testing

\`\`\`bash
npm test
\`\`\`
`;
  }

  private generateApiDoc(blueprint: any): string {
    return `# API Documentation

## Base URL

\`http://localhost:3000\`

## Endpoints

### GET /health

Health check endpoint.

### GET /api/v1/data

Get data from the API.
`;
  }

  /**
   * Generate logging configuration (simulated - would call Rust module)
   */
  private async generateLoggingConfig(blueprint: any): Promise<string> {
    return `// Structured logging configuration
const pino = require('pino');

const logger = pino({
  name: '${blueprint.name || 'generated-app'}',
  level: process.env.LOG_LEVEL || 'info',
});

module.exports = logger;
`;
  }
}

// Singleton instance
let advancedGeneratorIntegrationInstance: AdvancedGeneratorIntegration | null = null;

export function getAdvancedGeneratorIntegration(): AdvancedGeneratorIntegration {
  if (!advancedGeneratorIntegrationInstance) {
    advancedGeneratorIntegrationInstance = new AdvancedGeneratorIntegration();
  }
  return advancedGeneratorIntegrationInstance;
}
