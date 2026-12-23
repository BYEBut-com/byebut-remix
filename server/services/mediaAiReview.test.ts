import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeMedia } from './mediaAiReview.js';

describe('mediaAiReview image input', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uploads the image, references its file id, and deletes the temporary file', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'file-image-test' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ output_text: 'Análisis de prueba' }), { status: 200 })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const result = await analyzeMedia({
      kind: 'image',
      source: {
        type: 'base64',
        value: Buffer.from('image bytes').toString('base64'),
        filename: 'test.png',
        content_type: 'image/png',
      },
      prompt: 'Describí la imagen.',
      timeout_ms: 2_500,
    });

    const responseRequest = fetchMock.mock.calls[1]?.[1];
    const body = JSON.parse(String(responseRequest?.body));
    expect(body.input[0].content[0]).toEqual({
      type: 'input_image',
      file_id: 'file-image-test',
    });
    expect(result.analysis).toBe('Análisis de prueba');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain('/v1/files/file-image-test');
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('deletes the uploaded image if model analysis fails', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'file-image-failure' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'provider error' } }), { status: 502 })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(
      analyzeMedia({
        kind: 'image',
        source: { type: 'base64', value: Buffer.from('bytes').toString('base64') },
        prompt: 'Describí la imagen.',
        timeout_ms: 2_500,
      })
    ).rejects.toThrow('responses falló (502)');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain('/v1/files/file-image-failure');
  });
});
