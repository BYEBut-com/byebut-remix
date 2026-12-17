/**
 * Real-time Voice Orchestrator Gateway Route
 *
 * Implements conversational voice interaction, interactive decision confirmation,
 * and Server-Sent Events (SSE) notification streaming for Andrés and ByeBut autonomous agents.
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import logger from '../services/logger.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';

const router = Router();
// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const AUTONOMOUS_SIDECAR_URL = () => resolveAutonomousSidecarUrl();

export interface PendingDecision {
  decision_id: string;
  transcript: string;
  target_agent: string;
  task_type: string;
  parameters: Record<string, any>;
  risk_score: number;
  confidence: number;
  summary: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'EXECUTING' | 'EXECUTED' | 'FAILED';
  created_at: string;
}

// In-memory decision confirmation registry
const pendingDecisions = new Map<string, PendingDecision>();

// SSE Connected Clients Registry
interface SSEClient {
  id: string;
  res: Response;
}
const sseClients = new Map<string, SSEClient>();

/**
 * Broadcast an event to all connected SSE clients (Voice UI / Notifications)
 */
export function broadcastVoiceEvent(event: string, data: Record<string, any>) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [clientId, client] of sseClients.entries()) {
    try {
      client.res.write(payload);
    } catch (err) {
      logger.warn(`[VoiceSSE] Failed to write to client ${clientId}, removing`);
      sseClients.delete(clientId);
    }
  }
}

/**
 * GET /api/v1/voice/events
 * Real-time Server-Sent Events stream for voice alerts, progress updates, and notifications
 */
router.get('/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const clientId = uuidv4();
  sseClients.set(clientId, { id: clientId, res });

  logger.info(`[VoiceSSE] Client connected: ${clientId} (Total: ${sseClients.size})`);

  // Initial handshake
  res.write(
    `event: connected\ndata: ${JSON.stringify({ client_id: clientId, timestamp: new Date().toISOString() })}\n\n`
  );

  req.on('close', () => {
    sseClients.delete(clientId);
    logger.info(`[VoiceSSE] Client disconnected: ${clientId} (Remaining: ${sseClients.size})`);
  });
});

/**
 * POST /api/v1/voice/command
 * Receives transcribed text, analyzes intent with Planning/Workflow agents,
 * creates a decision proposal, and returns immediate vocal response.
 */
router.post('/command', async (req: Request, res: Response) => {
  const { transcript, context } = req.body ?? {};

  if (!transcript || typeof transcript !== 'string') {
    return res.status(400).json({ success: false, error: 'transcript is required' });
  }

  const normalized = transcript.toLowerCase();
  logger.info(`[VoiceGateway] Command received: "${transcript}"`);

  // 1. Semantic routing & Intent mapping
  let target_agent = 'WorkflowAgent';
  let task_type = 'workflow_optimize';
  let is_high_impact = false;

  if (
    normalized.includes('deuda') ||
    normalized.includes('limpia') ||
    normalized.includes('diana')
  ) {
    target_agent = 'DebtTrackerAgent';
    task_type = 'scan_debt';
    is_high_impact = true;
  } else if (
    normalized.includes('repara') ||
    normalized.includes('arregla') ||
    normalized.includes('spark')
  ) {
    target_agent = 'AutoRepairAgent';
    task_type = 'repair_cycle';
    is_high_impact = true;
  } else if (
    normalized.includes('test') ||
    normalized.includes('prueba') ||
    normalized.includes('verific')
  ) {
    target_agent = 'TestExecutionAgent';
    task_type = 'run_suite';
  } else if (
    normalized.includes('dependencia') ||
    normalized.includes('paquete') ||
    normalized.includes('chronos')
  ) {
    target_agent = 'DependencyFixAgent';
    task_type = 'check_dependencies';
    is_high_impact = true;
  } else if (
    normalized.includes('seguridad') ||
    normalized.includes('audita') ||
    normalized.includes('guardian')
  ) {
    target_agent = 'SecurityAgent';
    task_type = 'security_audit';
  } else if (
    normalized.includes('descubr') ||
    normalized.includes('analiza repo') ||
    normalized.includes('necesidad')
  ) {
    target_agent = 'AutoDiscoveryAgent';
    task_type = 'auto_discover';
  } else if (
    normalized.includes('plan') ||
    normalized.includes('estrategia') ||
    normalized.includes('roadmap')
  ) {
    target_agent = 'PlanningAgent';
    task_type = 'plan_roadmap';
  }

  // 2. Assess Risk with PlanningAgent
  let risk_score = 0.15;
  let confidence = 0.85;
  try {
    const planningRes = await axios.post(
      `${AUTONOMOUS_SIDECAR_URL()}/api/v1/autonomous/execute`,
      {
        agent_name: 'PlanningAgent',
        task: 'plan_roadmap',
        parameters: { goal: transcript, domain: 'performance' },
      },
      { timeout: 5000, headers: agentVcHeaders() }
    );
    if (planningRes.data?.success && planningRes.data?.result) {
      confidence = planningRes.data.result.confidence_score ?? 0.85;
      risk_score = (planningRes.data.result.overall_risk_score ?? 15.0) / 100.0;
    }
  } catch (err) {
    logger.warn('[VoiceGateway] Planning assessment fallback used');
  }

  const decision_id = uuidv4();
  const confirmation_required = is_high_impact || risk_score > 0.2;

  let agent_response = '';
  if (confirmation_required) {
    agent_response = `He analizado tu pedido: "${transcript}". He preparado la tarea con el agente ${target_agent}. ¿Quieres que proceda con la ejecución?`;
  } else {
    agent_response = `Entendido Andrés, ejecutando tarea con ${target_agent}. Te notificaré apenas concluya.`;
  }

  const decision: PendingDecision = {
    decision_id,
    transcript,
    target_agent,
    task_type,
    parameters: {
      target_path: context?.target_path || 'rust-autonomous-sidecar',
      user_instruction: transcript,
    },
    risk_score,
    confidence,
    summary: agent_response,
    status: confirmation_required ? 'PENDING' : 'CONFIRMED',
    created_at: new Date().toISOString(),
  };

  pendingDecisions.set(decision_id, decision);

  // Notify UI via SSE
  broadcastVoiceEvent('decision_proposed', {
    decision_id,
    transcript,
    target_agent,
    confirmation_required,
    agent_response,
    risk_score,
  });

  // If low impact, execute immediately in background
  if (!confirmation_required) {
    executeDecisionInBackground(decision);
  }

  return res.status(200).json({
    success: true,
    decision_id,
    transcript,
    target_agent,
    task_type,
    confirmation_required,
    agent_response,
    risk_score,
    confidence,
  });
});

/**
 * POST /api/v1/voice/confirm
 * Validates a proposed decision and triggers autonomous execution
 */
router.post('/confirm', async (req: Request, res: Response) => {
  const { decision_id, approved } = req.body ?? {};

  if (!decision_id || typeof decision_id !== 'string') {
    return res.status(400).json({ success: false, error: 'decision_id is required' });
  }

  const decision = pendingDecisions.get(decision_id);
  if (!decision) {
    return res.status(404).json({ success: false, error: 'Decision not found or expired' });
  }

  if (approved === false) {
    decision.status = 'REJECTED';
    broadcastVoiceEvent('decision_rejected', {
      decision_id,
      message: 'Operación cancelada por Andrés',
    });
    return res.status(200).json({
      success: true,
      decision_id,
      status: 'REJECTED',
      agent_response: 'Operación cancelada. ¿Hay algo más en lo que pueda ayudarte?',
    });
  }

  decision.status = 'CONFIRMED';
  executeDecisionInBackground(decision);

  return res.status(200).json({
    success: true,
    decision_id,
    status: 'EXECUTING',
    agent_response: `Confirmado Andrés. Iniciando ejecución con ${decision.target_agent}.`,
  });
});

/**
 * Background task executor that delegates work to Rust Autonomous Sidecar
 */
async function executeDecisionInBackground(decision: PendingDecision) {
  try {
    broadcastVoiceEvent('task_started', {
      decision_id: decision.decision_id,
      agent_name: decision.target_agent,
      task_type: decision.task_type,
    });

    const executionRes = await axios.post(
      `${AUTONOMOUS_SIDECAR_URL()}/api/v1/autonomous/execute`,
      {
        agent_name: decision.target_agent,
        task: decision.task_type,
        parameters: decision.parameters,
      },
      { timeout: 60000, headers: agentVcHeaders() }
    );

    const sidecarResult = executionRes.data;
    const sidecarOk =
      sidecarResult &&
      sidecarResult.success !== false &&
      sidecarResult.status !== 'error' &&
      sidecarResult.status !== 'failed';

    if (!sidecarOk) {
      decision.status = 'FAILED';
      broadcastVoiceEvent('task_error', {
        decision_id: decision.decision_id,
        agent_name: decision.target_agent,
        error:
          sidecarResult?.error ||
          sidecarResult?.message ||
          'El sidecar reportó la tarea como fallida',
      });
      return;
    }

    decision.status = 'EXECUTED';

    broadcastVoiceEvent('task_completed', {
      decision_id: decision.decision_id,
      agent_name: decision.target_agent,
      result: sidecarResult?.result,
      execution_time_ms: sidecarResult?.execution_time_ms,
      agent_summary: `Andrés, ${decision.target_agent} completó la tarea. Resultado: ${
        typeof sidecarResult?.result === 'string'
          ? sidecarResult.result.slice(0, 200)
          : JSON.stringify(sidecarResult?.result ?? {}).slice(0, 200)
      }`,
    });
  } catch (err: any) {
    logger.error(`[VoiceGateway] Execution failed for ${decision.target_agent}:`, err);
    broadcastVoiceEvent('task_error', {
      decision_id: decision.decision_id,
      agent_name: decision.target_agent,
      error: err.message || 'Error durante la ejecución del subagente',
    });
  }
}

/**
 * GET /api/v1/voice/decisions
 * Returns all active and recent decisions
 */
router.get('/decisions', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    count: pendingDecisions.size,
    decisions: Array.from(pendingDecisions.values()),
  });
});

export default router;
