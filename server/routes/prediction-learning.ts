/**
 * Prediction Learning Routes - Multi-Domain API
 * Endpoints for prediction learning with domain-specific metrics
 *
 * Bridges to Rust Sidecar Prediction Learning Engine
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import logger from '../services/logger.js';
import { requestPredictionSidecar } from '../services/predictionSidecar.js';

const router = Router();

router.use(requireAuth);

// ============ FEEDBACK ENDPOINTS ============

/**
 * POST /api/v1/predictions/feedback
 * Register prediction execution feedback (with domain support)
 */
router.post('/feedback', async (req: Request, res: Response) => {
  try {
    const {
      prediction_id,
      domain,
      predicted_impact,
      actual_impact,
      predicted_cost,
      actual_cost,
      predicted_time_hours,
      actual_time_hours,
      confidence_pct,
      was_successful,
      context,
    } = req.body;

    if (!prediction_id || !predicted_impact || !actual_impact) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/feedback',
      {
        prediction_id,
        domain,
        predicted_impact,
        actual_impact,
        predicted_cost,
        actual_cost,
        predicted_time_hours,
        actual_time_hours,
        confidence_pct,
        was_successful,
        context,
      },
      1500
    );

    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Feedback error:', error);
    res.status(500).json({ error: 'Failed to register feedback' });
  }
});

// ============ METRICS ENDPOINTS ============

/**
 * GET /api/v1/predictions/metrics
 * Get global accuracy metrics (average across all domains)
 */
router.get('/metrics', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/metrics',
      undefined,
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Metrics error:', error);
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

/**
 * GET /api/v1/predictions/metrics/domain/:domain
 * Get accuracy metrics for a specific domain
 */
router.get('/metrics/domain/:domain', async (req: Request, res: Response) => {
  try {
    const rawDomain = req.params.domain;
    const domain = Array.isArray(rawDomain) ? rawDomain[0] : rawDomain;

    if (!domain) {
      return res.status(400).json({ error: 'Domain is required' });
    }

    const data = await requestPredictionSidecar(
      'get',
      `/api/v1/predictions/metrics/domain/${encodeURIComponent(domain)}`,
      undefined,
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Domain metrics error:', error);
    res.status(500).json({ error: 'Failed to get domain metrics' });
  }
});

/**
 * GET /api/v1/predictions/metrics/all-domains
 * Get accuracy metrics for all domains
 */
router.get('/metrics/all-domains', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/metrics/all-domains',
      undefined,
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] All domains metrics error:', error);
    res.status(500).json({ error: 'Failed to get all domain metrics' });
  }
});

// ============ TUNING ENDPOINTS ============

/**
 * POST /api/v1/predictions/tune
 * Auto-tune prediction thresholds
 */
router.post('/tune', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/tune',
      undefined,
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Auto-tune error:', error);
    res.status(500).json({ error: 'Failed to auto-tune' });
  }
});

// ============ DIANA (Debt Intelligence & Automated Remediation) ============

/**
 * POST /api/v1/predictions/diana/scan
 * Analyze codebase technical debt with AST & semantic pattern matching
 */
router.post('/diana/scan', async (req: Request, res: Response) => {
  try {
    const { target_path, code, file_path } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/diana/scan',
      { target_path, code, file_path },
      5000
    );
    res.json(data);
  } catch (error) {
    logger.error('[DIANA] Scan error:', error);
    res.status(500).json({ error: 'Failed to execute DIANA scan' });
  }
});

/**
 * POST /api/v1/predictions/diana/remediate
 * Generate automated remediation patch for technical debt
 */
router.post('/diana/remediate', async (req: Request, res: Response) => {
  try {
    const { file_path, line_number, line_content, message, language } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/diana/remediate',
      { file_path, line_number, line_content, message, language },
      3000
    );
    res.json(data);
  } catch (error) {
    logger.error('[DIANA] Remediate error:', error);
    res.status(500).json({ error: 'Failed to generate DIANA patch' });
  }
});

/**
 * GET /api/v1/predictions/diana/metrics
 * Get DIANA technical debt metrics & velocity
 */
router.get('/diana/metrics', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/diana/metrics',
      undefined,
      5000
    );
    res.json(data);
  } catch (error) {
    logger.error('[DIANA] Metrics error:', error);
    res.status(500).json({ error: 'Failed to retrieve DIANA metrics' });
  }
});

// ============ SPARK (Performance & Auto-Recovery) ============

/**
 * POST /api/v1/predictions/spark/analyze
 * Assess memory leaks, predictive allocation & performance patterns
 */
router.post('/spark/analyze', async (req: Request, res: Response) => {
  try {
    const { resident_bytes, total_limit_bytes, code_snippet, file_path } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/spark/analyze',
      { resident_bytes, total_limit_bytes, code_snippet, file_path },
      3000
    );
    res.json(data);
  } catch (error) {
    logger.error('[SPARK] Analysis error:', error);
    res.status(500).json({ error: 'Failed to execute SPARK performance analysis' });
  }
});

/**
 * GET /api/v1/predictions/spark/health
 * Get circuit breaker state & auto-recovery status
 */
router.get('/spark/health', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/spark/health',
      undefined,
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[SPARK] Health error:', error);
    res.status(500).json({ error: 'Failed to get SPARK health status' });
  }
});

// ============ OMNI-TEST (Intelligent Testing Framework) ============

/**
 * POST /api/v1/predictions/omni-test/evaluate
 * Evaluates impact, synthesizes tests, and schedules parallel batches
 */
router.post('/omni-test/evaluate', async (req: Request, res: Response) => {
  try {
    const { modified_files, file_path, code_content } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/omni-test/evaluate',
      { modified_files: modified_files || [], file_path, code_content },
      5000
    );
    res.json(data);
  } catch (error) {
    logger.error('[OMNI-TEST] Evaluation error:', error);
    res.status(500).json({ error: 'Failed to evaluate test changes with OMNI-TEST' });
  }
});

/**
 * GET /api/v1/predictions/omni-test/flaky
 * Returns detected flaky tests and quarantine recommendations
 */
router.get('/omni-test/flaky', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/omni-test/flaky',
      undefined,
      2000
    );
    res.json(data);
  } catch (error) {
    logger.error('[OMNI-TEST] Flaky fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch flaky test analysis' });
  }
});

// ============ NEXUS (Autonomous Agent Mesh Network) ============

/**
 * POST /api/v1/predictions/nexus/route
 * Dynamically routes task across the P2P agent mesh
 */
router.post('/nexus/route', async (req: Request, res: Response) => {
  try {
    const { task_id, required_capability } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/nexus/route',
      { task_id, required_capability },
      3000
    );
    res.json(data);
  } catch (error) {
    logger.error('[NEXUS] Routing error:', error);
    res.status(500).json({ error: 'Failed to route task in NEXUS agent mesh' });
  }
});

/**
 * GET /api/v1/predictions/nexus/mesh
 * Audits mesh health, CRDT state, load balance, and deadlocks
 */
router.get('/nexus/mesh', async (req: Request, res: Response) => {
  try {
    const data = await requestPredictionSidecar(
      'get',
      '/api/v1/predictions/nexus/mesh',
      undefined,
      3000
    );
    res.json(data);
  } catch (error) {
    logger.error('[NEXUS] Mesh audit error:', error);
    res.status(500).json({ error: 'Failed to audit NEXUS agent mesh' });
  }
});

// ============ CHRONOS (Build & Dependency Orchestration) ============

/**
 * POST /api/v1/predictions/chronos/orchestrate
 * Resolves dependencies, builds parallel stages, and creates BICC cache manifests
 */
router.post('/chronos/orchestrate', async (req: Request, res: Response) => {
  try {
    const { manifest_deps, crates, dag_deps } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/chronos/orchestrate',
      {
        manifest_deps: manifest_deps || [],
        crates: crates || [],
        dag_deps: dag_deps || {},
      },
      5000
    );
    res.json(data);
  } catch (error) {
    logger.error('[CHRONOS] Orchestrate error:', error);
    res.status(500).json({ error: 'Failed to orchestrate build with CHRONOS' });
  }
});

/**
 * POST /api/v1/predictions/chronos/conflicts
 * Evaluates semantic version conflicts between dependencies
 */
router.post('/chronos/conflicts', async (req: Request, res: Response) => {
  try {
    const { package_name, existing_version, incoming_version } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/chronos/conflicts',
      { package_name, existing_version, incoming_version },
      2000
    );
    res.json(data);
  } catch (error) {
    logger.error('[CHRONOS] Conflict analysis error:', error);
    res.status(500).json({ error: 'Failed to evaluate dependency conflicts' });
  }
});

// ============ GUARDIAN (Security & Compliance Sentinel) ============

/**
 * POST /api/v1/predictions/guardian/audit
 * Scans code for SAST vulnerabilities and verifies compliance (SOC2/GDPR/IAEA/ESG)
 */
router.post('/guardian/audit', async (req: Request, res: Response) => {
  try {
    const { file_path, code_content, has_encryption, has_audit, has_gdpr, has_esg } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/guardian/audit',
      { file_path, code_content, has_encryption, has_audit, has_gdpr, has_esg },
      5000
    );
    res.json(data);
  } catch (error) {
    logger.error('[GUARDIAN] Audit error:', error);
    res.status(500).json({ error: 'Failed to audit security and compliance' });
  }
});

/**
 * POST /api/v1/predictions/guardian/remediate
 * Synthesizes surgical security patch with rollback verification
 */
router.post('/guardian/remediate', async (req: Request, res: Response) => {
  try {
    const { vuln_id, file_path, snippet, vuln_type } = req.body;
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/predictions/guardian/remediate',
      { vuln_id, file_path, snippet, vuln_type },
      3000
    );
    res.json(data);
  } catch (error) {
    logger.error('[GUARDIAN] Remediation error:', error);
    res.status(500).json({ error: 'Failed to synthesize security patch' });
  }
});

// ============ MESSAGING & SHARED STATE (Fase 1.2 & 1.3) ============

/**
 * POST /api/v1/predictions/messaging/publish
 * Or exposed as /api/v1/messaging/publish
 */
router.post('/messaging/publish', async (req: Request, res: Response) => {
  try {
    const { topic, payload, sender } = req.body;
    if (!topic) {
      return res.status(400).json({ error: 'Missing required field: topic' });
    }
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/messaging/publish',
      { topic, payload, sender },
      1500
    );
    res.json(data);
  } catch (error) {
    logger.error('[MESSAGING] Publish error:', error);
    res.status(500).json({ error: 'Failed to publish message to bus' });
  }
});

/**
 * GET /api/v1/predictions/state/get
 */
router.get('/state/get', async (req: Request, res: Response) => {
  try {
    const key = req.query.key as string;
    if (!key) {
      return res.status(400).json({ error: 'Missing required query: key' });
    }
    const data = await requestPredictionSidecar(
      'get',
      `/api/v1/state/get?key=${encodeURIComponent(key)}`,
      undefined,
      1000
    );
    res.json(data);
  } catch (error) {
    logger.error('[STATE] Get error:', error);
    res.status(500).json({ error: 'Failed to retrieve state' });
  }
});

/**
 * POST /api/v1/predictions/state/set
 */
router.post('/state/set', async (req: Request, res: Response) => {
  try {
    const { key, value } = req.body;
    if (!key) {
      return res.status(400).json({ error: 'Missing required field: key' });
    }
    const data = await requestPredictionSidecar(
      'post',
      '/api/v1/state/set',
      { key, value },
      1000
    );
    res.json(data);
  } catch (error) {
    logger.error('[STATE] Set error:', error);
    res.status(500).json({ error: 'Failed to set state' });
  }
});

export default router;
