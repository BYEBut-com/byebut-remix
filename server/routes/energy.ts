/**
 * Energy Discovery Routes
 * REST API for the Rust Sidecar Energy Discovery Engine
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

const router = Router();

// Types
interface EnergyDiscovery {
  id: string;
  energy_type: string;
  efficiency: number;
  power_density: number;
  cost_per_kwh: number;
  environmental_impact: number;
  confidence: number;
  timestamp: string;
}

interface AnalysisResult {
  total_energy: number;
  stability: number;
  quantum_effects: number;
  feasibility: number;
  analysis_time_ms: number;
}

/**
 * GET /api/energy/discover
 * Discover new energy sources autonomously
 */
router.get('/discover', async (req: Request, res: Response) => {
  try {
    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ENERGY}/discover`,
      {},
      {
        timeout: 30000,
      }
    );

    res.json({
      success: true,
      discoveries: response.data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Energy discovery error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to discover energy sources',
    });
  }
});

/**
 * POST /api/energy/analyze
 * Analyze molecular structure for energy potential
 */
router.post('/analyze', async (req: Request, res: Response) => {
  try {
    const { name, formula, atoms, energy_level } = req.body;

    if (!name || !formula || !atoms || typeof energy_level !== 'number') {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: name, formula, atoms, energy_level',
      });
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ENERGY}/analyze`,
      {
        name,
        formula,
        atoms,
        energy_level,
      },
      {
        timeout: 30000,
      }
    );

    res.json({
      success: true,
      analysis: response.data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to analyze molecular structure',
    });
  }
});

/**
 * POST /api/energy/simulate
 * Simulate energy system with physics parameters
 */
router.post('/simulate', async (req: Request, res: Response) => {
  try {
    const { temperature, pressure, iterations, material_count } = req.body;

    if (!temperature || !pressure || !iterations) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: temperature, pressure, iterations',
      });
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ENERGY}/simulate`,
      {
        temperature,
        pressure,
        iterations,
        material_count: material_count || 1,
      },
      {
        timeout: 60000, // Longer timeout for simulation
      }
    );

    res.json({
      success: true,
      simulation: response.data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Simulation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to simulate energy system',
    });
  }
});

/**
 * POST /api/energy/code-to-energy
 * Convert code patterns to energy discoveries
 */
router.post('/code-to-energy', async (req: Request, res: Response) => {
  try {
    const { code } = req.body;

    if (!code || typeof code !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: code (string)',
      });
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ENERGY}/code-to-energy`,
      {
        code,
      },
      {
        timeout: 30000,
      }
    );

    res.json({
      success: true,
      result: response.data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Code-to-energy error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to convert code to energy',
    });
  }
});

/**
 * GET /api/energy/status
 * Get energy discovery engine status
 */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.ENERGY}/status`, {
      timeout: 5000,
    });

    res.json({
      success: true,
      status: response.data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Status check error:', error);
    res.status(503).json({
      success: false,
      error: 'Energy discovery engine unavailable',
    });
  }
});

export default router;
