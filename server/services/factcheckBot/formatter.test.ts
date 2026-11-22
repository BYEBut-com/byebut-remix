import { describe, it, expect } from 'vitest';
import {
  formatReport,
  formatUpsell,
  formatWelcome,
  formatHelp,
} from './formatter.js';
import type { FactCheckReport } from './types.js';

describe('FactCheckBot formatter', () => {
  it('formatea reporte con veredictos e iconos', () => {
    const report: FactCheckReport = {
      status: 'ok',
      country: 'uy',
      claims: [
        {
          claim: 'La inflación de Uruguay fue 4.9%',
          verdict: 'supported',
          confidence: 0.8,
          evidence: [{ source: 'INE Uruguay', snippet: 'IPC 4.9%' }],
        },
        {
          claim: 'El desempleo bajó a 5%',
          verdict: 'contradicted',
          confidence: 0.9,
        },
      ],
    };
    const out = formatReport(report);
    expect(out).toContain('2 afirmaciones verificadas');
    expect(out).toContain('✅');
    expect(out).toContain('❌');
    expect(out).toContain('Verdadero');
    expect(out).toContain('Falso');
    expect(out).toContain('INE Uruguay');
    expect(out).toContain('byebut.com/factcheck');
  });

  it('responde honesto cuando no hay claims', () => {
    const out = formatReport({ status: 'ok', claims: [] });
    expect(out).toContain('no encontré afirmaciones');
  });

  it('trunca claims largos', () => {
    const long = 'x'.repeat(500);
    const out = formatReport({
      status: 'ok',
      claims: [{ claim: long, verdict: 'supported', confidence: 0.5 }],
    });
    expect(out.length).toBeLessThan(4100);
    expect(out).toContain('...');
  });

  it('upsell incluye límite y link', () => {
    const out = formatUpsell(5, 5);
    expect(out).toContain('5/5');
    expect(out).toContain('/factcheck');
  });

  it('welcome y help mencionan uso y comandos', () => {
    expect(formatWelcome()).toContain('/ayuda');
    expect(formatHelp()).toContain('/verificar');
  });
});
