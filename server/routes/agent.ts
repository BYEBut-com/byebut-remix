/**
 * Agent routes
 *
 * Proxies agent command and insight requests to the Rust sidecar.
 */

import express, { Request, Response } from 'express';
import { rustBridge } from '../index.js';

const router = express.Router();

router.post('/command', async (req: Request, res: Response) => {
  try {
    const { command_type, parameters, context } = req.body || {};

    if (!command_type) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'command_type is required',
      });
    }

    const result = await rustBridge.runAgentCommand(command_type, parameters || {}, context || {});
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

    if (!insight_type) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'insight_type is required',
      });
    }

    const result = await rustBridge.getAgentInsights({
      insight_type,
      context: context || {},
      urgency,
    });

    return res.json(result);
  } catch (error) {
    console.error('Agent insights failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

router.get('/status', async (req: Request, res: Response) => {
  try {
    const status = await rustBridge.getAgentStatus();
    return res.json(status);
  } catch (error) {
    console.error('Agent status failed:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
