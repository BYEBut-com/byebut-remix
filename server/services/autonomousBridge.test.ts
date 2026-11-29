import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutonomousBridge } from './autonomousBridge.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('AutonomousBridge', () => {
  it('uses RUST_SIDECAR_URL for auto-discovery requests', async () => {
    vi.stubEnv('RUST_SIDECAR_URL', 'http://127.0.0.1:8088');
    const response = {
      task_id: 'task-1',
      subagent: 'discovery',
      success: true,
      result: {},
      error: null,
      execution_time_ms: 1,
    };
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: response } as never);

    await new AutonomousBridge().autoDiscover();

    expect(post).toHaveBeenCalledWith(
      'http://127.0.0.1:8088/api/v1/autonomous/auto-discover',
      { target_path: '.' },
      expect.objectContaining({ timeout: 60000 })
    );
  });

  it('sends an explicit empty prediction context accepted by the Rust request schema', async () => {
    const post = vi
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { execution_id: 'execution-1', status: 'started', message: 'Started' } } as never);

    await new AutonomousBridge('http://127.0.0.1:8080').createFullStack({
      goal: 'Create an app',
      template: 'wellness',
      app_name: 'Example',
      description: 'Example app',
      features: [],
      auto_fix_debt: true,
      run_tests: true,
      generate_tests: true,
    });

    expect(post).toHaveBeenCalledWith(
      'http://127.0.0.1:8080/api/v1/autonomous/full-stack-create',
      expect.objectContaining({ prediction_context: null }),
      expect.objectContaining({ timeout: 30000 })
    );
  });
});
