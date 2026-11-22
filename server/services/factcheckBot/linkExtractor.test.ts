import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import axios from 'axios';
import { extractUrls, fetchUrlText, resolveVerificationText } from './linkExtractor.js';

vi.mock('axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const mockedGet = vi.mocked(axios.get);

describe('FactCheckBot linkExtractor', () => {
  beforeEach(() => mockedGet.mockReset());

  it('extrae URLs únicas, saca puntuación final y limita a 2', () => {
    const urls = extractUrls(
      'mirá https://a.com/x. y https://b.com/y, también https://a.com/x! y https://c.com/z https://d.com/w'
    );
    expect(urls).toEqual(['https://a.com/x', 'https://b.com/y']);
  });

  it('sin URLs devuelve texto plano', async () => {
    const r = await resolveVerificationText({ text: 'el desempleo fue 5%' });
    expect(r.fromLink).toBe(false);
    expect(r.text).toContain('desempleo');
  });

  it('con URL fetchea y combina con texto del usuario', async () => {
    mockedGet.mockResolvedValueOnce({
      data: '<html><body><article><p>' + 'contenido '.repeat(30) + '</p></article></body></html>',
      headers: { 'content-type': 'text/html' },
    });
    const r = await resolveVerificationText({
      text: 'es verdad esto? https://news.com/articulo',
    });
    expect(r.fromLink).toBe(true);
    expect(r.text).toContain('Fuente: https://news.com/articulo');
    expect(r.text).toContain('es verdad esto?');
  });

  it('si el fetch falla usa el texto del mensaje', async () => {
    mockedGet.mockRejectedValueOnce(new Error('timeout'));
    const r = await resolveVerificationText({ text: 'mirá https://dead.com/x' });
    expect(r.fromLink).toBe(false);
    expect(r.text).toContain('dead.com');
  });

  it('fetchUrlText rechaza contenido muy corto', async () => {
    mockedGet.mockResolvedValueOnce({
      data: '<html><body>ok</body></html>',
      headers: { 'content-type': 'text/html' },
    });
    await expect(fetchUrlText('https://x.com')).rejects.toThrow('insuficiente');
  });
});
