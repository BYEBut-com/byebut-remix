import { describe, it, expect } from 'vitest';
import { assess, validateEvidence } from './engine.js';
import { getStandard, getLocalNorm, listStandards } from './catalog.js';
import { canonicalJson, sha256Hex } from '../ipTrust.js';

const HASH = 'a'.repeat(64);

describe('norms catalog', () => {
  it('expone ISO/IEC 17025 con cláusulas y checks', () => {
    const std = getStandard('iso-iec-17025');
    expect(std).not.toBeNull();
    expect(std!.clauses.length).toBeGreaterThan(15);
    expect(std!.clauses.every((c) => c.checks.length > 0)).toBe(true);
  });

  it('resuelve normas locales por país (dos niveles)', () => {
    expect(getLocalNorm('UY')?.norm_name).toBe('UNIT-ISO');
    expect(getLocalNorm('uy')?.certifier).toBe('UNIT/LSQA'); // case-insensitive
    expect(getLocalNorm('AR')?.norm_name).toBe('IRAM-ISO');
    expect(getLocalNorm('BR')?.certifier).toBe('INMETRO');
    expect(getLocalNorm('CO')?.norm_name).toBe('NTC-ISO');
    expect(getLocalNorm('XX')).toBeNull();
  });
});

describe('norms engine — assess', () => {
  it('sin evidencia → todo pending, score 0', () => {
    const r = assess({ standard_id: 'iso-iec-17025', country: 'UY' });
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    expect(r.readiness_score).toBe(0);
    expect(r.mandatory_score).toBe(0);
    expect(r.checks_pass).toBe(0);
    expect(r.checks_pending).toBe(r.checks_total);
    expect(r.clauses_total).toBe(r.clauses.length);
    expect(r.local_norm?.norm_name).toBe('UNIT-ISO');
    expect(r.pack_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('evidencia pass cubre checks de la cláusula', () => {
    const r = assess({
      standard_id: 'iso-iec-17025',
      country: 'AR',
      org_id: 'lab-001',
      evidence: [
        { clause_id: '4.1', status: 'pass', doc_hash: HASH },
        { clause_id: '5.2', status: 'pass', url: 'https://lab.example.com/training' },
      ],
    });
    if ('error' in r) throw new Error(r.error);
    const c41 = r.clauses.find((c) => c.clause_id === '4.1')!;
    expect(c41.status).toBe('pass'); // 4.1 tiene 2 checks, ambos cubiertos por evidencia a nivel cláusula
    const c52 = r.clauses.find((c) => c.clause_id === '5.2')!;
    expect(c52.checks.every((c) => c.status === 'pass')).toBe(true);
    expect(r.checks_pass).toBe(4); // 2 checks de 4.1 + 2 de 5.2
    expect(r.readiness_score).toBeGreaterThan(0);
    expect(r.local_norm?.norm_name).toBe('IRAM-ISO');
    expect(r.org_id).toBe('lab-001');
  });

  it('evidencia fail marca la cláusula como fail', () => {
    const r = assess({
      standard_id: 'iso-iec-17025',
      country: 'UY',
      evidence: [{ clause_id: '5.4', status: 'fail', note: 'equipo sin calibrar' }],
    });
    if ('error' in r) throw new Error(r.error);
    const c54 = r.clauses.find((c) => c.clause_id === '5.4')!;
    expect(c54.status).toBe('fail');
    expect(r.checks_fail).toBe(2);
  });

  it('check_id específico no contamina otros checks de la cláusula', () => {
    const r = assess({
      standard_id: 'iso-iec-17025',
      country: 'UY',
      evidence: [
        {
          clause_id: '4.1',
          check_id: '4.1.impartiality_statement',
          status: 'pass',
          doc_hash: HASH,
        },
      ],
    });
    if ('error' in r) throw new Error(r.error);
    const c41 = r.clauses.find((c) => c.clause_id === '4.1')!;
    const specific = c41.checks.find((c) => c.check_id === '4.1.impartiality_statement')!;
    const other = c41.checks.find((c) => c.check_id === '4.1.conflict_register')!;
    expect(specific.status).toBe('pass');
    expect(other.status).toBe('pending');
    expect(c41.status).toBe('pending'); // cobertura parcial ≠ pass
  });

  it('pack_hash es determinista y excluye generated_at', () => {
    const input = {
      standard_id: 'iso-iec-17025',
      country: 'BR',
      evidence: [{ clause_id: '7.1', status: 'pass' as const, doc_hash: HASH }],
    };
    const r1 = assess(input);
    const r2 = assess(input);
    if ('error' in r1 || 'error' in r2) throw new Error('unexpected');
    expect(r1.pack_hash).toBe(r2.pack_hash);
    // generated_at puede coincidir si ambos assess corren en el mismo
    // milisegundo — lo que importa es que sea ISO válido y quede fuera
    // del hash (demostrado por la igualdad de pack_hash de arriba).
    // Reproducción manual del hash canónico
    const { pack_hash, generated_at, ...core } = r1;
    expect(sha256Hex(canonicalJson(core))).toBe(pack_hash);
    expect(generated_at).toBeDefined();
  });

  it('estándar desconocido y país vacío → error', () => {
    expect('error' in assess({ standard_id: 'iso-inexistente', country: 'UY' })).toBe(true);
    expect('error' in assess({ standard_id: 'iso-iec-17025', country: '' })).toBe(true);
  });

  it('evidencia inválida → error con detalles', () => {
    const r = assess({
      standard_id: 'iso-iec-17025',
      country: 'UY',
      evidence: [{ clause_id: 'abc', status: 'pass', doc_hash: 'zz' } as never],
    });
    expect('error' in r && r.error).toBe('invalid_evidence');
  });
});

describe('validateEvidence', () => {
  it('pass sin doc_hash ni url → error de evidencia no referenciable', () => {
    const errors = validateEvidence([{ clause_id: '4.1', status: 'pass' }]);
    expect(errors.length).toBe(1);
    expect(errors[0]).toContain('no referenciable');
  });
  it('pending sin referencia es válido', () => {
    expect(validateEvidence([{ clause_id: '4.1', status: 'pending' }])).toHaveLength(0);
  });
});

describe('standardsSummary', () => {
  it('lista estándares con conteos', async () => {
    const { standardsSummary } = await import('./engine.js');
    const list = standardsSummary();
    expect(list).toHaveLength(listStandards().length);
    expect(list[0]).toMatchObject({ id: 'iso-iec-17025' });
    expect(list[0]!.checks).toBeGreaterThan(20);
  });
});
