import { describe, it, expect } from 'vitest';
import { parseCommand } from './commands.js';

describe('FactCheckBot commands', () => {
  it('parsea /start', () => {
    expect(parseCommand('/start')).toEqual({ cmd: 'start', args: '' });
  });

  it('parsea /ayuda y /help', () => {
    expect(parseCommand('/ayuda')?.cmd).toBe('help');
    expect(parseCommand('/help')?.cmd).toBe('help');
  });

  it('parsea /verificar con args', () => {
    const r = parseCommand('/verificar la inflación fue 4.9%');
    expect(r?.cmd).toBe('verify');
    expect(r?.args).toContain('inflación');
  });

  it('tolera @botname de Telegram', () => {
    expect(parseCommand('/ayuda@byebut_factcheck_bot')?.cmd).toBe('help');
  });

  it('devuelve null para texto normal y comandos desconocidos', () => {
    expect(parseCommand('la inflación fue 4.9%')).toBeNull();
    expect(parseCommand('/foo bar')).toBeNull();
    expect(parseCommand('')).toBeNull();
  });
});
