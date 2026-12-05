import { Router, Request, Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';

const router = Router();

/**
 * POST /api/v1/esg/unified/ingest
 * Ingresa data unificada y genera outputs para todos los frameworks simultáneamente
 */
router.post('/ingest', async (req: Request, res: Response) => {
  try {
    const input = req.body;

    // Validar campos requeridos
    if (!input.organization_id || !input.reporting_period_start || !input.reporting_period_end) {
      return res.status(400).json({
        error:
          'Missing required fields: organization_id, reporting_period_start, reporting_period_end',
      });
      return;
    }

    // Llamar a rust-sidecar-core via bridge usando client directo
    const bridge = new RustSidecarBridge('http://127.0.0.1:8091');
    const result = await (bridge as any).client.post('/api/v1/esg/unified/ingest', input);

    return res.json(result.data);
  } catch (error) {
    console.error('ESG unified ingest error:', error);
    res.status(500).json({ error: 'Failed to ingest ESG data' });
  }
});

/**
 * GET /api/v1/esg/unified/report/:framework
 * Obtiene el reporte para un framework específico
 */
router.get('/report/:framework', async (req: Request, res: Response) => {
  try {
    const { framework } = req.params;
    const input = req.query;

    // Validar framework (caste seguro)
    const validFrameworks = ['GRI', 'SASB', 'ISSB', 'CDP', 'EU_Taxonomy', 'CSRD', 'SFDR'];
    const frameworkStr = Array.isArray(framework) ? framework[0] : framework;
    if (!validFrameworks.includes(frameworkStr)) {
      return res.status(400).json({
        error: `Invalid framework. Must be one of: ${validFrameworks.join(', ')}`,
      });
    }

    // Convertir query params a strings simples para axios
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) {
        const strValue = Array.isArray(value) ? value[0] : value;
        params[key] = typeof strValue === 'string' ? strValue : String(strValue);
      }
    }

    // Llamar a rust-sidecar-core via bridge usando client directo
    const bridge = new RustSidecarBridge('http://127.0.0.1:8091');
    const result = await (bridge as any).client.get(`/api/v1/esg/unified/report/${frameworkStr}`, {
      params,
    });

    return res.json(result.data);
  } catch (error) {
    console.error('ESG unified report error:', error);
    res.status(500).json({ error: 'Failed to generate ESG report' });
  }
});

/**
 * GET /api/v1/esg/unified/frameworks
 * Lista los frameworks soportados
 */
router.get('/frameworks', async (_req: Request, res: Response) => {
  try {
    const frameworks = [
      {
        id: 'GRI',
        name: 'Global Reporting Initiative',
        description: 'Standard global de reporte de sostenibilidad',
      },
      {
        id: 'SASB',
        name: 'Sustainability Accounting Standards Board',
        description: 'Standards industry-specific para investors',
      },
      {
        id: 'ISSB',
        name: 'International Sustainability Standards Board',
        description: 'Baseline global para disclosure ESG (IFRS S1/S2)',
      },
      {
        id: 'CDP',
        name: 'Carbon Disclosure Project',
        description: 'Plataforma de disclosure climática',
      },
      {
        id: 'EU_Taxonomy',
        name: 'EU Taxonomy Regulation',
        description: 'Clasificación de actividades ecológicas UE',
      },
      {
        id: 'CSRD',
        name: 'Corporate Sustainability Reporting Directive',
        description: 'Directiva UE de reporte sostenibilidad',
      },
      {
        id: 'SFDR',
        name: 'Sustainable Finance Disclosure Regulation',
        description: 'Divulgación financiera sostenible UE',
      },
    ];

    res.json({ frameworks });
  } catch (error) {
    console.error('ESG frameworks list error:', error);
    res.status(500).json({ error: 'Failed to list frameworks' });
  }
});

export default router;
