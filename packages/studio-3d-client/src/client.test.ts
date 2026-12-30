import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Studio3DClient, Studio3DError, substituteTemplateParams } from './index.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeClient(fetchImpl: typeof fetch) {
  return new Studio3DClient({
    baseUrl: 'https://api.test',
    apiKey: 'jwt-test',
    fetch: fetchImpl,
    timeoutMs: 1000,
  });
}

const PARSE_OK = {
  success: true,
  spec: 'units("mm")\ngear(teeth=20,module=1,height=10)',
  shape: 'engranaje',
  sizeMm: null,
  unit: 'mm',
};

const TEMPLATES_OK = {
  success: true,
  count: 1,
  usage: '...',
  templates: [
    {
      id: 'gear',
      name: 'Engranaje',
      category: 'mecanico',
      description: 'Engranaje recto',
      params: [
        { name: 'teeth', type: 'number', default: 20 },
        { name: 'module', type: 'number', default: 1 },
        { name: 'height', type: 'number', default: 10 },
      ],
      spec: 'units("mm")\ngear(teeth={{teeth}},module={{module}},height={{height}})',
    },
  ],
};

const TEXTURES_OK = {
  success: true,
  count: 1,
  categories: ['Metal'],
  presets: [
    {
      id: 'metal-gold',
      category: 'Metal',
      name: 'Oro',
      preview: '#D4AF37',
      material: { color: '#D4AF37', metallic: 0.9, roughness: 0.25 },
    },
  ],
};

const GENERATE_OK = {
  success: true,
  modelId: 'a1b2c3d4e5f6',
  format: 'glb',
  unit: 'mm',
  renderTime: 42,
  glbUrl: '/api/v1/assets/models/a1b2c3d4e5f6.glb',
  pngPreviewUrl: null,
  bytes: 1234,
};

// ─── Constructor ────────────────────────────────────────────────────────────

describe('Studio3DClient constructor', () => {
  it('requiere apiKey', () => {
    expect(() => new Studio3DClient({ apiKey: '' })).toThrow(Studio3DError);
  });

  it('usa baseUrl provista', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEMPLATES_OK));
    const client = makeClient(fetchMock as any);
    await client.listTemplates();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test/api/v1/studio-3d/templates',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('envía Authorization Bearer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEMPLATES_OK));
    const client = makeClient(fetchMock as any);
    await client.listTemplates();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-test');
  });
});

// ─── parsePrompt ────────────────────────────────────────────────────────────

describe('parsePrompt', () => {
  it('devuelve spec compilado', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(PARSE_OK));
    const client = makeClient(fetchMock as any);
    const res = await client.parsePrompt('un engranaje');
    expect(res.spec).toContain('units(');
    expect(res.shape).toBe('engranaje');
  });

  it('lanza Studio3DError 422 en PROMPT_NOT_UNDERSTOOD', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: 'no pude interpretar', error_code: 'PROMPT_NOT_UNDERSTOOD' }, 422)
      );
    const client = makeClient(fetchMock as any);
    await expect(client.parsePrompt('xyz')).rejects.toMatchObject({
      status: 422,
      code: 'PROMPT_NOT_UNDERSTOOD',
    });
  });
});

// ─── templates / textures ───────────────────────────────────────────────────

describe('templates y textures', () => {
  it('listTemplates valida respuesta', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEMPLATES_OK));
    const client = makeClient(fetchMock as any);
    const res = await client.listTemplates();
    expect(res.templates[0].id).toBe('gear');
  });

  it('getTemplate encuentra por id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEMPLATES_OK));
    const client = makeClient(fetchMock as any);
    const tpl = await client.getTemplate('gear');
    expect(tpl.category).toBe('mecanico');
  });

  it('getTemplate lanza si no existe', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEMPLATES_OK));
    const client = makeClient(fetchMock as any);
    await expect(client.getTemplate('nope')).rejects.toMatchObject({ code: 'TEMPLATE_NOT_FOUND' });
  });

  it('listTextures devuelve presets', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEXTURES_OK));
    const client = makeClient(fetchMock as any);
    const res = await client.listTextures();
    expect(res.presets[0].material.metallic).toBe(0.9);
  });

  it('listTexturePresets devuelve array plano', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(TEXTURES_OK));
    const client = makeClient(fetchMock as any);
    const presets = await client.listTexturePresets();
    expect(presets).toHaveLength(1);
  });
});

// ─── generate / template / model ────────────────────────────────────────────

describe('generate', () => {
  it('genera desde prompt', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(GENERATE_OK));
    const client = makeClient(fetchMock as any);
    const res = await client.generate({ prompt: 'una taza' });
    expect(res.modelId).toBe('a1b2c3d4e5f6');
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.prompt).toBe('una taza');
    expect(body.unit).toBe('mm'); // default
    expect(body.format).toBe('glb'); // default
  });

  it('genera desde spec explícita', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(GENERATE_OK));
    const client = makeClient(fetchMock as any);
    await client.generate({ spec: 'units("mm")\nbox(1,1,1)', format: 'stl' });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.spec).toContain('units(');
    expect(body.format).toBe('stl');
  });

  it('rechaza request sin spec ni prompt (validación cliente)', async () => {
    const fetchMock = vi.fn();
    const client = makeClient(fetchMock as any);
    await expect(client.generate({} as any)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('generateFromTemplate sustituye placeholders y genera', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(TEMPLATES_OK))
      .mockResolvedValueOnce(jsonResponse(GENERATE_OK));
    const client = makeClient(fetchMock as any);
    const res = await client.generateFromTemplate('gear', { teeth: 30, module: 2, height: 15 });
    expect(res.modelId).toBe('a1b2c3d4e5f6');
    const genBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(genBody.spec).toContain('teeth=30');
    expect(genBody.spec).not.toContain('{{');
  });

  it('getModel descarga blob con extensión', async () => {
    const blob = new Blob(['x'], { type: 'model/gltf-binary' });
    const fetchMock = vi.fn().mockResolvedValue(new Response(blob, { status: 200 }));
    const client = makeClient(fetchMock as any);
    const res = await client.getModel('a1b2c3d4e5f6', { format: 'glb' });
    expect(res).toBeInstanceOf(Blob);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.test/api/v1/studio-3d/models/a1b2c3d4e5f6.glb'
    );
  });

  it('getModel respeta extensión ya presente en el id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(), { status: 200 }));
    const client = makeClient(fetchMock as any);
    await client.getModel('abc123.stl', { format: 'glb' });
    expect(fetchMock.mock.calls[0][0]).toContain('abc123.stl');
  });

  it('modelUrl arma URL pública de assets', () => {
    const client = makeClient(vi.fn() as any);
    expect(client.modelUrl('abc123', 'glb')).toBe(
      'https://api.test/api/v1/assets/models/abc123.glb'
    );
  });
});

// ─── status / render / image-to-3d ──────────────────────────────────────────

describe('status, render, imageTo3d', () => {
  it('getStatus valida respuesta', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ available: true, engine: 'byebut-sculpt', supportedFormats: ['glb'] })
      );
    const client = makeClient(fetchMock as any);
    const res = await client.getStatus();
    expect(res.available).toBe(true);
  });

  it('renderPreview devuelve Blob PNG', async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const fetchMock = vi.fn().mockResolvedValue(new Response(png, { status: 200 }));
    const client = makeClient(fetchMock as any);
    const res = await client.renderPreview({ spec: 'units("mm")\nbox(1,1,1)' });
    expect(res).toBeInstanceOf(Blob);
  });

  it('imageTo3d devuelve resultado validado', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ success: true, modelId: 'uuid-1', format: 'stl', downloadUrl: '/x.stl' })
      );
    const client = makeClient(fetchMock as any);
    const res = await client.imageTo3d({ imageBase64: 'aGk=' });
    expect(res.modelId).toBe('uuid-1');
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.format).toBe('stl'); // default
  });
});

// ─── errores de transporte ──────────────────────────────────────────────────

describe('errores', () => {
  it('error de red → Studio3DError NETWORK_ERROR status 0', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('boom'));
    const client = makeClient(fetchMock as any);
    await expect(client.listTemplates()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });

  it('respuesta no-JSON en endpoint JSON → error de schema', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('not json', { status: 200 }));
    const client = makeClient(fetchMock as any);
    await expect(client.listTemplates()).rejects.toThrow();
  });
});

// ─── substituteTemplateParams ───────────────────────────────────────────────

describe('substituteTemplateParams', () => {
  it('sustituye placeholders', () => {
    expect(substituteTemplateParams('box({{a}},{{b}})', { a: 1, b: 2 })).toBe('box(1,2)');
  });

  it('lanza MISSING_TEMPLATE_PARAM si falta un valor', () => {
    expect(() => substituteTemplateParams('box({{a}})', {})).toThrow(Studio3DError);
  });
});
