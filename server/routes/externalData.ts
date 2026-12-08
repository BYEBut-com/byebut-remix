/**
 * External Data Connectors API Routes
 *
 * Integración con APIs públicas globales (open data):
 * - Gobierno Uruguay, Argentina, Brasil, Chile, Colombia, México, España, USA
 * - World Bank, UN Comtrade, OpenStreetMap
 *
 * Endpoints:
 * - GET  /api/v1/external/sources — lista todas las fuentes disponibles
 * - GET  /api/v1/external/sources/:id — obtiene datos de una fuente específica
 * - GET  /api/v1/external/search — busca datasets por país/vertical
 * - GET  /api/v1/external/indicators/:country — indicadores económicos World Bank
 * - GET  /api/v1/external/trade — datos de comercio UN Comtrade
 * - GET  /api/v1/external/geocode — geocodificación OSM
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import externalDataConnectors from '../services/externalDataConnectors.js';

const router = Router();

/**
 * GET /api/v1/external/sources
 * Lista todas las fuentes de datos disponibles
 */
router.get('/sources', (req: Request, res: Response) => {
  try {
    const sources = externalDataConnectors.listSources();
    res.json({
      success: true,
      data: sources,
      count: sources.length,
    });
  } catch (error) {
    console.error('External sources error:', error);
    res.status(500).json({ error: 'Failed to list external sources' });
  }
});

/**
 * GET /api/v1/external/sources/:id/endpoint
 * Obtiene datos de una fuente específica
 */
router.get('/sources/:id/endpoint', async (req: Request, res: Response) => {
  try {
    const sourceId = z.string().min(1).safeParse(req.params.id);
    const endpoint = z.string().min(1).safeParse(req.query.endpoint);
    if (!sourceId.success || !endpoint.success) {
      return res.status(400).json({ error: 'id y endpoint deben ser valores únicos no vacíos' });
    }

    const params = Object.fromEntries(
      Object.entries(req.query).filter(([key]) => key !== 'endpoint')
    );

    const result = await externalDataConnectors.fetchFromSource(
      sourceId.data,
      endpoint.data,
      params
    );
    return res.json(result);
  } catch (error) {
    console.error('External source fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch from external source' });
  }
});

/**
 * GET /api/v1/external/search
 * Busca datasets por país y vertical
 */
router.get('/search', async (req: Request, res: Response) => {
  try {
    const searchQuery = z
      .object({
        country: z.string().trim().min(1),
        vertical: z.string().trim().min(1),
        keywords: z.union([z.string(), z.array(z.string())]).optional(),
      })
      .safeParse(req.query);
    if (!searchQuery.success) {
      return res.status(400).json({ error: 'country y vertical son requeridos' });
    }

    const { country, vertical } = searchQuery.data;
    const keywords =
      typeof searchQuery.data.keywords === 'string'
        ? [searchQuery.data.keywords]
        : searchQuery.data.keywords;

    const results = await externalDataConnectors.searchDatasets(country, vertical, keywords);
    return res.json({
      success: true,
      data: results,
      count: results.length,
    });
  } catch (error) {
    console.error('External search error:', error);
    return res.status(500).json({ error: 'Failed to search external datasets' });
  }
});

/**
 * GET /api/v1/external/indicators/:country
 * Indicadores económicos World Bank
 */
router.get('/indicators/:country', async (req: Request, res: Response) => {
  try {
    const country = z.string().trim().min(1).safeParse(req.params.country);
    if (!country.success) {
      return res.status(400).json({ error: 'country debe ser un valor único no vacío' });
    }

    const result = await externalDataConnectors.getEconomicIndicators(country.data);
    return res.json(result);
  } catch (error) {
    console.error('External indicators error:', error);
    return res.status(500).json({ error: 'Failed to fetch economic indicators' });
  }
});

/**
 * GET /api/v1/external/trade
 * Datos de comercio UN Comtrade
 */
router.get('/trade', async (req: Request, res: Response) => {
  try {
    const reporterCode = req.query.reporterCode as string;
    const partnerCode = req.query.partnerCode as string | undefined;
    const year = req.query.year ? parseInt(req.query.year as string) : undefined;

    const result = await externalDataConnectors.getTradeData(reporterCode, partnerCode, year);
    res.json(result);
  } catch (error) {
    console.error('External trade error:', error);
    res.status(500).json({ error: 'Failed to fetch trade data' });
  }
});

/**
 * GET /api/v1/external/geocode
 * Geocodificación OpenStreetMap
 */
router.get('/geocode', async (req: Request, res: Response) => {
  try {
    const query = req.query.q as string;
    const result = await externalDataConnectors.geocode(query);
    res.json(result);
  } catch (error) {
    console.error('External geocode error:', error);
    res.status(500).json({ error: 'Failed to geocode' });
  }
});

export default router;
