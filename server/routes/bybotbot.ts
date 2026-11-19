/**
 * ByBotBot Routes - Bridge Express ↔ Rust Sidecar
 *
 * Rutas para controlar el agente autónomo ByBotBot:
 * - POST /api/v1/bybotbot/activate - Activar agente
 * - POST /api/v1/bybotbot/deactivate - Desactivar agente
 * - GET /api/v1/bybotbot/status - Estado del agente
 * - POST /api/v1/bybotbot/tasks - Crear tarea
 * - GET /api/v1/bybotbot/tasks - Listar tareas
 * - GET /api/v1/bybotbot/tasks/:id - Obtener tarea
 * - POST /api/v1/bybotbot/tasks/:id/approve - Aprobar tarea
 * - POST /api/v1/bybotbot/tasks/:id/reject - Rechazar tarea
 * - POST /api/v1/bybotbot/tasks/:id/cancel - Cancelar tarea
 * - GET /api/v1/bybotbot/memory - Memoria reciente
 * - GET /api/v1/bybotbot/memory/search - Buscar en memoria
 * - GET /api/v1/bybotbot/stats - Estadísticas del agente
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { logger } from '../services/logger.js';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

const router = Router();

// ============================================================================
// MIDDLEWARE
// ============================================================================

const requireAuth = (req: Request, res: Response, next: Function) => {
  const authReq = req as any;
  if (!authReq.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();

  return;
};

router.use(requireAuth);

// ============================================================================
// HANDLERS
// ============================================================================

/**
 * POST /api/v1/bybotbot/activate
 * Activar el agente ByBotBot
 */
router.post('/activate', async (req: Request, res: Response) => {
  try {
    logger.info('[ByBotBot] Solicitud de activación');

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/activate`,
      req.body || {},
      { timeout: 10000 }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error activando agente', { error: error.message });
    res.status(500).json({
      error: 'Failed to activate agent',
      message: error.message,
    });
  }
});

/**
 * POST /api/v1/bybotbot/deactivate
 * Desactivar el agente ByBotBot
 */
router.post('/deactivate', async (req: Request, res: Response) => {
  try {
    logger.info('[ByBotBot] Solicitud de desactivación');

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/deactivate`,
      {},
      { timeout: 10000 }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error desactivando agente', { error: error.message });
    res.status(500).json({
      error: 'Failed to deactivate agent',
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/bybotbot/status
 * Obtener estado del agente
 */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/status`, {
      timeout: SIDECAR_TIMEOUTS.STATUS,
    });

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error obteniendo estado', { error: error.message });
    res.status(500).json({
      error: 'Failed to get agent status',
      message: error.message,
    });
  }
});

/**
 * POST /api/v1/bybotbot/tasks
 * Crear una nueva tarea
 */
router.post('/tasks', async (req: Request, res: Response) => {
  try {
    logger.info('[ByBotBot] Creando tarea', { title: req.body.title });

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/tasks`,
      req.body,
      {
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    res.status(201).json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error creando tarea', { error: error.message });
    res.status(500).json({
      error: 'Failed to create task',
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/bybotbot/tasks
 * Listar todas las tareas
 */
router.get('/tasks', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/tasks`, {
      timeout: SIDECAR_TIMEOUTS.DEFAULT,
    });

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error listando tareas', { error: error.message });
    res.status(500).json({
      error: 'Failed to list tasks',
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/bybotbot/tasks/:id
 * Obtener una tarea específica
 */
router.get('/tasks/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const response = await axios.get(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/tasks/${id}`,
      {
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error obteniendo tarea', { error: error.message });
    res.status(500).json({
      error: 'Failed to get task',
      message: error.message,
    });
  }
});

/**
 * POST /api/v1/bybotbot/tasks/:id/approve
 * Aprobar una tarea (semi-autónomo)
 */
router.post('/tasks/:id/approve', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    logger.info('[ByBotBot] Aprobando tarea', { id });

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/tasks/${id}/approve`,
      req.body,
      { timeout: 10000 }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error aprobando tarea', { error: error.message });
    res.status(500).json({
      error: 'Failed to approve task',
      message: error.message,
    });
  }
});

/**
 * POST /api/v1/bybotbot/tasks/:id/cancel
 * Cancelar una tarea
 */
router.post('/tasks/:id/cancel', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    logger.info('[ByBotBot] Cancelando tarea', { id });

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.BYBOTBOT}/tasks/${id}/cancel`,
      {},
      { timeout: 10000 }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error cancelando tarea', { error: error.message });
    res.status(500).json({
      error: 'Failed to cancel task',
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/bybotbot/memory
 * Obtener memoria reciente
 */
router.get('/memory', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;

    const response = await axios.get(`${RUST_SIDECAR_URL}/api/v1/bybotbot/memory?limit=${limit}`, {
      timeout: 10000,
    });

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error obteniendo memoria', { error: error.message });
    res.status(500).json({
      error: 'Failed to get memory',
      message: error.message,
    });
  }
});

/**
 * GET /api/v1/bybotbot/memory/search
 * Buscar en memoria
 */
router.get('/memory/search', async (req: Request, res: Response) => {
  try {
    const { query } = req.query;
    const limit = parseInt(req.query.limit as string) || 50;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Query parameter is required' });
    }

    const response = await axios.get(
      `${RUST_SIDECAR_URL}/api/v1/bybotbot/memory/search?query=${encodeURIComponent(query)}&limit=${limit}`,
      { timeout: 10000 }
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error buscando en memoria', { error: error.message });
    res.status(500).json({
      error: 'Failed to search memory',
      message: error.message,
    });
  }

  return;
});

/**
 * GET /api/v1/bybotbot/stats
 * Obtener estadísticas del agente
 */
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}/api/v1/bybotbot/stats`, {
      timeout: 10000,
    });

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error obteniendo estadísticas', { error: error.message });
    res.status(500).json({
      error: 'Failed to get stats',
      message: error.message,
    });
  }
});

/**
 * POST /api/v1/bybotbot/execute-next
 * Ejecutar la siguiente tarea pendiente (manual trigger)
 */
router.post('/execute-next', async (req: Request, res: Response) => {
  try {
    logger.info('[ByBotBot] Ejecutando siguiente tarea');

    const response = await axios.post(
      `${RUST_SIDECAR_URL}/api/v1/bybotbot/execute-next`,
      {},
      { timeout: 30000 } // Longer timeout for task execution
    );

    res.json(response.data);
  } catch (error: any) {
    logger.error('[ByBotBot] Error ejecutando tarea', { error: error.message });
    res.status(500).json({
      error: 'Failed to execute task',
      message: error.message,
    });
  }
});

export default router;
