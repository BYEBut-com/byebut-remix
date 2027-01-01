/**
 * Script: Generate embeddings for all public apps
 *
 * Usage: npm run script -- generate-app-embeddings [--all | --recent]
 *   --all: generate for all public apps (may be slow)
 *   --recent: only apps modified in last 7 days (default)
 *   --app-id=<uuid>: single app
 *
 * Purpose: Backfill embeddings for Gallery Phase 2 semantic search.
 *
 * Run with: node scripts/generate-app-embeddings.ts --recent
 * Or as cron job: 0 2 * * * npm run script -- generate-app-embeddings --recent
 */

import 'dotenv/config';
import { pool } from '../services/dbPool.js';
import { logger } from '../services/logger.js';
import { embedText } from '../services/embeddingService.js';

const mode = process.argv[2] || '--recent';
const appIdFilter = process.argv.find((arg) => arg.startsWith('--app-id='))?.split('=')[1];

async function generateEmbeddings(): Promise<void> {
  try {
    await pool.connect();

    // Build query based on mode
    let query = `
      SELECT id, app_name, gallery_description, domain
      FROM generated_apps
      WHERE is_public = true AND search_embedding IS NULL
    `;

    if (mode === '--recent' && !appIdFilter) {
      query += ` AND updated_at >= now() - interval '7 days'`;
    }

    if (appIdFilter) {
      query += ` AND id = $1`;
    }

    query += ` ORDER BY updated_at DESC LIMIT 100`;

    logger.info('[Embeddings] Starting generation', { mode, appIdFilter });

    const result = appIdFilter ? await pool.query(query, [appIdFilter]) : await pool.query(query);

    const apps = result.rows;
    logger.info(`[Embeddings] Found ${apps.length} apps to embed`);

    let success = 0;
    let skipped = 0;

    for (const app of apps) {
      try {
        const text = [
          app.app_name,
          app.gallery_description,
          app.domain ? `domain: ${app.domain}` : '',
        ]
          .filter(Boolean)
          .join(' | ');

        const embedding = await embedText(text);
        if (!embedding) {
          logger.warn('[Embeddings] Embedding service returned null', { appId: app.id });
          skipped++;
          continue;
        }

        // Convert array to pgvector format: [0.1, 0.2, ...] string
        const embeddingString = `[${embedding.join(', ')}]`;

        await pool.query(
          `UPDATE generated_apps
           SET search_embedding = $1::vector, updated_at = now()
           WHERE id = $2`,
          [embeddingString, app.id]
        );

        success++;
        logger.info(`[Embeddings] Generated for app ${app.app_name}`, { appId: app.id });
      } catch (error) {
        logger.error('[Embeddings] Failed for app', {
          appId: app.id,
          error: error instanceof Error ? error.message : 'unknown',
        });
        skipped++;
      }

      // Rate limit: sleep between requests to avoid overloading embedding service
      await new Promise((r) => setTimeout(r, 500));
    }

    logger.info('[Embeddings] Complete', { success, skipped, total: apps.length });
  } catch (error) {
    logger.error('[Embeddings] Fatal error', {
      error: error instanceof Error ? error.message : 'unknown',
    });
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run script
generateEmbeddings();
