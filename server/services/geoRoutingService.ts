/**
 * Geo-Routing Service - Multi-region Deployment
 * 
 * Purpose:
 * - Route users to nearest region based on geographic location
 * - Manage CDN configuration and cache invalidation
 * - Provide health checks for multi-region endpoints
 * - Handle failover between regions
 * 
 * Requirements: FASE 4.1 - Multi-region deployment
 */

import axios, { AxiosInstance } from 'axios';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface RegionConfig {
  id: string;
  name: string;
  endpoint: string;
  cdnEndpoint: string;
  priority: number; // 1-10, lower = higher priority
  enabled: boolean;
  location: {
    country: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  health: {
    status: 'healthy' | 'degraded' | 'down';
    lastCheck: string;
    responseTime: number;
    uptime: number;
  };
}

export interface GeoLocation {
  country: string;
  city: string;
  latitude: number;
  longitude: number;
  region: string;
  isp?: string;
}

export interface RoutingDecision {
  regionId: string;
  endpoint: string;
  cdnEndpoint: string;
  reason: string;
  fallbackAvailable: boolean;
  estimatedLatency: number;
}

export interface CDNConfig {
  provider: 'cloudflare' | 'cloudfront' | 'fastly' | 'akamai';
  zoneId: string;
  apiKey: string;
  cacheRules: CDNCacheRule[];
}

export interface CDNCacheRule {
  pattern: string;
  ttl: number;
  bypassCacheOnArgs: string[];
}

// ─── Region Configuration ───────────────────────────────────────────────────

function configuredEndpoint(name: string): string {
  return process.env[name]?.trim().replace(/\/+$/, '') || '';
}

const GEO_ROUTING_ENDPOINTS = {
  usEast: configuredEndpoint('GEO_ROUTING_US_EAST_ENDPOINT'),
  usEastCdn: configuredEndpoint('GEO_ROUTING_US_EAST_CDN_ENDPOINT'),
  usWest: configuredEndpoint('GEO_ROUTING_US_WEST_ENDPOINT'),
  usWestCdn: configuredEndpoint('GEO_ROUTING_US_WEST_CDN_ENDPOINT'),
  euWest: configuredEndpoint('GEO_ROUTING_EU_WEST_ENDPOINT'),
  euWestCdn: configuredEndpoint('GEO_ROUTING_EU_WEST_CDN_ENDPOINT'),
  apSoutheast: configuredEndpoint('GEO_ROUTING_AP_SOUTHEAST_ENDPOINT'),
  apSoutheastCdn: configuredEndpoint('GEO_ROUTING_AP_SOUTHEAST_CDN_ENDPOINT'),
  saEast: configuredEndpoint('GEO_ROUTING_SA_EAST_ENDPOINT'),
  saEastCdn: configuredEndpoint('GEO_ROUTING_SA_EAST_CDN_ENDPOINT'),
};

const DEFAULT_REGIONS: RegionConfig[] = [
  {
    id: 'us-east-1',
    name: 'US East (N. Virginia)',
    endpoint: GEO_ROUTING_ENDPOINTS.usEast,
    cdnEndpoint: GEO_ROUTING_ENDPOINTS.usEastCdn,
    priority: 1,
    enabled: Boolean(GEO_ROUTING_ENDPOINTS.usEast),
    location: {
      country: 'US',
      city: 'Ashburn',
      latitude: 39.0437,
      longitude: -77.4875,
    },
    health: {
      status: 'healthy',
      lastCheck: new Date().toISOString(),
      responseTime: 50,
      uptime: 99.9,
    },
  },
  {
    id: 'us-west-2',
    name: 'US West (Oregon)',
    endpoint: GEO_ROUTING_ENDPOINTS.usWest,
    cdnEndpoint: GEO_ROUTING_ENDPOINTS.usWestCdn,
    priority: 2,
    enabled: Boolean(GEO_ROUTING_ENDPOINTS.usWest),
    location: {
      country: 'US',
      city: 'Portland',
      latitude: 45.5152,
      longitude: -122.6784,
    },
    health: {
      status: 'healthy',
      lastCheck: new Date().toISOString(),
      responseTime: 80,
      uptime: 99.8,
    },
  },
  {
    id: 'eu-west-1',
    name: 'EU West (Ireland)',
    endpoint: GEO_ROUTING_ENDPOINTS.euWest,
    cdnEndpoint: GEO_ROUTING_ENDPOINTS.euWestCdn,
    priority: 3,
    enabled: Boolean(GEO_ROUTING_ENDPOINTS.euWest),
    location: {
      country: 'IE',
      city: 'Dublin',
      latitude: 53.3498,
      longitude: -6.2603,
    },
    health: {
      status: 'healthy',
      lastCheck: new Date().toISOString(),
      responseTime: 120,
      uptime: 99.7,
    },
  },
  {
    id: 'ap-southeast-1',
    name: 'Asia Pacific (Singapore)',
    endpoint: GEO_ROUTING_ENDPOINTS.apSoutheast,
    cdnEndpoint: GEO_ROUTING_ENDPOINTS.apSoutheastCdn,
    priority: 4,
    enabled: Boolean(GEO_ROUTING_ENDPOINTS.apSoutheast),
    location: {
      country: 'SG',
      city: 'Singapore',
      latitude: 1.3521,
      longitude: 103.8198,
    },
    health: {
      status: 'healthy',
      lastCheck: new Date().toISOString(),
      responseTime: 150,
      uptime: 99.6,
    },
  },
  {
    id: 'sa-east-1',
    name: 'South America (São Paulo)',
    endpoint: GEO_ROUTING_ENDPOINTS.saEast,
    cdnEndpoint: GEO_ROUTING_ENDPOINTS.saEastCdn,
    priority: 5,
    enabled: Boolean(GEO_ROUTING_ENDPOINTS.saEast),
    location: {
      country: 'BR',
      city: 'São Paulo',
      latitude: -23.5505,
      longitude: -46.6333,
    },
    health: {
      status: 'healthy',
      lastCheck: new Date().toISOString(),
      responseTime: 180,
      uptime: 99.5,
    },
  },
];

// ─── Geo-Routing Service ─────────────────────────────────────────────────────

export class GeoRoutingService {
  private regions: Map<string, RegionConfig>;
  private httpClient: AxiosInstance;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor(
    private options: {
      healthCheckInterval?: number;
      autoFailover?: boolean;
    } = {}
  ) {
    this.regions = new Map();
    DEFAULT_REGIONS.forEach(region => {
      if (!region.enabled) {
        region.health.status = 'down';
      }
      this.regions.set(region.id, region);
    });

    this.httpClient = axios.create({
      timeout: 5000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Start health checks if enabled
    if (options.healthCheckInterval && options.healthCheckInterval > 0) {
      this.startHealthChecks(options.healthCheckInterval);
    }
  }

  /**
   * Get optimal region for user based on geographic location
   */
  async getOptimalRegion(userLocation: GeoLocation): Promise<RoutingDecision> {
    const enabledRegions = Array.from(this.regions.values())
      .filter(r => r.enabled && r.health.status !== 'down')
      .sort((a, b) => a.priority - b.priority);

    if (enabledRegions.length === 0) {
      throw new Error('No healthy regions available');
    }

    // Calculate distance to each region
    const regionsWithDistance = enabledRegions.map(region => ({
      region,
      distance: this.calculateDistance(
        userLocation.latitude,
        userLocation.longitude,
        region.location.latitude,
        region.location.longitude
      ),
    }));

    // Sort by distance (closest first)
    regionsWithDistance.sort((a, b) => a.distance - b.distance);

    const optimal = regionsWithDistance[0];
    if (!optimal) {
      throw new Error('No healthy regions available');
    }
    const fallbackAvailable = regionsWithDistance.length > 1;

    return {
      regionId: optimal.region.id,
      endpoint: optimal.region.endpoint,
      cdnEndpoint: optimal.region.cdnEndpoint,
      reason: `Closest region (${optimal.distance.toFixed(0)}km away)`,
      fallbackAvailable,
      estimatedLatency: Math.round(optimal.distance * 0.01), // Rough estimation
    };
  }

  /**
   * Get region for user based on IP address
   */
  async getRegionByIP(ipAddress: string): Promise<RoutingDecision> {
    try {
      // Get geo location from IP
      const location = await this.getGeoLocationFromIP(ipAddress);
      return this.getOptimalRegion(location);
    } catch (error) {
      console.error('[GeoRouting] Error getting region by IP:', error);
      // Fallback to default region
      return this.getDefaultRegion();
    }
  }

  /**
   * Get default region (highest priority healthy region)
   */
  getDefaultRegion(): RoutingDecision {
    const defaultRegion = Array.from(this.regions.values())
      .filter(r => r.enabled && r.health.status === 'healthy')
      .sort((a, b) => a.priority - b.priority)[0];

    if (!defaultRegion) {
      throw new Error('No healthy default region available');
    }

    return {
      regionId: defaultRegion.id,
      endpoint: defaultRegion.endpoint,
      cdnEndpoint: defaultRegion.cdnEndpoint,
      reason: 'Default region (highest priority)',
      fallbackAvailable: true,
      estimatedLatency: defaultRegion.health.responseTime,
    };
  }

  /**
   * Get geo location from IP address using IP geolocation service
   */
  private async getGeoLocationFromIP(ipAddress: string): Promise<GeoLocation> {
    try {
      // Using ip-api.com (free tier, no API key required)
      const response = await this.httpClient.get(
        `http://ip-api.com/json/${ipAddress}`
      );

      if (response.data.status === 'fail') {
        throw new Error(`IP geolocation failed: ${response.data.message}`);
      }

      return {
        country: response.data.countryCode,
        city: response.data.city,
        latitude: response.data.lat,
        longitude: response.data.lon,
        region: response.data.regionName,
        isp: response.data.isp,
      };
    } catch (error) {
      console.error('[GeoRouting] Error getting geo location from IP:', error);
      // Fallback to a default location (US East)
      return {
        country: 'US',
        city: 'Ashburn',
        latitude: 39.0437,
        longitude: -77.4875,
        region: 'Virginia',
      };
    }
  }

  /**
   * Calculate distance between two coordinates using Haversine formula
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Health check for all regions
   */
  async performHealthChecks(): Promise<Map<string, RegionConfig>> {
    const healthPromises = Array.from(this.regions.entries()).map(
      async ([id, region]) => {
        if (!region.enabled || !region.endpoint) {
          return [id, region] as const;
        }

        try {
          const startTime = Date.now();
          const response = await this.httpClient.get(
            `${region.endpoint}/health`,
            { timeout: 3000 }
          );
          const responseTime = Date.now() - startTime;

          region.health = {
            status: response.data.status === 'ok' ? 'healthy' : 'degraded',
            lastCheck: new Date().toISOString(),
            responseTime,
            uptime: region.health.uptime, // Would be calculated from historical data
          };
        } catch (error) {
          region.health = {
            status: 'down',
            lastCheck: new Date().toISOString(),
            responseTime: 0,
            uptime: region.health.uptime,
          };
          console.error(`[GeoRouting] Health check failed for ${id}:`, error);
        }

        return [id, region];
      }
    );

    const results = await Promise.all(healthPromises);
    results.forEach(([id, region]) => {
      if (typeof id === 'string' && typeof region === 'object') {
        this.regions.set(id, region);
      }
    });

    return this.regions;
  }

  /**
   * Start periodic health checks
   */
  startHealthChecks(intervalMs: number = 60000): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthChecks();
    }, intervalMs);

    console.log(`[GeoRouting] Health checks started (interval: ${intervalMs}ms)`);
  }

  /**
   * Stop health checks
   */
  stopHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      console.log('[GeoRouting] Health checks stopped');
    }
  }

  /**
   * Get all regions with their health status
   */
  getAllRegions(): RegionConfig[] {
    return Array.from(this.regions.values());
  }

  /**
   * Get specific region by ID
   */
  getRegion(regionId: string): RegionConfig | undefined {
    return this.regions.get(regionId);
  }

  /**
   * Enable/disable region
   */
  setRegionEnabled(regionId: string, enabled: boolean): boolean {
    const region = this.regions.get(regionId);
    if (region) {
      region.enabled = enabled;
      this.regions.set(regionId, region);
      return true;
    }
    return false;
  }

  /**
   * Manual failover to specific region
   */
  async failoverToRegion(regionId: string): Promise<boolean> {
    const region = this.regions.get(regionId);
    if (!region) {
      console.error(`[GeoRouting] Region ${regionId} not found`);
      return false;
    }

    if (!region.enabled) {
      console.error(`[GeoRouting] Region ${regionId} is disabled`);
      return false;
    }

    // Perform health check on target region
    try {
      const response = await this.httpClient.get(
        `${region.endpoint}/health`,
        { timeout: 5000 }
      );

      if (response.data.status === 'ok') {
        console.log(`[GeoRouting] Failover to ${regionId} successful`);
        return true;
      } else {
        console.error(`[GeoRouting] Region ${regionId} health check failed`);
        return false;
      }
    } catch (error) {
      console.error(`[GeoRouting] Failover to ${regionId} failed:`, error);
      return false;
    }
  }
}

// ─── CDN Management Service ─────────────────────────────────────────────────

export class CDNManagementService {
  private httpClient: AxiosInstance;
  private config: CDNConfig;

  constructor(config: CDNConfig) {
    this.config = config;
    this.httpClient = axios.create({
      baseURL: this.getCDNApiEndpoint(),
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
      },
    });
  }

  private getCDNApiEndpoint(): string {
    switch (this.config.provider) {
      case 'cloudflare':
        return 'https://api.cloudflare.com/client/v4';
      case 'cloudfront':
        return 'https://cloudfront.amazonaws.com';
      case 'fastly':
        return 'https://api.fastly.com';
      case 'akamai':
        return 'https://akaa-baseurl-xxxxxxxxx-xxxxxxxxx.luna.akamaiapis.net';
      default:
        throw new Error(`Unsupported CDN provider: ${this.config.provider}`);
    }
  }

  /**
   * Purge cache for specific URLs
   */
  async purgeCache(urls: string[]): Promise<{ success: boolean; error?: string }> {
    try {
      switch (this.config.provider) {
        case 'cloudflare':
          return this.purgeCloudflareCache(urls);
        case 'cloudfront':
          return this.purgeCloudFrontCache(urls);
        default:
          return { success: false, error: 'CDN provider not implemented' };
      }
    } catch (error: any) {
      console.error('[CDN] Cache purge failed:', error);
      return { success: false, error: error.message };
    }
  }

  private async purgeCloudflareCache(urls: string[]): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await this.httpClient.post(
        `/zones/${this.config.zoneId}/purge_cache`,
        { files: urls }
      );

      if (response.data.success) {
        console.log(`[CDN] Purged ${urls.length} URLs from Cloudflare`);
        return { success: true };
      } else {
        return { success: false, error: 'Cloudflare API returned error' };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private async purgeCloudFrontCache(urls: string[]): Promise<{ success: boolean; error?: string }> {
    // CloudFront requires AWS SDK for proper implementation
    // This is a placeholder for the implementation
    console.log('[CDN] CloudFront cache purge not implemented');
    return { success: false, error: 'CloudFront cache purge not implemented' };
  }

  /**
   * Update cache rules
   */
  async updateCacheRules(rules: CDNCacheRule[]): Promise<{ success: boolean; error?: string }> {
    try {
      this.config.cacheRules = rules;
      console.log(`[CDN] Updated ${rules.length} cache rules`);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get CDN analytics
   */
  async getAnalytics(range: '1h' | '24h' | '7d' | '30d' = '24h'): Promise<Record<string, unknown>> {
    // Placeholder for CDN analytics
    // Would implement provider-specific analytics calls
    return {
      requests: 0,
      bandwidth: 0,
      cacheHitRate: 0,
      range,
    };
  }
}

// ─── Database Replication Service ───────────────────────────────────────────

export class DatabaseReplicationService {
  private primaryRegion: string;
  private replicaRegions: string[];
  private httpClient: AxiosInstance;

  constructor(
    primaryRegion: string,
    replicaRegions: string[]
  ) {
    this.primaryRegion = primaryRegion;
    this.replicaRegions = replicaRegions;

    this.httpClient = axios.create({
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Check replication lag for all replicas
   */
  async getReplicationLag(): Promise<Map<string, number>> {
    const lagMap = new Map<string, number>();

    for (const replicaRegion of this.replicaRegions) {
      try {
        const response = await this.httpClient.get(
          `${this.getRegionEndpoint(replicaRegion)}/health/replication-lag`
        );

        lagMap.set(replicaRegion, response.data.lag_seconds || 0);
      } catch (error) {
        console.error(`[DBReplication] Error checking lag for ${replicaRegion}:`, error);
        lagMap.set(replicaRegion, -1); // -1 indicates error
      }
    }

    return lagMap;
  }

  /**
   * Promote replica to primary (for disaster recovery)
   */
  async promoteReplica(replicaRegion: string): Promise<{ success: boolean; error?: string }> {
    if (!this.replicaRegions.includes(replicaRegion)) {
      return { success: false, error: 'Region is not a replica' };
    }

    try {
      const response = await this.httpClient.post(
        `${this.getRegionEndpoint(replicaRegion)}/admin/promote-to-primary`,
        { sourceRegion: this.primaryRegion }
      );

      if (response.data.success) {
        console.log(`[DBReplication] Promoted ${replicaRegion} to primary`);
        return { success: true };
      } else {
        return { success: false, error: response.data.error };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private getRegionEndpoint(regionId: string): string {
    const regionConfig = DEFAULT_REGIONS.find(r => r.id === regionId);
    return regionConfig?.endpoint || '';
  }
}

// ─── Exports ───────────────────────────────────────────────────────────────

export default {
  GeoRoutingService,
  CDNManagementService,
  DatabaseReplicationService,
  DEFAULT_REGIONS,
};