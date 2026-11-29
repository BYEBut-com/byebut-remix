/**
 * Geo-Routing Routes - Multi-region deployment endpoints
 *
 * Endpoints:
 * - GET /api/geo/routing - Get optimal region for user
 * - POST /api/geo/routing/by-ip - Get region by IP address
 * - GET /api/geo/regions - Get all regions with health status
 * - GET /api/geo/regions/:id - Get specific region
 * - POST /api/geo/regions/:id/enable - Enable/disable region
 * - POST /api/geo/failover - Manual failover to region
 * - GET /api/geo/health - Health check for all regions
 * - POST /api/geo/cdn/purge - Purge CDN cache
 * - GET /api/geo/replication/lag - Get database replication lag
 */

import express from 'express';
import {
  GeoRoutingService,
  CDNManagementService,
  DatabaseReplicationService,
} from '../services/geoRoutingService.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// Todo el surface es ops-internal de infra multi-región: los GETs exponen
// topología/endpoints de regiones y health checks on-demand, y los POSTs
// mutan routing (enable/disable, failover, CDN purge, promote replica).
// No hay consumidores en landing-next — se gatea el router completo.
router.use(requireAuth, requireAdmin);

// Initialize services
const geoRoutingService = new GeoRoutingService({
  healthCheckInterval: 60000, // 1 minute
  autoFailover: true,
});

// Initialize CDN service (would use env vars in production)
const cdnService = new CDNManagementService({
  provider: 'cloudflare',
  zoneId: process.env.CLOUDFLARE_ZONE_ID || '',
  apiKey: process.env.CLOUDFLARE_API_KEY || '',
  cacheRules: [],
});

// Initialize DB replication service
const dbReplicationService = new DatabaseReplicationService('us-east-1', [
  'us-west-2',
  'eu-west-1',
  'ap-southeast-1',
]);

// ─── Public Endpoints ───────────────────────────────────────────────────────

/**
 * GET /api/geo/routing
 * Get optimal region for user based on location
 */
router.get('/routing', async (req, res) => {
  try {
    const { lat, lon, country, city } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({
        error: 'Missing required parameters: lat, lon',
      });
    }

    const userLocation = {
      country: (country as string) || 'Unknown',
      city: (city as string) || 'Unknown',
      latitude: parseFloat(lat as string),
      longitude: parseFloat(lon as string),
      region: 'Unknown',
    };

    const routingDecision = await geoRoutingService.getOptimalRegion(userLocation);

    res.json({
      success: true,
      data: routingDecision,
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error getting routing decision:', error);
    res.status(500).json({
      error: 'Failed to get routing decision',
      message: error.message,
    });
  }

  return;
});

/**
 * POST /api/geo/routing/by-ip
 * Get optimal region based on IP address
 */
router.post('/routing/by-ip', async (req, res) => {
  try {
    const { ipAddress } = req.body;

    if (!ipAddress) {
      return res.status(400).json({
        error: 'Missing required parameter: ipAddress',
      });
    }

    const routingDecision = await geoRoutingService.getRegionByIP(ipAddress);

    res.json({
      success: true,
      data: routingDecision,
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error getting region by IP:', error);
    res.status(500).json({
      error: 'Failed to get region by IP',
      message: error.message,
    });
  }

  return;
});

/**
 * GET /api/geo/regions
 * Get all regions with health status
 */
router.get('/regions', (req, res) => {
  try {
    const regions = geoRoutingService.getAllRegions();

    res.json({
      success: true,
      data: regions,
      count: regions.length,
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error getting regions:', error);
    res.status(500).json({
      error: 'Failed to get regions',
      message: error.message,
    });
  }
});

/**
 * GET /api/geo/regions/:id
 * Get specific region by ID
 */
router.get('/regions/:id', (req, res) => {
  try {
    const { id } = req.params;
    const region = geoRoutingService.getRegion(id);

    if (!region) {
      return res.status(404).json({
        error: 'Region not found',
      });
    }

    res.json({
      success: true,
      data: region,
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error getting region:', error);
    res.status(500).json({
      error: 'Failed to get region',
      message: error.message,
    });
  }

  return;
});

// ─── Admin Endpoints ────────────────────────────────────────────────────────

/**
 * POST /api/geo/regions/:id/enable
 * Enable or disable a region
 */
router.post('/regions/:id/enable', async (req, res) => {
  try {
    const { id } = req.params;
    const { enabled } = req.body;

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        error: 'Missing required parameter: enabled (boolean)',
      });
    }

    const success = geoRoutingService.setRegionEnabled(id, enabled);

    if (!success) {
      return res.status(404).json({
        error: 'Region not found',
      });
    }

    res.json({
      success: true,
      message: `Region ${id} ${enabled ? 'enabled' : 'disabled'}`,
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error setting region enabled:', error);
    res.status(500).json({
      error: 'Failed to set region enabled',
      message: error.message,
    });
  }

  return;
});

/**
 * POST /api/geo/failover
 * Manual failover to specific region
 */
router.post('/failover', async (req, res) => {
  try {
    const { regionId } = req.body;

    if (!regionId) {
      return res.status(400).json({
        error: 'Missing required parameter: regionId',
      });
    }

    const success = await geoRoutingService.failoverToRegion(regionId);

    if (success) {
      res.json({
        success: true,
        message: `Failover to ${regionId} successful`,
      });
    } else {
      res.status(500).json({
        error: 'Failover failed',
      });
    }
  } catch (error: any) {
    console.error('[GeoRouting] Error performing failover:', error);
    res.status(500).json({
      error: 'Failed to perform failover',
      message: error.message,
    });
  }

  return;
});

/**
 * GET /api/geo/health
 * Perform health checks for all regions
 */
router.get('/health', async (req, res) => {
  try {
    const regions = await geoRoutingService.performHealthChecks();

    const healthyCount = Array.from(regions.values()).filter(
      (r) => r.health.status === 'healthy'
    ).length;

    res.json({
      success: true,
      data: Array.from(regions.values()),
      summary: {
        total: regions.size,
        healthy: healthyCount,
        degraded: Array.from(regions.values()).filter((r) => r.health.status === 'degraded').length,
        down: Array.from(regions.values()).filter((r) => r.health.status === 'down').length,
      },
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error performing health checks:', error);
    res.status(500).json({
      error: 'Failed to perform health checks',
      message: error.message,
    });
  }
});

/**
 * POST /api/geo/cdn/purge
 * Purge CDN cache for specific URLs
 */
router.post('/cdn/purge', async (req, res) => {
  try {
    const { urls } = req.body;

    if (!Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({
        error: 'Missing required parameter: urls (array)',
      });
    }

    const result = await cdnService.purgeCache(urls);

    if (result.success) {
      res.json({
        success: true,
        message: `Purged ${urls.length} URLs from CDN`,
      });
    } else {
      res.status(500).json({
        error: 'Failed to purge CDN cache',
        message: result.error,
      });
    }
  } catch (error: any) {
    console.error('[GeoRouting] Error purging CDN cache:', error);
    res.status(500).json({
      error: 'Failed to purge CDN cache',
      message: error.message,
    });
  }

  return;
});

/**
 * GET /api/geo/replication/lag
 * Get database replication lag for all replicas
 */
router.get('/replication/lag', async (req, res) => {
  try {
    const lagMap = await dbReplicationService.getReplicationLag();

    res.json({
      success: true,
      data: Object.fromEntries(lagMap),
      summary: {
        totalReplicas: lagMap.size,
        healthyReplicas: Array.from(lagMap.values()).filter((lag) => lag >= 0 && lag < 5).length,
        laggingReplicas: Array.from(lagMap.values()).filter((lag) => lag >= 5).length,
        errorReplicas: Array.from(lagMap.values()).filter((lag) => lag < 0).length,
      },
    });
  } catch (error: any) {
    console.error('[GeoRouting] Error getting replication lag:', error);
    res.status(500).json({
      error: 'Failed to get replication lag',
      message: error.message,
    });
  }
});

/**
 * POST /api/geo/replication/promote
 * Promote replica to primary (disaster recovery)
 */
router.post('/replication/promote', async (req, res) => {
  try {
    const { replicaRegion } = req.body;

    if (!replicaRegion) {
      return res.status(400).json({
        error: 'Missing required parameter: replicaRegion',
      });
    }

    const result = await dbReplicationService.promoteReplica(replicaRegion);

    if (result.success) {
      res.json({
        success: true,
        message: `Promoted ${replicaRegion} to primary`,
      });
    } else {
      res.status(500).json({
        error: 'Failed to promote replica',
        message: result.error,
      });
    }
  } catch (error: any) {
    console.error('[GeoRouting] Error promoting replica:', error);
    res.status(500).json({
      error: 'Failed to promote replica',
      message: error.message,
    });
  }

  return;
});

export default router;
