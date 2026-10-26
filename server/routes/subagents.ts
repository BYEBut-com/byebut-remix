/**
 * Subagents Proxy Route
 *
 * Proxies requests to Rust subagents API through Express server.
 * This allows the frontend to call subagents without exposing the Rust sidecar directly.
 */

import * as express from 'express';
import axios, { AxiosError } from 'axios';

const router = express.Router();

const normalizeSidecarUrl = (value?: string): string | undefined => {
  if (!value || !value.trim()) return undefined;
  return value.trim().replace(/\/$/, '');
};

const SUBAGENT_SIDECAR_URLS = Array.from(
  new Set(
    [
      normalizeSidecarUrl(process.env.RUST_AUTONOMOUS_SIDECAR_URL),
      'http://127.0.0.1:8084',
      'http://localhost:8084',
    ].filter((value): value is string => Boolean(value))
  )
);

const getSubagentClient = () =>
  axios.create({
    timeout: 30000,
  });

async function proxySubagentRequest<T = any>(
  method: 'get' | 'post',
  path: string,
  body?: unknown
): Promise<{ status: number; data: T }> {
  const client = getSubagentClient();
  let lastError: unknown = null;

  for (const baseUrl of SUBAGENT_SIDECAR_URLS) {
    try {
      const response = await client.request<T>({
        method,
        url: `${baseUrl}${path}`,
        data: body,
      });
      return {
        status: response.status,
        data: response.data,
      };
    } catch (error) {
      lastError = error;
      const axiosError = error as AxiosError<T>;
      if (axiosError.response) {
        return {
          status: axiosError.response.status,
          data: axiosError.response.data,
        };
      }
    }
  }

  throw lastError ?? new Error('Failed to reach any configured subagent sidecar');
}

function respondSidecarUnavailable(res: express.Response, operation: string, error: unknown): void {
  console.error(`Subagent ${operation} error:`, error);
  res.status(502).json({
    success: false,
    error:
      error instanceof Error
        ? error.message
        : `Failed to ${operation} because the subagent sidecar is unavailable.`,
    error_code: 'SUBAGENT_SIDECAR_UNAVAILABLE',
  });
}

function respondNotImplemented(res: express.Response, message: string, errorCode: string): void {
  res.status(501).json({
    success: false,
    error: message,
    error_code: errorCode,
  });
}

/**
 * POST /api/v1/subagents/execute
 * Proxy to Rust subagent execution endpoint
 */
router.post('/execute', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'execute', error);
  }
});

/**
 * POST /api/v1/subagents/task
 * Legacy task-submission alias; the Rust execution endpoint currently returns 501.
 */
router.post('/task', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'submit task', error);
  }
});

/**
 * GET /api/v1/subagents/metrics
 * Execution metrics are unavailable until the Rust sidecar implements them.
 */
router.get('/metrics', (_req, res) => {
  respondNotImplemented(
    res,
    'Subagent execution metrics are not implemented by the Rust sidecar.',
    'SUBAGENT_METRICS_NOT_IMPLEMENTED'
  );
});

/**
 * GET /api/v1/subagents/list
 * Proxy to Rust subagent list endpoint
 */
router.get('/list', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/api/v1/autonomous/agents');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'list agents', error);
  }
});

/**
 * GET /api/v1/subagents/health
 * Proxy to Rust subagent health endpoint
 */
router.get('/health', async (req, res) => {
  try {
    const response = await proxySubagentRequest('get', '/health');
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'get health', error);
  }
});

/**
 * POST /api/v1/subagents/route
 * Legacy routing alias; the Rust execution endpoint currently returns 501.
 */
router.post('/route', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'route task', error);
  }
});

/**
 * POST /api/v1/subagents/executor/run-all-roadmaps
 * Legacy executor alias; the Rust execution endpoint currently returns 501.
 */
router.post('/executor/run-all-roadmaps', async (req, res) => {
  try {
    const response = await proxySubagentRequest('post', '/api/v1/autonomous/execute', req.body);
    res.status(response.status).json(response.data);
  } catch (error: unknown) {
    respondSidecarUnavailable(res, 'run roadmaps', error);
  }
});

/**
 * GET /api/v1/subagents/executor/metrics
 * Executor metrics are unavailable until the Rust sidecar implements them.
 */
router.get('/executor/metrics', (_req, res) => {
  respondNotImplemented(
    res,
    'Executor metrics are not implemented by the Rust sidecar.',
    'SUBAGENT_EXECUTOR_METRICS_NOT_IMPLEMENTED'
  );
});

/**
 * POST /api/v1/subagents/:taskId/cancel
 * Cancellation is unavailable because task execution is not implemented.
 */
router.post('/:taskId/cancel', (req, res) => {
  res.status(501).json({
    success: false,
    task_id: req.params.taskId,
    error: 'Autonomous task cancellation is not implemented.',
    error_code: 'AUTONOMOUS_CANCELLATION_NOT_IMPLEMENTED',
  });
});

/**
 * GET /api/v1/subagents/state
 * Task state is unavailable until task execution is implemented.
 */
router.get('/state', (_req, res) => {
  respondNotImplemented(
    res,
    'Autonomous task state is not implemented by the Rust sidecar.',
    'AUTONOMOUS_STATE_NOT_IMPLEMENTED'
  );
});

export default router;
