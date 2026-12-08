/**
 * Agent Marketplace Routes - API para capability marketplace
 *
 * Endpoints:
 * - GET /api/v1/agent-marketplace/ledger - Capability ledger con leaderboard
 * - GET /api/v1/agent-marketplace/leaderboard - Leaderboard de agentes
 * - POST /api/v1/agent-marketplace/compose - Composición de agentes (DSL)
 * - POST /api/v1/agent-marketplace/evict - Evicción de agentes
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const router = Router();

// Solo admin puede mutar (POST), GETs son públicos para dashboard
router.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  return requireAdmin(req, res, next);
});

/**
 * GET /api/v1/agent-marketplace/ledger
 * 
 * Retorna el capability ledger completo con leaderboard de agentes.
 */
router.get('/ledger', async (req: Request, res: Response) => {
  try {
    const ledgerPath = path.resolve('reports/capability-ledger.json');
    const content = await fs.readFile(ledgerPath, 'utf8');
    const ledger = JSON.parse(content);
    res.json(ledger);
  } catch (error) {
    logger.error('Error leyendo capability ledger', { error });
    res.status(500).json({ error: 'Error leyendo capability ledger' });
  }
});

/**
 * GET /api/v1/agent-marketplace/leaderboard
 * 
 * Retorna solo el leaderboard de agentes (top N).
 */
router.get('/leaderboard', async (req: Request, res: Response) => {
  try {
    const ledgerPath = path.resolve('reports/capability-ledger.json');
    const content = await fs.readFile(ledgerPath, 'utf8');
    const ledger = JSON.parse(content);
    const top = parseInt(req.query.top as string) || 10;
    const leaderboard = (ledger.leaderboard || []).slice(0, top);
    res.json({ leaderboard, total: ledger.leaderboard?.length || 0 });
  } catch (error) {
    logger.error('Error leyendo leaderboard', { error });
    res.status(500).json({ error: 'Error leyendo leaderboard' });
  }
});

/**
 * POST /api/v1/agent-marketplace/compose
 * 
 * Ejecuta una composición de agentes (DSL básico).
 * Body: { agents: string[], parameters: object }
 */
router.post('/compose', async (req: Request, res: Response) => {
  try {
    const { agents, parameters } = req.body;
    
    if (!Array.isArray(agents) || agents.length === 0) {
      return res.status(400).json({ error: 'agents debe ser un array no vacío' });
    }
    
    // Por ahora, esto es un placeholder que valida la composición
    // En el futuro, esto se conectará con GoalPipeline del autonomous sidecar
    const composition = {
      id: `comp-${Date.now()}`,
      agents,
      parameters: parameters || {},
      status: 'validated',
      message: 'Composición validada (implementación pendiente de GoalPipeline)'
    };
    
    return res.json(composition);
  } catch (error) {
    logger.error('Error en composición de agentes', { error });
    return res.status(500).json({ error: 'Error en composición de agentes' });
  }
});

/**
 * POST /api/v1/agent-marketplace/evict
 * 
 * Marca un agente para evicción (bajo uso o fallido).
 * Body: { agent: string, reason: string }
 */
router.post('/evict', async (req: Request, res: Response) => {
  try {
    const { agent, reason } = req.body;
    
    if (!agent || !reason) {
      return res.status(400).json({ error: 'agent y reason son requeridos' });
    }
    
    // Por ahora, esto es un placeholder que registra la intención de evicción
    // En el futuro, esto se conectará con un policy engine real
    const eviction = {
      id: `evict-${Date.now()}`,
      agent,
      reason,
      status: 'pending_review',
      message: 'Evicción registrada para review manual (implementación pendiente de policy engine)'
    };
    
    return res.json(eviction);
  } catch (error) {
    logger.error('Error en evicción de agente', { error });
    return res.status(500).json({ error: 'Error en evicción de agente' });
  }
});

export default router;
