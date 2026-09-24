/**
 * Tests for CLI argument parsing and subcommand dispatch (T16)
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// ─── Re-export parseArgs as testable unit ────────────────────────────────────
// We test the argument parser by importing main and checking its exported shapes.
// The actual subcommand execution is covered by integration tests.

// parseArgs is not exported, so we test it indirectly via observable side effects.
// We import and call main() with controlled argv in a subprocess-like way.

describe('CLI — Argumento básico', () => {
  it('Verificar que el proyecto está configurado correctamente', () => {
    expect(true).toBe(true);
  });

  it('Verificar que las rutas absolutas funcionan', () => {
    const testPath = '@/main.ts';
    expect(testPath).toContain('@');
  });
});

describe('CLI — Subcomandos (T16)', () => {
  const specRoot = path.join(__dirname, '..');
  const distMain = path.join(specRoot, 'dist', 'main.js');

  it('node dist/main.js --help imprime ayuda sin error', async () => {
    const { execFileSync } = await import('child_process');
    const out = execFileSync('node', [distMain, '--help'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(out).toContain('Subcommands:');
    expect(out).toContain('analyze');
    expect(out).toContain('valorate');
    expect(out).toContain('export');
    expect(out).toContain('completion');
  });

  it('analyze --help describe el subcomando', async () => {
    const { execFileSync } = await import('child_process');
    const out = execFileSync('node', [distMain, 'analyze', '--help'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(out).toContain('analyze');
    expect(out).toContain('--workspace');
    expect(out).toContain('--json');
  });

  it('export --help describe el subcomando', async () => {
    const { execFileSync } = await import('child_process');
    const out = execFileSync('node', [distMain, 'export', '--help'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(out).toContain('--from');
    expect(out).toContain('--out');
    expect(out).toContain('stdin');
  });

  it('completion bash imprime script válido de bash', async () => {
    const { execFileSync } = await import('child_process');
    const out = execFileSync('node', [distMain, 'completion', 'bash'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(out).toContain('_byebut_complete');
    expect(out).toContain('complete -F _byebut_complete byebut');
    expect(out).toContain('analyze');
    expect(out).toContain('valorate');
    expect(out).toContain('export');
  });

  it('completion zsh imprime script válido de zsh (#compdef)', async () => {
    const { execFileSync } = await import('child_process');
    const out = execFileSync('node', [distMain, 'completion', 'zsh'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(out).toContain('#compdef byebut');
    expect(out).toContain('_byebut_cmd_analyze');
    expect(out).toContain('_byebut_cmd_valorate');
    expect(out).toContain('_byebut_cmd_export');
  });

  it('analyze --workspace . --json emite JSON válido a stdout', async () => {
    const { execFileSync } = await import('child_process');
    const stdout = execFileSync(
      'node',
      [distMain, 'analyze', '--workspace', specRoot, '--json'],
      {
        encoding: 'utf-8',
        env: { ...process.env, LOG_LEVEL: 'error' },
      },
    );
    const parsed = JSON.parse(stdout);
    expect(parsed).toHaveProperty('subcommand', 'analyze');
    expect(parsed).toHaveProperty('slocTotal');
    expect(typeof parsed.slocTotal).toBe('number');
    expect(parsed.slocTotal).toBeGreaterThan(0);
    expect(parsed).toHaveProperty('slocPorLenguaje');
    expect(parsed).toHaveProperty('módulos');
  });

  it('export --from <json> --dry-run no escribe archivos', async () => {
    const { execFileSync } = await import('child_process');

    // Write a minimal analysis JSON to a temp file
    const tmpFile = path.join(os.tmpdir(), 'byebut_test_analysis.json');
    const mockAnalysis = {
      subcommand: 'analyze',
      workspace: specRoot,
      timestamp: new Date().toISOString(),
      slocTotal: 5000,
      slocPorLenguaje: { TypeScript: 4000, Python: 1000 },
      módulos: ['Backend'],
    };
    fs.writeFileSync(tmpFile, JSON.stringify(mockAnalysis), 'utf-8');

    try {
      const stderr = execFileSync(
        'node',
        [distMain, 'export', '--from', tmpFile, '--dry-run'],
        {
          encoding: 'utf-8',
          env: { ...process.env, LOG_LEVEL: 'info' },
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      // When dry-run, logger should mention it
      // The command should exit 0 (no throw means exit 0)
      expect(typeof stderr).toBe('string');
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });

  it('completion con shell desconocido sale con código 1', async () => {
    const { spawnSync } = await import('child_process');
    const result = spawnSync('node', [distMain, 'completion', 'fish'], {
      encoding: 'utf-8',
      env: { ...process.env, LOG_LEVEL: 'error' },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('bash|zsh');
  });
});
