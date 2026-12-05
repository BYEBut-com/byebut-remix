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
    const { id } = req.params;
    const endpoint = req.query.endpoint as string;
    const params = req.query;

    const result = await externalDataConnectors.fetchFromSource(id, endpoint, params);
    res.json(result);
  } catch (error) {
    console.error('External source fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch from external source' });
  }
});

/**
 * GET /api/v1/external/search
 * Busca datasets por país y vertical
 */
router.get('/search', async (req: Request, res: Response) => {
  try {
    const country = req.query.country as string;
    const vertical = req.query.vertical as string;
    const keywords = req.query.keywords as string[] | undefined;

    const results = await externalDataConnectors.searchDatasets(country, vertical, keywords);
    res.json({
      success: true,
      data: results,
      count: results.length,
    });
  } catch (error) {
    console.error('External search error:', error);
    res.status(500).json({ error: 'Failed to search external datasets' });
  }
});

/**
 * GET /api/v1/external/indicators/:country
 * Indicadores económicos World Bank
 */
router.get('/indicators/:country', async (req: Request, res: Response) => {
  try {
    const { country } = req.params;
    const result = await externalDataConnectors.getEconomicIndicators(country);
    res.json(result);
  } catch (error) {
    console.error('External indicators error:', error);
    res.status(500).json({ error: 'Failed to fetch economic indicators' });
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
