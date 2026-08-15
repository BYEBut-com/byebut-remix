/**
 * Integration test for Rust Sidecar Bridge
 * 
 * This test verifies that the Node.js backend can communicate with the Rust sidecar.
 * Includes auto-start mechanism in beforeAll hook to launch the rust-sidecar binary
 * if it is not already running on http://127.0.0.1:8080.
 * 
 * Run with: npm test -- rustBridge.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import { RustSidecarBridge } from './rustBridge.js';

describe('RustSidecarBridge Integration', () => {
  const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
  let bridge: RustSidecarBridge;
  let sidecarProcess: ChildProcess | null = null;
  let isSidecarAvailable = false;

  beforeAll(async () => {
    bridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
      timeout: 3000,
      metricsEnabled: true,
    });

    // Check if sidecar is already running
    try {
      await bridge.healthCheck();
      isSidecarAvailable = true;
      console.log('[Test Setup] Existing Rust sidecar detected at', RUST_SIDECAR_URL);
    } catch {
      console.log('[Test Setup] Rust sidecar not running. Attempting auto-start via cargo run...');
      
      try {
        const sidecarDir = path.resolve(process.cwd(), 'rust-sidecar');
        sidecarProcess = spawn('cargo', ['run'], {
          cwd: sidecarDir,
          stdio: 'ignore',
          detached: false,
        });

        // Wait up to 15 seconds for sidecar to start
        const startTime = Date.now();
        while (Date.now() - startTime < 15000) {
          try {
            await new Promise((r) => setTimeout(r, 1000));
            await bridge.healthCheck();
            isSidecarAvailable = true;
            console.log('[Test Setup] Rust sidecar successfully started in background.');
            break;
          } catch {
            // Still booting
          }
        }
      } catch (err) {
        console.warn('[Test Setup] Failed to auto-start rust-sidecar (cargo may not be installed in environment):', err);
      }
    }
  }, 20000);

  afterAll(async () => {
    if (sidecarProcess && !sidecarProcess.killed) {
      console.log('[Test Teardown] Terminating auto-started Rust sidecar process...');
      sidecarProcess.kill('SIGTERM');
    }
  });

  describe('Online Integration (when sidecar available)', () => {
    it('should perform health check successfully when sidecar is active', async () => {
      if (!isSidecarAvailable) {
        console.log('Skipping online test: sidecar process not running');
        return;
      }

      const health = await bridge.healthCheck();
      expect(health).toBeDefined();
    });
  });

  describe('Health Check Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.healthCheck()).rejects.toThrow();
    });
  });

  describe('Swarm Status Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmStatus('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Decisions Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmDecisions('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Autonomy Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmAutonomy('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Dispatch Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      const event = {
        event_type: 'curfew_check',
        device_id: 'device_123',
        action: 'parent_pause',
        timestamp: Date.now(),
      };

      await expect(offlineBridge.dispatchSwarmEvent('test_family', event)).rejects.toThrow();
    });
  });

  describe('Decision Feedback Offline Fallback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.approveSwarmDecision('test_family', 'test-decision-id')).rejects.toThrow();
    });

    it('should fail gracefully when submitting feedback', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.submitSwarmDecisionFeedback('test_family', 'test-decision-id', 5, 'Great decision')).rejects.toThrow();
    });
  });

  describe('Metrics', () => {
    it('should track request metrics', async () => {
      bridge.resetMetrics();
      
      const metrics = bridge.getMetrics();
      
      expect(metrics.totalRequests).toBe(0);
      expect(metrics.successfulRequests).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle timeout gracefully', async () => {
      const slowBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1, // 1ms timeout - will fail
      });

      await expect(slowBridge.getSwarmStatus('test_family')).rejects.toThrow();
    });
  });
});
