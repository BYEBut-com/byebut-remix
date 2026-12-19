import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { lookup } from 'node:dns/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('axios', () => ({
  default: { post: vi.fn(), get: vi.fn() },
}));
vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(),
}));

const mockedPost = vi.mocked(axios.post);
const mockedGet = vi.mocked(axios.get);
const mockedLookup = vi.mocked(lookup);

const PUBLIC_IP = { address: '93.184.216.34', family: 4 };

let bench: typeof import('./benchRunner.js');
let runsDir: string;

beforeEach(async () => {
  runsDir = mkdtempSync(join(tmpdir(), 'bench-runs-'));
  vi.stubEnv('BENCH_RUNS_DIR', runsDir);
  delete process.env.BENCH_ALLOW_PRIVATE_TARGETS;
  vi.resetModules();
  bench = await import('./benchRunner.js');
  mockedLookup.mockResolvedValue([PUBLIC_IP] as any);
  mockedPost.mockReset();
  mockedGet.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(runsDir, { recursive: true, force: true });
});

describe('BENCH_SUITES', () => {
  it('expone smoke (3 items) y standard (8 items) versionadas latency_v1', () => {
    expect(bench.BENCH_SUITES.smoke.items).toHaveLength(3);
    expect(bench.BENCH_SUITES.standard.items).toHaveLength(8);
    expect(bench.BENCH_SUITES.smoke.version).toBe('latency_v1');
    expect(bench.BENCH_SUITES.standard.version).toBe('latency_v1');
    expect(bench.BENCH_SUITES.quality.version).toBe('gt_v1');
    expect(bench.BENCH_SUITES.quality.items.length).toBeGreaterThanOrEqual(5);
    for (const i of bench.BENCH_SUITES.quality.items) {
      expect(i.checks?.length).toBeGreaterThan(0);
    }
    for (const suite of Object.values(bench.BENCH_SUITES)) {
      const ids = suite.items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const i of suite.items) {
        expect(i.prompt.trim().length).toBeGreaterThan(0);
        expect(i.temperature).toBe(0);
        expect(i.max_tokens).toBeGreaterThan(0);
      }
    }
  });

  it('gt_v2 es corpus rotado: versión distinta, checks en todos los items, prompts diferentes a gt_v1', () => {
    const v2 = bench.BENCH_QUALITY_V2;
    expect(v2.version).toBe('gt_v2');
    expect(v2.items.length).toBeGreaterThanOrEqual(5);
    for (const i of v2.items) {
      expect(i.checks?.length).toBeGreaterThan(0);
    }
    const promptsV1 = new Set(bench.BENCH_SUITES.quality.items.map((i) => i.prompt));
    for (const i of v2.items) {
      expect(promptsV1.has(i.prompt)).toBe(false);
    }
    expect(bench.resolveBenchSuite('quality')).toBe(bench.BENCH_SUITES.quality);
    expect(bench.resolveBenchSuite('quality', 'gt_v1')).toBe(bench.BENCH_SUITES.quality);
    expect(bench.resolveBenchSuite('quality', 'gt_v2')).toBe(v2);
    expect(bench.resolveBenchSuite('smoke', 'gt_v2')).toBe(bench.BENCH_SUITES.smoke);
    expect(() => bench.resolveBenchSuite('quality', 'gt_v9')).toThrow();
  });
});

describe('BenchRunRequestSchema', () => {
  const valid = {
    target: {
      type: 'openai_compatible',
      base_url: 'https://api.example.com/v1',
      model: 'gpt-4o-mini',
      api_key: 'sk-test',
    },
  };

  it('acepta un body válido y defaultea suite=standard', () => {
    const r = bench.BenchRunRequestSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.suite).toBe('standard');
  });

  it('rechaza api_key >500 chars y campos extra', () => {
    expect(
      bench.BenchRunRequestSchema.safeParse({
        ...valid,
        target: { ...valid.target, api_key: 'x'.repeat(501) },
      }).success
    ).toBe(false);
    expect(bench.BenchRunRequestSchema.safeParse({ ...valid, hack: true }).success).toBe(false);
  });

  it('unión de targets: probe requiere http_endpoint y viceversa', () => {
    const probeBody = {
      target: { type: 'http_endpoint', base_url: 'https://status.example.com', path: '/health' },
      suite: 'probe',
    };
    expect(bench.BenchRunRequestSchema.safeParse(probeBody).success).toBe(true);
    // http_endpoint con suite de prompts → inválido
    expect(bench.BenchRunRequestSchema.safeParse({ ...probeBody, suite: 'standard' }).success).toBe(
      false
    );
    // openai_compatible con suite probe → inválido
    expect(bench.BenchRunRequestSchema.safeParse({ ...valid, suite: 'probe' }).success).toBe(false);
    // http_endpoint sin path ni expected_status → válido (defaults)
    expect(
      bench.BenchRunRequestSchema.safeParse({
        target: { type: 'http_endpoint', base_url: 'https://example.com' },
        suite: 'probe',
      }).success
    ).toBe(true);
    // path que no empieza con / → inválido
    expect(
      bench.BenchRunRequestSchema.safeParse({
        target: { type: 'http_endpoint', base_url: 'https://example.com', path: 'health' },
        suite: 'probe',
      }).success
    ).toBe(false);
  });

  it('suite_version solo aplica a quality con gt_v1|gt_v2', () => {
    const q = { ...valid, suite: 'quality' };
    expect(bench.BenchRunRequestSchema.safeParse({ ...q, suite_version: 'gt_v2' }).success).toBe(
      true
    );
    expect(bench.BenchRunRequestSchema.safeParse({ ...q, suite_version: 'gt_v9' }).success).toBe(
      false
    );
    expect(
      bench.BenchRunRequestSchema.safeParse({ ...valid, suite_version: 'gt_v2' }).success
    ).toBe(false);
    expect(
      bench.BenchRunRequestSchema.safeParse({
        target: { type: 'http_endpoint', base_url: 'https://example.com' },
        suite: 'probe',
        suite_version: 'gt_v2',
      }).success
    ).toBe(false);
  });
});

describe('gradeContent (checks deterministas gt_v1)', () => {
  it('exact / contains / not_contains / json_valid / regex / max_words', () => {
    expect(bench.gradeContent('READY', [{ type: 'exact', value: 'READY' }]).passed).toBe(1);
    expect(bench.gradeContent('  READY  ', [{ type: 'exact', value: 'READY' }]).passed).toBe(1);
    expect(bench.gradeContent('ready', [{ type: 'exact', value: 'READY' }]).passed).toBe(0);
    expect(
      bench.gradeContent('La respuesta es 42.', [{ type: 'contains', value: '42' }]).passed
    ).toBe(1);
    expect(
      bench.gradeContent('banana split', [{ type: 'not_contains', value: 'banana' }]).passed
    ).toBe(0);
    expect(bench.gradeContent('{"a":1}', [{ type: 'json_valid' }]).passed).toBe(1);
    expect(bench.gradeContent('[1,2]', [{ type: 'json_valid' }]).passed).toBe(0);
    expect(bench.gradeContent('no json', [{ type: 'json_valid' }]).passed).toBe(0);
    expect(
      bench.gradeContent('red', [{ type: 'regex', value: '^(red|blue|yellow)$' }]).passed
    ).toBe(1);
    expect(
      bench.gradeContent('one two three four five', [{ type: 'max_words', value: '3' }]).passed
    ).toBe(0);
    expect(bench.gradeContent('one two', [{ type: 'max_words', value: '3' }]).passed).toBe(1);
  });

  it('reporta failed con labels de check', () => {
    const g = bench.gradeContent('hola', [
      { type: 'exact', value: 'READY' },
      { type: 'contains', value: 'hola' },
    ]);
    expect(g).toEqual({ passed: 1, total: 2, failed: ['0:exact:READY'] });
  });
});

describe('assertPublicTargetUrl / isPublicIp (SSRF guard)', () => {
  it('exige https sin BENCH_ALLOW_PRIVATE_TARGETS', async () => {
    await expect(bench.assertPublicTargetUrl('http://api.example.com')).rejects.toMatchObject({
      code: 'invalid_target',
    });
  });

  it('con BENCH_ALLOW_PRIVATE_TARGETS=1 permite http', async () => {
    vi.stubEnv('BENCH_ALLOW_PRIVATE_TARGETS', '1');
    const url = await bench.assertPublicTargetUrl('http://localhost:11434/v1');
    expect(url.hostname).toBe('localhost');
  });

  it('rechaza credenciales en la URL', async () => {
    await expect(
      bench.assertPublicTargetUrl('https://user:pass@api.example.com')
    ).rejects.toMatchObject({ code: 'invalid_target' });
  });

  it('rechaza hosts que resuelven a IPs privadas (DNS rebinding check)', async () => {
    for (const ip of ['10.1.2.3', '192.168.0.1', '169.254.169.254', '127.0.0.1', '::1']) {
      mockedLookup.mockResolvedValue([{ address: ip, family: ip.includes(':') ? 6 : 4 }] as any);
      await expect(bench.assertPublicTargetUrl('https://evil.example.com')).rejects.toMatchObject({
        code: 'ssrf_blocked',
      });
    }
  });

  it('rechaza si ALGUNA IP de las resueltas es privada', async () => {
    mockedLookup.mockResolvedValue([PUBLIC_IP, { address: '172.16.0.1', family: 4 }] as any);
    await expect(bench.assertPublicTargetUrl('https://mixed.example.com')).rejects.toMatchObject({
      code: 'ssrf_blocked',
    });
  });

  it('acepta un host público https', async () => {
    const url = await bench.assertPublicTargetUrl('https://api.example.com/v1/');
    expect(url.hostname).toBe('api.example.com');
  });

  it('isPublicIp cubre rangos IPv4/IPv6', () => {
    expect(bench.isPublicIp('8.8.8.8')).toBe(true);
    expect(bench.isPublicIp('192.168.1.1')).toBe(false);
    expect(bench.isPublicIp('10.0.0.1')).toBe(false);
    expect(bench.isPublicIp('127.0.0.1')).toBe(false);
    expect(bench.isPublicIp('169.254.169.254')).toBe(false);
    expect(bench.isPublicIp('100.64.0.1')).toBe(false);
    expect(bench.isPublicIp('224.0.0.1')).toBe(false);
    expect(bench.isPublicIp('::1')).toBe(false);
    expect(bench.isPublicIp('::ffff:10.0.0.1')).toBe(false);
    expect(bench.isPublicIp('fd00::1')).toBe(false);
    expect(bench.isPublicIp('fe80::1')).toBe(false);
    expect(bench.isPublicIp('2606:4700:4700::1111')).toBe(true);
  });
});

describe('runBenchSuite', () => {
  const target = {
    type: 'openai_compatible' as const,
    base_url: 'https://bench.example.com/v1',
    model: 'test-model',
    api_key: 'sk-secret-123',
    label: 'mi-endpoint',
  };

  const okResponse = {
    status: 200,
    data: {
      model: 'test-model',
      choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    },
  };

  it('success path: success_rate 1, score 0-100 con breakdown de 3 componentes', async () => {
    mockedPost.mockResolvedValue(okResponse as any);
    const result = await bench.runBenchSuite({ target, suite: 'smoke', run_id: 'r1' });
    expect(result.status).toBe('completed');
    expect(result.aggregates.items_total).toBe(3);
    expect(result.aggregates.items_ok).toBe(3);
    expect(result.aggregates.success_rate).toBe(1);
    expect(result.score).not.toBeNull();
    expect(result.score!).toBeGreaterThanOrEqual(0);
    expect(result.score!).toBeLessThanOrEqual(100);
    expect(result.score_breakdown).not.toBeNull();
    expect(result.score_breakdown!.availability.weight).toBe(30);
    expect(result.score_breakdown!.speed.weight).toBe(40);
    expect(result.score_breakdown!.tokens_efficiency.weight).toBe(30);
    // El request salió con el Bearer del target pero el resultado no lo filtra.
    const callHeaders = (mockedPost.mock.calls[0][2] as any).headers;
    expect(callHeaders.Authorization).toBe('Bearer sk-secret-123');
    expect(JSON.stringify(result)).not.toContain('sk-secret-123');
    // La api_key tampoco queda en target descriptor persistido.
    expect(result.target).not.toHaveProperty('api_key');
  });

  it('failure path: items ok:false y success_rate < 1', async () => {
    mockedPost.mockRejectedValue(new Error('boom'));
    const result = await bench.runBenchSuite({ target, suite: 'smoke', run_id: 'r2' });
    expect(result.aggregates.items_ok).toBe(0);
    expect(result.aggregates.success_rate).toBe(0);
    expect(result.items.every((i) => !i.ok)).toBe(true);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('respeta el SSRF guard aunque el caller no haya validado', async () => {
    mockedLookup.mockResolvedValue([{ address: '10.0.0.9', family: 4 }] as any);
    await expect(
      bench.runBenchSuite({
        target: { ...target, base_url: 'https://internal.example.com' },
        suite: 'smoke',
        run_id: 'r3',
      })
    ).rejects.toMatchObject({ code: 'ssrf_blocked' });
    expect(mockedPost).not.toHaveBeenCalled();
  });
});

describe('runBenchSuite — quality suite (gt_v1)', () => {
  const target = {
    type: 'openai_compatible' as const,
    base_url: 'https://bench.example.com/v1',
    model: 'test-model',
    api_key: 'sk-secret-123',
  };

  it('quality suite: gradea checks deterministas y usa rubric gt_v1', async () => {
    // Respuestas que pasan/fallan checks conocidos del suite gt_v1.
    const answers = [
      'READY', // exact ✅
      '42', // contains ✅
      '{"city":"Montevideo","population":1300000}', // json_valid ✅
      'blue', // regex ✅
      'API is application programming interface.', // max_words 10 → 5 ✅ (contains? no check)
      'Hola, ¿cómo estás?', // not_contains banana ✅
    ];
    let i = 0;
    mockedPost.mockImplementation(async () => {
      const content = answers[i] ?? 'x';
      i += 1;
      return {
        status: 200,
        data: {
          model: 'test-model',
          choices: [{ message: { content }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 5 },
        },
      } as any;
    });
    const result = await bench.runBenchSuite({ target, suite: 'quality', run_id: 'rq' });
    expect(result.suite_version).toBe('gt_v1');
    expect(result.items.every((it) => it.quality)).toBe(true);
    expect(result.score_breakdown!.quality.weight).toBe(60);
    expect(result.score_breakdown!.availability.weight).toBe(20);
    expect(result.score_breakdown!.speed.weight).toBe(20);
    // max_words item: 'API is application programming interface.' = 6 palabras? contar: API(1) is2 application3 programming4 interface5 → 5? en realidad "API is application programming interface." → tokens: API,is,application,programming,interface. = 5 ≤ 10 ✅
    expect(result.aggregates.items_ok).toBe(6);
  });

  it('quality suite: respuestas malas bajan el score de quality', async () => {
    mockedPost.mockResolvedValue({
      status: 200,
      data: {
        model: 'test-model',
        choices: [{ message: { content: 'banana banana banana' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 5 },
      },
    } as any);
    const result = await bench.runBenchSuite({ target, suite: 'quality', run_id: 'rq2' });
    const q = result.score_breakdown!.quality;
    expect(q.score).toBeLessThan(60);
    expect(q.detail).toContain('checks');
  });

  it('quality suite gt_v2: corpus rotado fluye por suite_version', async () => {
    const answers = [
      'DONE', // exact ✅
      '72', // contains ✅
      '{"country":"Uruguay","currency":"UYU"}', // json_valid ✅
      'apple', // regex ✅
      'A database stores structured data.', // 6 palabras ≤ 8 ✅
      'Merci beaucoup!', // not_contains 'merci' → falla (case-insensitive) — honesto
    ];
    let i = 0;
    mockedPost.mockImplementation(async () => {
      const content = answers[i] ?? 'x';
      i += 1;
      return {
        status: 200,
        data: {
          model: 'test-model',
          choices: [{ message: { content }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 5 },
        },
      } as any;
    });
    const result = await bench.runBenchSuite({
      target,
      suite: 'quality',
      suite_version: 'gt_v2',
      run_id: 'rq-v2',
    });
    expect(result.suite_version).toBe('gt_v2');
    expect(result.items).toHaveLength(6);
    // 5/6 checks pasan (el not_contains 'merci' falla a propósito)
    expect(result.score_breakdown!.quality.score).toBeLessThan(60);
  });

  it('quality suite: request fallido/empty no regala checks por vacío', async () => {
    mockedPost.mockRejectedValue(new Error('boom'));
    const result = await bench.runBenchSuite({ target, suite: 'quality', run_id: 'rq3' });
    for (const it of result.items) {
      expect(it.quality?.passed).toBe(0);
      expect(it.quality?.total).toBeGreaterThan(0);
    }
    expect(result.score_breakdown!.quality.score).toBe(0);
  });
});

describe('runProbeSuite (F2 http_endpoint)', () => {
  const probeTarget = {
    type: 'http_endpoint' as const,
    base_url: 'https://status.example.com',
    path: '/health',
    expected_status: 200,
  };

  it('5 probes ok → score alto con rubric http_probe_v1', async () => {
    mockedGet.mockResolvedValue({ status: 200, data: 'ok' } as any);
    const result = await bench.runProbeSuite({ target: probeTarget, run_id: 'p1' });
    expect(result.suite).toBe('probe');
    expect(result.suite_version).toBe('http_probe_v1');
    expect(result.items).toHaveLength(5);
    expect(result.aggregates.items_ok).toBe(5);
    expect(result.score_breakdown!.availability.weight).toBe(60);
    expect(result.score_breakdown!.speed.weight).toBe(40);
    expect(result.target.path).toBe('/health');
    expect(result.target.expected_status).toBe(200);
    expect(mockedGet).toHaveBeenCalledTimes(5);
    expect(mockedGet.mock.calls[0][0] as string).toBe('https://status.example.com/health');
  });

  it('status distinto al esperado → ok:false y availability baja', async () => {
    mockedGet.mockResolvedValue({ status: 503, data: 'down' } as any);
    const result = await bench.runProbeSuite({ target: probeTarget, run_id: 'p2' });
    expect(result.aggregates.items_ok).toBe(0);
    expect(result.aggregates.success_rate).toBe(0);
    expect(result.score!).toBeLessThan(50);
    expect(result.items[0].error).toContain('status_503');
  });

  it('timeout de red → error controlado, no throw', async () => {
    const err = new Error('timeout') as any;
    err.code = 'ECONNABORTED';
    mockedGet.mockRejectedValue(err);
    const result = await bench.runProbeSuite({ target: probeTarget, run_id: 'p3' });
    expect(result.aggregates.items_ok).toBe(0);
    expect(result.items.every((i) => i.error === 'timeout')).toBe(true);
  });

  it('SSRF guard aplica también a probes', async () => {
    mockedLookup.mockResolvedValue([{ address: '192.168.1.1', family: 4 }] as any);
    await expect(
      bench.runProbeSuite({
        target: { ...probeTarget, base_url: 'https://internal.example.com' },
        run_id: 'p4',
      })
    ).rejects.toMatchObject({ code: 'ssrf_blocked' });
    expect(mockedGet).not.toHaveBeenCalled();
  });
});

describe('persistencia de runs', () => {
  it('writeBenchRun + getBenchRun roundtrip; inexistente → null', async () => {
    expect(await bench.getBenchRun('no-existe')).toBeNull();
    await bench.writeBenchRun({
      run_id: 'abc-123',
      organization_id: 'org-1',
      status: 'completed',
      suite: 'smoke',
      score: 87,
      created_at: new Date().toISOString(),
    });
    const run = await bench.getBenchRun('abc-123');
    expect(run?.organization_id).toBe('org-1');
    expect(run?.score).toBe(87);
  });

  it('listBenchRuns filtra por org y ordena por started_at desc', async () => {
    const base = {
      organization_id: 'org-1',
      status: 'completed' as const,
      created_at: '2026-01-01T00:00:00Z',
    };
    await bench.writeBenchRun({
      ...base,
      run_id: 'old',
      suite: 'smoke',
      aggregates: { started_at: '2026-01-01T00:00:00Z' } as any,
    });
    await bench.writeBenchRun({
      ...base,
      run_id: 'new',
      suite: 'standard',
      aggregates: { started_at: '2026-01-02T00:00:00Z' } as any,
    });
    await bench.writeBenchRun({
      ...base,
      run_id: 'other-org',
      organization_id: 'org-2',
      suite: 'smoke',
    });
    const runs = await bench.listBenchRuns('org-1', 10);
    expect(runs.map((r) => r.run_id)).toEqual(['new', 'old']);
  });
});
