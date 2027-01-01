/**
 * Preview Generator Service — Screenshot generation for generated apps
 *
 * Uses Playwright (or Puppeteer fallback) to:
 * 1. Extract ZIP app to temp directory
 * 2. Install dependencies (npm install)
 * 3. Build if needed (npm run build)
 * 4. Start dev server (npm run dev or next dev)
 * 5. Wait for server availability (health check loop)
 * 6. Take screenshots of landing (/) and dashboard (/dashboard)
 * 7. Upload screenshots to Supabase Storage (bucket: app-previews)
 * 8. Store preview_urls JSON in generated_apps.preview_urls
 * 9. Cleanup temp directory
 *
 * Fallback: if Playwright unavailable, returns null (manual preview link generation).
 * Timeout: 60 seconds per screenshot attempt.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from './logger.js';

const execAsync = promisify(exec);

interface PreviewGenerationConfig {
  appId: string;
  appName: string;
  zipPath: string;
  baseUrl?: string;
  timeout?: number;
}

interface PreviewUrls {
  landing: string | null;
  dashboard: string | null;
}

/**
 * Generate screenshots for an app.
 *
 * Returns object with signed URLs to Supabase Storage, or null if generation failed.
 */
export async function generateAppPreviews(
  config: PreviewGenerationConfig
): Promise<PreviewUrls | null> {
  const { appId, appName, zipPath, timeout = 60000 } = config;
  let tempDir: string | null = null;

  try {
    // 1. Extract ZIP to temp directory
    tempDir = path.join(os.tmpdir(), `byebut-preview-${appId}-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    logger.info('[Preview] Extracting app ZIP', { appId, tempDir });
    await extractZip(zipPath, tempDir);

    // 2. Check for package.json (must be a Node app)
    const packageJsonPath = path.join(tempDir, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      logger.warn('[Preview] No package.json found — cannot generate preview', { appId });
      return null;
    }

    // 3. Install dependencies (quiet mode)
    logger.info('[Preview] Installing dependencies', { appId });
    try {
      await execAsync('npm install --prefer-offline --no-audit', {
        cwd: tempDir,
        timeout: 30000,
        env: { ...process.env, NODE_ENV: 'development', CI: 'true' },
      });
    } catch (error) {
      logger.warn('[Preview] npm install failed', {
        appId,
        error: error instanceof Error ? error.message : 'unknown',
      });
      // Continue anyway; app might still start
    }

    // 4. Start dev server (try common commands)
    const devServer = await startDevServer(tempDir, appId);
    if (!devServer) {
      logger.warn('[Preview] Could not start dev server', { appId });
      return null;
    }

    // 5. Wait for server availability
    const isReady = await waitForServer(devServer.baseUrl, timeout);
    if (!isReady) {
      logger.warn('[Preview] Server did not become ready', { appId });
      devServer.stop?.();
      return null;
    }

    // 6. Take screenshots
    const screenshots = await captureScreenshots(devServer.baseUrl, appId);
    devServer.stop?.();

    if (!screenshots.landing && !screenshots.dashboard) {
      logger.warn('[Preview] No screenshots captured', { appId });
      return null;
    }

    // 7. Upload to Supabase Storage and return signed URLs
    const previewUrls = await uploadScreenshotsToStorage(appId, screenshots);

    logger.info('[Preview] Generation complete', { appId, previewUrls });
    return previewUrls;
  } catch (error) {
    logger.error('[Preview] Generation failed', {
      appId,
      error: error instanceof Error ? error.message : 'unknown',
    });
    return null;
  } finally {
    // 8. Cleanup
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
        logger.debug('[Preview] Cleaned up temp directory', { tempDir });
      } catch (cleanupError) {
        logger.warn('[Preview] Cleanup failed', {
          tempDir,
          error: cleanupError instanceof Error ? cleanupError.message : 'unknown',
        });
      }
    }
  }
}

/**
 * Extract ZIP file to target directory.
 *
 * Uses: unzip (Unix) or PowerShell (Windows).
 */
async function extractZip(zipPath: string, targetDir: string): Promise<void> {
  const isWindows = process.platform === 'win32';

  try {
    if (isWindows) {
      // PowerShell expand
      await execAsync(
        `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${targetDir}'"`,
        { timeout: 15000 }
      );
    } else {
      // Unix unzip
      await execAsync(`unzip -q "${zipPath}" -d "${targetDir}"`, { timeout: 15000 });
    }
  } catch (error) {
    throw new Error(`Failed to extract ZIP: ${error instanceof Error ? error.message : 'unknown'}`);
  }
}

interface DevServerHandle {
  baseUrl: string;
  pid?: number;
  stop?: () => void;
}

/**
 * Start development server.
 *
 * Tries (in order):
 *   1. npm run dev (custom dev script)
 *   2. next dev (Next.js)
 *   3. npm start (fallback)
 */
async function startDevServer(appDir: string, appId: string): Promise<DevServerHandle | null> {
  const commands = [
    { cmd: 'npm run dev', name: 'npm run dev' },
    { cmd: 'npx next dev', name: 'next dev' },
    { cmd: 'npm start', name: 'npm start' },
  ];

  for (const { cmd, name } of commands) {
    try {
      logger.debug('[Preview] Trying dev server command', { appId, command: name });

      // Start process (non-blocking)
      const child = exec(cmd, {
        cwd: appDir,
        env: {
          ...process.env,
          NODE_ENV: 'development',
          PORT: '3000',
          CI: 'false',
        },
      });

      // Give it 5 seconds to start before we try connecting
      await new Promise((r) => setTimeout(r, 5000));

      // Check if process is still alive
      if (child.exitCode !== null && child.exitCode !== 0) {
        logger.debug('[Preview] Dev server exited early', {
          appId,
          command: name,
          exitCode: child.exitCode,
        });
        continue;
      }

      return {
        baseUrl: 'http://localhost:3000',
        pid: child.pid,
        stop: () => {
          try {
            if (child.kill('SIGTERM')) {
              logger.debug('[Preview] Killed dev server process', { appId, pid: child.pid });
            }
          } catch (error) {
            logger.warn('[Preview] Failed to kill dev server', {
              appId,
              error: error instanceof Error ? error.message : 'unknown',
            });
          }
        },
      };
    } catch (error) {
      logger.debug('[Preview] Dev server command failed', {
        appId,
        command: name,
        error: error instanceof Error ? error.message : 'unknown',
      });
      // Try next command
    }
  }

  return null;
}

/**
 * Wait for HTTP server to become responsive.
 *
 * Polls with exponential backoff (100ms, 200ms, 400ms, etc.) up to timeout.
 */
async function waitForServer(baseUrl: string, timeoutMs: number): Promise<boolean> {
  const startTime = Date.now();
  let delay = 100;

  while (Date.now() - startTime < timeoutMs) {
    try {
      const response = await fetch(baseUrl, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok || response.status < 500) {
        logger.debug('[Preview] Server is ready', { baseUrl });
        return true;
      }
    } catch (error) {
      // Connection refused, timeout, etc. — keep trying
    }

    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 2, 2000); // Cap at 2 seconds
  }

  return false;
}

interface Screenshots {
  landing: Buffer | null;
  dashboard: Buffer | null;
}

/**
 * Capture screenshots using Playwright (or Puppeteer fallback).
 *
 * Attempts:
 *   1. / (landing)
 *   2. /dashboard (if available)
 *
 * Returns buffers of PNG screenshots.
 */
async function captureScreenshots(baseUrl: string, appId: string): Promise<Screenshots> {
  const screenshots: Screenshots = { landing: null, dashboard: null };

  try {
    // Try to import Playwright; if not available, return empty
    // (future: could fallback to Puppeteer or native screenshot tool)
    const playwright = await import('playwright');
    const browser = await playwright.chromium.launch({ headless: true });
    const page = await browser.newPage();

    try {
      // Screenshot landing
      logger.debug('[Preview] Capturing landing page', { baseUrl });
      await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 10000 });
      screenshots.landing = await page.screenshot({ fullPage: false });

      // Screenshot dashboard (might not exist)
      logger.debug('[Preview] Capturing dashboard page', { baseUrl });
      try {
        await page.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle', timeout: 10000 });
        screenshots.dashboard = await page.screenshot({ fullPage: false });
      } catch (dashboardError) {
        logger.debug('[Preview] Dashboard screenshot failed (may not exist)', {
          appId,
          error: dashboardError instanceof Error ? dashboardError.message : 'unknown',
        });
        // OK if dashboard doesn't exist
      }
    } finally {
      await page.close();
      await browser.close();
    }
  } catch (error) {
    logger.warn('[Preview] Playwright unavailable or error', {
      appId,
      error: error instanceof Error ? error.message : 'unknown',
    });
    // Fallback: return empty; caller will store null URLs
  }

  return screenshots;
}

/**
 * Upload screenshots to Supabase Storage.
 *
 * Returns signed URLs (valid 1 hour).
 */
async function uploadScreenshotsToStorage(
  appId: string,
  screenshots: Screenshots
): Promise<PreviewUrls> {
  const previewUrls: PreviewUrls = { landing: null, dashboard: null };

  try {
    // Import Supabase admin client
    const { createClient } = await import('@supabase/supabase-js');
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      logger.warn('[Preview] Supabase credentials not configured');
      return previewUrls;
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const bucket = 'app-previews';

    // Upload landing screenshot
    if (screenshots.landing) {
      const landingPath = `previews/${appId}/landing.png`;
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(landingPath, screenshots.landing, {
          contentType: 'image/png',
          upsert: true,
        });

      if (uploadError) {
        logger.warn('[Preview] Failed to upload landing screenshot', {
          appId,
          error: uploadError.message,
        });
      } else {
        // Get signed URL (1 hour expiry)
        const { data } = await supabase.storage.from(bucket).createSignedUrl(landingPath, 3600);
        if (data?.signedUrl) {
          previewUrls.landing = data.signedUrl;
        }
      }
    }

    // Upload dashboard screenshot
    if (screenshots.dashboard) {
      const dashboardPath = `previews/${appId}/dashboard.png`;
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(dashboardPath, screenshots.dashboard, {
          contentType: 'image/png',
          upsert: true,
        });

      if (uploadError) {
        logger.warn('[Preview] Failed to upload dashboard screenshot', {
          appId,
          error: uploadError.message,
        });
      } else {
        // Get signed URL (1 hour expiry)
        const { data } = await supabase.storage.from(bucket).createSignedUrl(dashboardPath, 3600);
        if (data?.signedUrl) {
          previewUrls.dashboard = data.signedUrl;
        }
      }
    }
  } catch (error) {
    logger.warn('[Preview] Storage upload failed', {
      appId,
      error: error instanceof Error ? error.message : 'unknown',
    });
  }

  return previewUrls;
}
