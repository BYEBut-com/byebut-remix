import { describe, expect, it } from 'vitest';

import { matchVoiceCommand } from './VoiceCommandRegistry';

describe('matchVoiceCommand', () => {
  it('requires the wake phrase and matches Spanish commands without accent sensitivity', () => {
    expect(matchVoiceCommand('Hola ByeBut, mostrar metricas')?.id).toBe('open-metrics');
    expect(matchVoiceCommand('mostrar métricas')).toBeNull();
  });

  it('does not match partial or unrelated commands', () => {
    expect(matchVoiceCommand('Hola ByeBut, abrir terminal')).toBeNull();
    expect(matchVoiceCommand('Hola ByeBut, buscar archivos ahora')).toBeNull();
    expect(matchVoiceCommand('Hola ByeBut, analizar workflow de ejemplo', false)).toBeNull();
  });
});
