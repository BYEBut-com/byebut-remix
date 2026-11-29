/**
 * Geo-Routing Cron Job
 * FASE 4.1: Multi-region deployment
 *
 * Performs periodic health checks on all regions, persists health to the
 * `regions` table, logs failover events and cleans old routing_decisions.
 *
 * Wired in-app: `startGeoRoutingCron()` corre desde index.ts
 * (backgroundJobsEnabled, cada 15min — el router geoRouting.ts solo hace
 * health checks en memoria cada 60s; este job es el que persiste +
 * evalúa failover + limpia logs). El entrypoint one-shot de abajo se
 * mantiene para el npm script `geo-routing:cron`.
 */

import { GeoRoutingService } from '../services/geoRoutingService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const geoRoutingService = new GeoRoutingService({
  healthCheckInterval: 0, // Manual trigger for cron
  autoFailover: true,
});

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export async function runGeoRoutingCron() {
  console.log('🌍 Starting Geo-Routing Cron Job...');
  const startTime = Date.now();

  try {
    // 1. Perform health checks on all regions
    console.log('🏥 Performing health checks on all regions...');
    const regions = await geoRoutingService.performHealthChecks();

    const healthyCount = Array.from(regions.values()).filter(
      (r) => r.health.status === 'healthy'
    ).length;

    const degradedCount = Array.from(regions.values()).filter(
      (r) => r.health.status === 'degraded'
    ).length;

    const downCount = Array.from(regions.values()).filter((r) => r.health.status === 'down').length;

    console.log(
      `✅ Health checks completed: ${healthyCount} healthy, ${degradedCount} degraded, ${downCount} down`
    );

    // 2. Update region health in database
    console.log('💾 Updating region health in database...');
    for (const [regionId, region] of regions.entries()) {
      try {
        const { error } = await supabaseAdmin
          .from('regions')
          .update({
            health_status: region.health.status,
            last_health_check: region.health.lastCheck,
            response_time_ms: region.health.responseTime,
            uptime_percentage: region.health.uptime,
            updated_at: new Date().toISOString(),
          })
          .eq('id', regionId);

        if (error) {
          console.error(`Error updating region ${regionId}:`, error);
        }
      } catch (error) {
        console.error(`Error updating region ${regionId}:`, error);
      }
    }

    console.log('✅ Region health updated in database');

    // 3. Check for automatic failover conditions
    console.log('🔄 Checking failover conditions...');
    const primaryRegion = Array.from(regions.values()).filter(
      (r) => r.enabled && r.priority === 1
    )[0];

    if (primaryRegion && primaryRegion.health.status === 'down') {
      console.warn(`⚠️ Primary region ${primaryRegion.id} is down! Checking for failover...`);

      // Find best alternative region
      const alternatives = Array.from(regions.values())
        .filter((r) => r.enabled && r.health.status === 'healthy' && r.priority !== 1)
        .sort((a, b) => a.priority - b.priority);

      if (alternatives.length > 0) {
        const failoverTarget = alternatives[0];
        if (!failoverTarget) {
          throw new Error('Failover alternatives list became empty');
        }
        console.log(`🚨 Initiating failover to ${failoverTarget.id}...`);

        // Log failover event
        try {
          await supabaseAdmin.from('failover_events').insert({
            from_region: primaryRegion.id,
            to_region: failoverTarget.id,
            trigger_type: 'automatic',
            reason: `Primary region ${primaryRegion.id} health check failed`,
            triggered_by: 'geo_routing_cron',
            status: 'initiated',
            started_at: new Date().toISOString(),
            metadata: {
              primary_region_status: primaryRegion.health.status,
              target_region_priority: failoverTarget.priority,
            },
          });

          console.log(`✅ Failover to ${failoverTarget.id} initiated`);
        } catch (error) {
          console.error('Error logging failover event:', error);
        }
      } else {
        console.error('❌ No healthy alternative regions available for failover!');
      }
    }

    // 4. Cleanup old routing decision logs (keep last 30 days)
    console.log('🧹 Cleaning up old routing decision logs...');
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const { error: cleanupError } = await supabaseAdmin
      .from('routing_decisions')
      .delete()
      .lt('created_at', thirtyDaysAgo);

    if (cleanupError) {
      console.error('Error cleaning up routing decisions:', cleanupError);
    } else {
      console.log('✅ Old routing decision logs cleaned up');
    }

    // 5. Generate health report
    const duration = Date.now() - startTime;
    console.log('📊 Geo-Routing Health Report:');
    console.log(`   Duration: ${duration}ms`);
    console.log(`   Total Regions: ${regions.size}`);
    console.log(`   Healthy: ${healthyCount}`);
    console.log(`   Degraded: ${degradedCount}`);
    console.log(`   Down: ${downCount}`);

    // Calculate average response time
    const avgResponseTime =
      Array.from(regions.values())
        .filter((r) => r.health.responseTime > 0)
        .reduce((sum, r) => sum + r.health.responseTime, 0) /
      Array.from(regions.values()).filter((r) => r.health.responseTime > 0).length;

    console.log(`   Avg Response Time: ${avgResponseTime.toFixed(0)}ms`);

    console.log('🎉 Geo-Routing Cron Job completed successfully');

    return {
      success: true,
      healthyCount,
      degradedCount,
      downCount,
      avgResponseTime,
      duration,
    };
  } catch (error) {
    console.error('❌ Geo-Routing Cron Job failed:', error);

    // Log error to database for monitoring
    try {
      await supabaseAdmin.from('system_errors').insert({
        error_type: 'geo_routing_cron',
        error_message: error instanceof Error ? error.message : 'Unknown error',
        stack_trace: error instanceof Error ? error.stack : null,
        created_at: new Date().toISOString(),
      });
    } catch (logError) {
      console.error('Error logging cron job failure:', logError);
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Start recurring geo-routing maintenance — cada 15min. Solapa
 * health checks on-demand del router pero es la única corrida que
 * persiste a `regions`, loguea `failover_events` y limpia
 * `routing_decisions` >30d. Errores se loguean y no frenan el intervalo.
 */
export function startGeoRoutingCron(): void {
  const run = () => {
    runGeoRoutingCron().catch((error) =>
      logger.error('[GeoRoutingCron] Interval run error:', error)
    );
  };

  // Primera corrida ~2min después del boot (las regiones pueden tardar
  // en estar configuradas/vía env), luego cada 15min.
  setTimeout(run, 120_000);
  setInterval(run, FIFTEEN_MINUTES_MS);

  logger.info('[GeoRoutingCron] Scheduled geo-routing maintenance (every 15min)');
}

// One-shot entrypoint (npm run geo-routing:cron / scheduler externo).
if (import.meta.url === `file://${process.argv[1]}`) {
  runGeoRoutingCron()
    .then((result) => {
      if (result.success) {
        console.log('✅ Cron job completed successfully');
        process.exit(0);
      } else {
        console.error('❌ Cron job failed');
        process.exit(1);
      }
    })
    .catch((error) => {
      console.error('❌ Cron job crashed:', error);
      process.exit(1);
    });
}
