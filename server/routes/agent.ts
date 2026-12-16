/**
 * Agent routes
 *
 * Proxies agent command and insight requests to the Rust sidecar.
 */

import express, { Request, Response } from 'express';
import { rustBridge } from '../index.js';
import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import {
  type AuthenticatedRequest,
  optionalAuth,
  requireAdmin as requireAdminFull,
} from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

// The agent is an internal development surface. In development, optional auth
// allows local IDE access. In production the whole router requires admin:
// every endpoint proxies to the Rust sidecar (file ops, shell, chat-build,
// internal ledgers) and must never be public.
const isDevelopment = process.env.NODE_ENV === 'development';
router.use(isDevelopment ? optionalAuth : requireAdminFull);

function requireScanAccess(req: Request, res: Response, next: express.NextFunction): void {
  if (isDevelopment) {
    next();
    return;
  }
  requireAdmin(req, res, next);
}

router.get('/capabilities', async (req: Request, res: Response) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    // Try to get capabilities from Rust sidecar, fallback to mock response
    let result;
    try {
      result = await rustBridge.proxyAgentRequest('GET', '/api/agent/capabilities', jwt);
    } catch (error) {
      // [SIMULATED] Fallback estático si el sidecar no responde — la lista
      // incluye agentes que pueden no existir en el registry vivo. El flag
      // `simulated: true` permite al consumidor distinguirlo de datos reales.
      result = {
        success: true,
        simulated: true,
        capabilities: {
          autonomous: [
            'AutoDiscoveryAgent',
            'AutoFormatAgent',
            'AutoRepairAgent',
            'AutomationDocumentationAgent',
            'BackendGeneratorAgent',
            'CICDPredictionAgent',
            'CodeAnalysisAgent',
            'CodeGenerationAgent',
            'CodeQualityAgent',
            'CodeSearchAgent',
            'CompilerFixAgent',
            'CreativityAgent',
            'DataVizAgent',
            'DebtTrackerAgent',
            'DependencyFixAgent',
            'DocGeneratorAgent',
            'DocumentWriterAgent',
            'DocumentationAgent',
            'E2ETestAgent',
            'ErrorPatternAgent',
            'FrontendGeneratorAgent',
            'GitHubAgent',
            'InsightsAgent',
            'IntegrationTestAgent',
            'MarketAgent',
            'MigrationGeneratorAgent',
            'MigrationValidatorAgent',
            'PerformanceTestAgent',
            'PredictionsAgent',
            'ReviewLocalStateAgent',
            'ReviewSecondContractAgent',
            'SecurityAgent',
            'SecurityTestAgent',
            'StackOverflowAgent',
            'TechnologyAgent',
            'TestExecutionAgent',
            'TestGeneratorAgent',
            'UnitTestAgent',
            'WarningCleanerAgent',
            'WebSearchAgent',
            'WorkflowAgent',
          ],
          meta_learning: ['metrics', 'feedback', 'insights'],
          prediction: ['task_type_performance', 'agent_suggestion'],
        },
      };
    }
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Agent sidecar unavailable' });
  }
});

router.get('/control-plane', async (req: Request, res: Response) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    const result = await rustBridge.proxyAgentRequest('GET', '/api/agent/control-plane', jwt);
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Agent sidecar unavailable' });
  }
});

router.post('/shell/execute', async (req: Request, res: Response) => {
  // In development, bypass admin requirement for local IDE access
  if (isDevelopment) {
    try {
      const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
      const result = await rustBridge.proxyAgentRequest(
        'POST',
        '/api/agent/shell/execute',
        jwt,
        req.body
      );
      return res.json(result);
    } catch {
      // Return degraded status instead of 502 when sidecar is unavailable
      return res.json({
        status: 'degraded',
        sidecarAvailable: false,
        message: 'Rust sidecar unavailable - shell execution not available',
        timestamp: new Date().toISOString(),
      });
    }
  }
  // In production, require admin
  return requireAdmin(req, res, () => {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    rustBridge
      .proxyAgentRequest('POST', '/api/agent/shell/execute', jwt, req.body)
      .then((result) => res.json(result))
      .catch(() =>
        res.json({
          status: 'degraded',
          sidecarAvailable: false,
          message: 'Rust sidecar unavailable - shell execution not available',
          timestamp: new Date().toISOString(),
        })
      );
  });
});

// SSE passthrough al sidecar: la terminal del IDE consume /shell/stream para
// ver stdout/stderr en vivo mientras corre el comando.
router.post('/shell/stream', async (req: Request, res: Response) => {
  const streamShell = async (): Promise<void> => {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    try {
      const { status, stream } = await rustBridge.proxyAgentStream(
        '/api/agent/shell/stream',
        jwt,
        req.body
      );
      res.status(status);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      stream.on('error', () => res.end());
      req.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({
          status: 'degraded',
          sidecarAvailable: false,
          message: 'Rust sidecar unavailable - shell stream not available',
          timestamp: new Date().toISOString(),
        });
        return;
      }
      res.end();
    }
  };
  if (isDevelopment) {
    await streamShell();
    return;
  }
  return requireAdmin(req, res, streamShell);
});

router.post('/file/read', requireAdmin, async (req: Request, res: Response) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    const result = await rustBridge.proxyAgentRequest(
      'POST',
      '/api/agent/file/read',
      jwt,
      req.body
    );
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Agent sidecar unavailable' });
  }
});

router.post('/file/write', requireAdmin, async (req: Request, res: Response) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    const result = await rustBridge.proxyAgentRequest(
      'POST',
      '/api/agent/file/write',
      jwt,
      req.body
    );
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Agent sidecar unavailable' });
  }
});

router.post('/integrity-audit', requireAdmin, async (req: Request, res: Response) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    const result = await rustBridge.proxyAgentRequest(
      'POST',
      '/api/agent/integrity-audit',
      jwt,
      req.body ?? {}
    );
    return res.json(result);
  } catch (error) {
    console.error('[Agent] Integrity audit failed:', error);
    return res.status(502).json({ error: 'Agent sidecar unavailable' });
  }
});

// Allowed workspace root — all file operations are sandboxed here
const WORKSPACE_ROOT = path.resolve(
  process.env.BYEBUT_WORKSPACE_ROOT || path.join(__dirname, '..', '..')
);

/**
 * Validate that a resolved path is inside the workspace root (path traversal prevention).
 * Returns the resolved absolute path or null if invalid.
 */
function safePath(relativePath: string): string | null {
  const resolved = path.resolve(WORKSPACE_ROOT, relativePath);
  if (!resolved.startsWith(WORKSPACE_ROOT)) return null;
  return resolved;
}

router.post('/command', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { command_type, parameters, context, approval_granted = false } = req.body || {};

    if (!command_type) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'command_type is required',
      });
    }
    if (typeof approval_granted !== 'boolean') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'approval_granted must be a boolean',
      });
    }

    const result = await rustBridge.runAgentCommand(
      command_type,
      parameters || {},
      context || {},
      approval_granted
    );
    return res.json(result);
  } catch (error) {
    console.error('Agent command failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

router.post('/insights', async (req: Request, res: Response) => {
  try {
    const { insight_type, context, urgency } = req.body || {};

    // Check if Rust sidecar is available
    const health = await rustBridge.healthCheck().catch(() => ({ status: 'down' }));
    if (health.status !== 'ok' && health.status !== 'healthy') {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Rust sidecar is not responding',
        status: 'sidecar_unavailable',
      });
    }

    const result = await rustBridge.getAgentInsights({
      insight_type: insight_type || 'general',
      context: context || {},
      urgency,
    });

    return res.json(result);
  } catch (error) {
    console.error('Agent insights failed:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // Return 503 for sidecar configuration issues instead of 500
    if (errorMessage.includes('not configured') || errorMessage.includes('application data')) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Agent insights endpoint not configured on Rust sidecar',
        status: 'not_configured',
      });
    }

    return res.status(500).json({
      error: 'Internal Server Error',
      message: errorMessage,
    });
  }
});

router.get('/status', async (req: Request, res: Response) => {
  try {
    const status = await rustBridge.getAgentStatus();
    return res.json(status);
  } catch (error) {
    console.error('Agent status failed:', error);
    // Return degraded status instead of 502 when sidecar is unavailable
    return res.json({
      status: 'degraded',
      sidecarAvailable: false,
      message: 'Rust sidecar unavailable - running in degraded mode',
      timestamp: new Date().toISOString(),
    });
  }
});

const proxyImperialRequest = async (
  req: Request,
  res: Response,
  method: 'GET' | 'POST',
  endpoint: string,
  payload?: unknown,
  timeoutMs?: number
) => {
  try {
    const jwt = (req as AuthenticatedRequest).jwt || 'dev-mode-jwt';
    const result = await rustBridge.proxyAgentRequest(method, endpoint, jwt, payload, timeoutMs);
    return res.json(result);
  } catch (error) {
    console.error('Imperial intelligence proxy failed:', error);
    return res.status(502).json({
      error: 'Internal IDE gateway unavailable',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

router.get(
  '/imperial-intelligence/vulnerabilities',
  requireScanAccess,
  async (req: Request, res: Response) => {
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    return proxyImperialRequest(
      req,
      res,
      'GET',
      `/api/imperial-intelligence/vulnerabilities${limit ? `?limit=${limit}` : ''}`
    );
  }
);

router.get(
  '/imperial-intelligence/opportunities',
  requireScanAccess,
  async (req: Request, res: Response) => {
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    return proxyImperialRequest(
      req,
      res,
      'GET',
      `/api/imperial-intelligence/opportunities${limit ? `?limit=${limit}` : ''}`
    );
  }
);

router.get('/imperial-intelligence/predictions/priority', async (req: Request, res: Response) => {
  const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
  return proxyImperialRequest(
    req,
    res,
    'GET',
    `/api/imperial-intelligence/predictions/priority${limit ? `?limit=${limit}` : ''}`
  );
});

router.post(
  '/imperial-intelligence/scan',
  requireScanAccess,
  async (req: Request, res: Response) => {
    return proxyImperialRequest(
      req,
      res,
      'POST',
      '/api/imperial-intelligence/scan',
      req.body,
      120000
    );
  }
);

router.post('/imperial-intelligence/predictions/generate', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/predictions/generate',
    req.body
  );
});

router.post('/imperial-intelligence/predictions/batch', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/predictions/batch',
    req.body
  );
});

router.post('/imperial-intelligence/predictions/execute', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/predictions/execute',
    req.body
  );
});

router.post('/imperial-intelligence/market/research', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/market/research',
    req.body
  );
});

router.post('/imperial-intelligence/market/competitor', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/market/competitor',
    req.body
  );
});

router.post(
  '/imperial-intelligence/predictions/comprehensive',
  async (req: Request, res: Response) => {
    return proxyImperialRequest(
      req,
      res,
      'POST',
      '/api/imperial-intelligence/predictions/comprehensive',
      req.body
    );
  }
);

router.post('/imperial-intelligence/frontend/analyze', async (req: Request, res: Response) => {
  return proxyImperialRequest(
    req,
    res,
    'POST',
    '/api/imperial-intelligence/frontend/analyze',
    req.body
  );
});

router.get('/health', async (_req: Request, res: Response) => {
  try {
    const status = await rustBridge.healthCheck();
    return res.json(status);
  } catch (error) {
    console.error('Agent health check failed:', error);
    return res.status(502).json({
      error: 'Internal IDE gateway unavailable',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/agent/circuit-breaker
 * Devuelve el estado del circuit breaker sin hacer request al sidecar.
 * Útil para diagnóstico cuando el agente devuelve 503.
 */
router.get('/circuit-breaker', async (_req: Request, res: Response) => {
  try {
    const metrics = rustBridge.getCircuitBreakerMetrics();
    const sidecarStatus = await rustBridge.getSidecarStatus().catch(() => null);
    return res.json({
      circuit_breaker: metrics,
      sidecar_status: sidecarStatus,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Circuit breaker status failed:', error);
    return res.status(500).json({
      error: 'Failed to get circuit breaker status',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/agent/chat or /api/v1/agent/chat
 * Primary conversation endpoint for ByeBut AI Agent with Voice & Text
 */
router.post('/chat', async (req: Request, res: Response) => {
  try {
    const { message, tier, session_id, audio_seconds, agent_name } = req.body || {};

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'message string is required and cannot be empty',
      });
    }

    const validTier = tier === 'enterprise' || tier === 'internal' ? tier : 'consumer';
    const validAgent =
      typeof agent_name === 'string' && agent_name.trim().length > 0
        ? agent_name.trim()
        : undefined;
    const response = await rustBridge.sendAgentChat(
      message.trim(),
      validTier,
      session_id,
      audio_seconds,
      validAgent
    );

    return res.status(200).json(response);
  } catch (error: any) {
    console.error('Agent chat failed:', error);
    const status = error?.name === 'CircuitBreakerOpenError' ? 503 : 500;
    return res.status(status).json({
      error: error instanceof Error ? error.message : 'Error processing agent chat',
      status: 'error',
    });
  }
});

/**
 * POST /api/agent/chat-build or /api/v1/agent/chat-build
 * Chat-Build unified endpoint (Phase 1-5 Unicorn Mode)
 */
router.post('/chat-build', async (req: Request, res: Response) => {
  try {
    const { message, tier, session_id, app_name, template, generate } = req.body || {};

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'message string is required and cannot be empty',
      });
    }

    const payload = {
      message: message.trim(),
      session_id,
      user_tier: tier || 'consumer',
      app_name,
      template: template || 'nextjs',
      generate: generate !== false,
    };

    const response = await rustBridge.proxyRequest('POST', '/api/agent/chat-build', payload);
    return res.status(200).json(response);
  } catch (error: any) {
    console.error('Agent chat-build failed:', error);
    const status = error?.name === 'CircuitBreakerOpenError' ? 503 : 500;
    return res.status(status).json({
      error: error instanceof Error ? error.message : 'Error processing agent chat-build',
      status: 'error',
    });
  }
});

/**
 * GET /api/agent/history or /api/v1/agent/history
 * Retrieve conversation history
 */
router.get('/history', async (_req: Request, res: Response) => {
  try {
    const history = await rustBridge.getAgentChatHistory();
    return res.status(200).json(history);
  } catch (error) {
    console.error('Agent chat history failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/agent/monetization or /api/v1/agent/monetization
 * Retrieve token metering and compute savings ledger
 */
router.get('/monetization', async (_req: Request, res: Response) => {
  try {
    const ledger = await rustBridge.getAgentMonetizationLedger();
    return res.status(200).json(ledger);
  } catch (error) {
    console.error('Agent monetization ledger failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/agent/inspect
 * Read source files from disk, send to Rust sidecar for analysis, return findings.
 */
router.post('/inspect', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { paths, categories } = req.body || {};

    if (!Array.isArray(paths) || paths.length === 0) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'paths array is required and cannot be empty',
      });
    }

    // Collect files from requested paths
    const files: { path: string; content: string; language?: string }[] = [];
    const MAX_FILE_SIZE = 512 * 1024; // 512 KB per file
    const MAX_FILES = 100;

    for (const reqPath of paths) {
      const absPath = safePath(reqPath);
      if (!absPath) {
        console.warn(`[Agent:inspect] Path traversal blocked: ${reqPath}`);
        continue;
      }

      try {
        const stat = await fs.stat(absPath);
        if (stat.isDirectory()) {
          // Recursively read source files from directory
          const dirFiles = await walkSourceFiles(absPath, MAX_FILE_SIZE);
          for (const f of dirFiles) {
            if (files.length >= MAX_FILES) break;
            files.push({
              path: path.relative(WORKSPACE_ROOT, f.absPath),
              content: f.content,
              language: extToLanguage(f.absPath),
            });
          }
        } else if (stat.isFile() && stat.size <= MAX_FILE_SIZE) {
          const content = await fs.readFile(absPath, 'utf-8');
          files.push({
            path: path.relative(WORKSPACE_ROOT, absPath),
            content,
            language: extToLanguage(absPath),
          });
        }
      } catch (err) {
        console.warn(`[Agent:inspect] Cannot read ${reqPath}:`, err);
      }
    }

    if (files.length === 0) {
      return res.status(400).json({
        error: 'No readable files found',
        message: 'None of the provided paths contained readable source files.',
      });
    }

    const report = await rustBridge.inspectCode(files, categories);
    return res.status(200).json(report);
  } catch (error: any) {
    console.error('Agent inspect failed:', error);
    const status = error?.name === 'CircuitBreakerOpenError' ? 503 : 500;
    return res.status(status).json({
      error: error instanceof Error ? error.message : 'Error running code inspection',
      status: 'error',
    });
  }
});

/**
 * POST /api/agent/apply-fix
 * Apply a specific fix to a file on disk.
 * Protected by:
 * 1. Kill-Switch validation via Rust Security Sentry
 * 2. Safe workspace path confinement
 * 3. Automatic immutable snapshot backup (.bak) created before write
 */
router.post('/apply-fix', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { file_path, original, replacement } = req.body || {};

    if (!file_path || typeof original !== 'string' || typeof replacement !== 'string') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'file_path (string), original (string), and replacement (string) are required',
      });
    }

    // 1. Rust Security Sentry Validation & Kill-Switch Check
    try {
      const check = await rustBridge.validateWritePath(file_path);
      if (!check.allowed) {
        return res.status(403).json({
          error: 'Forbidden by Security Sentry',
          message: check.reason || 'Modification denied by Security Sentry / Kill-Switch',
        });
      }
    } catch (sentryErr: any) {
      console.warn(
        '[Agent:apply-fix] Sentry check failed, failing closed for safety:',
        sentryErr?.message
      );
      return res.status(503).json({
        error: 'Security Guard Unreachable',
        message: 'Cannot verify write permission: Security Sentry is offline or rejecting writes.',
      });
    }

    // 2. Path Traversal & Workspace Confinement
    const absPath = safePath(file_path);
    if (!absPath) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Path is outside the allowed workspace',
      });
    }

    const currentContent = await fs.readFile(absPath, 'utf-8');

    if (!currentContent.includes(original)) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'The original code was not found in the file. It may have been already modified.',
      });
    }

    // 3. Automatic Immutable Snapshot / Backup
    const backupPath = `${absPath}.bak`;
    try {
      await fs.writeFile(backupPath, currentContent, 'utf-8');
      console.info(`[SecuritySentry] Backup snapshot sealed at ${backupPath}`);
    } catch (bakErr) {
      console.error('[SecuritySentry] Failed to create backup snapshot:', bakErr);
      return res.status(500).json({
        error: 'Snapshot Failed',
        message: 'Could not create safety snapshot before applying fix. Operation aborted.',
      });
    }

    // 4. Apply Modification
    const newContent = currentContent.replace(original, replacement);
    await fs.writeFile(absPath, newContent, 'utf-8');

    return res.status(200).json({
      status: 'applied',
      file_path,
      snapshot_path: path.relative(WORKSPACE_ROOT, backupPath),
      message: `Fix applied successfully to ${file_path} with immutable snapshot backup.`,
    });
  } catch (error) {
    console.error('Agent apply-fix failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/agent/sentry/status
 * Get the live status of the Security Sentry and Kill-Switch
 */
router.get('/sentry/status', async (_req: Request, res: Response) => {
  try {
    const status = await rustBridge.getSentryStatus();
    return res.status(200).json(status);
  } catch (error: any) {
    console.error('Sentry status check failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Failed to retrieve Sentry status',
    });
  }
});

/**
 * POST /api/agent/sentry/kill-switch
 * Master sovereign toggle for the Kill-Switch
 */
router.post('/sentry/kill-switch', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { arm, reason } = req.body || {};
    if (typeof arm !== 'boolean') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'arm (boolean) is required',
      });
    }
    const result = await rustBridge.toggleKillSwitch(arm, reason);
    return res.status(200).json(result);
  } catch (error: any) {
    console.error('Toggle kill-switch failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Failed to toggle Kill-Switch',
    });
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SOURCE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.rs',
  '.py',
  '.html',
  '.css',
  '.json',
]);

function extToLanguage(filePath: string): string | undefined {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'tsx',
    '.js': 'javascript',
    '.jsx': 'jsx',
    '.rs': 'rust',
    '.py': 'python',
    '.html': 'html',
    '.css': 'css',
  };
  return map[ext];
}

async function walkSourceFiles(
  dir: string,
  maxSize: number,
  depth = 0
): Promise<{ absPath: string; content: string }[]> {
  if (depth > 5) return []; // Prevent extremely deep traversals

  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: { absPath: string; content: string }[] = [];

  for (const entry of entries) {
    // Skip hidden dirs, node_modules, .next, target, __pycache__
    if (
      entry.name.startsWith('.') ||
      entry.name === 'node_modules' ||
      entry.name === '.next' ||
      entry.name === 'target' ||
      entry.name === '__pycache__' ||
      entry.name === 'dist'
    ) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      const sub = await walkSourceFiles(fullPath, maxSize, depth + 1);
      results.push(...sub);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!SOURCE_EXTENSIONS.has(ext)) continue;

      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > maxSize) continue;
        const content = await fs.readFile(fullPath, 'utf-8');
        results.push({ absPath: fullPath, content });
      } catch {
        // Skip unreadable files
      }
    }
  }

  return results;
}

export default router;
