/**
 * Studio3DClient — cliente tipado para la API pública de ByeBut Studio 3D.
 *
 * Cubre `/api/v1/studio-3d/*` (JWT requerido):
 *   POST /parse-prompt   POST /generate   GET /models/:id
 *   POST /render         GET /status     GET /setup
 *   POST /image-to-3d    GET /templates  GET /textures
 *
 * Todas las respuestas JSON se validan con schemas Zod en runtime.
 */

import {
  ApiErrorBody,
  EngineStatus,
  EngineStatusSchema,
  ErrorSchema,
  GenerateRequest,
  GenerateRequestParsed,
  GenerateRequestSchema,
  GenerateResult,
  GenerateResponseSchema,
  ImageTo3dRequest,
  ImageTo3dRequestSchema,
  ImageTo3dResult,
  ImageTo3dResponseSchema,
  ParsePromptResult,
  ParsePromptResponseSchema,
  RenderRequest,
  RenderRequestSchema,
  Studio3DError,
  Studio3DTemplate,
  TemplatesResult,
  TemplatesResponseSchema,
  TexturePreset,
  TexturesResult,
  TexturesResponseSchema,
} from './types.js';

export interface Studio3DClientOptions {
  /**
   * Base URL del backend ByeBut (sin path). Default: `BYEBUT_API_URL` o
   * `http://localhost:3102` (dev local).
   */
  baseUrl?: string;
  /**
   * Token JWT del usuario (Authorization: Bearer). La API lo exige en
   * todos los endpoints.
   */
  apiKey: string;
  /** Implementación de fetch inyectable (tests, proxies, runtimes sin fetch global). */
  fetch?: typeof fetch;
  /** Timeout por request en ms. Default: 30000 (generate puede tardar más). */
  timeoutMs?: number;
  /** Timeout específico para POST /generate (modelos pesados). Default: 120000. */
  generateTimeoutMs?: number;
}

const DEFAULT_BASE_URL = 'http://localhost:3102';
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_GENERATE_TIMEOUT_MS = 120_000;

/** Opciones de descarga de modelos. */
export interface ModelDownloadOptions {
  /** Formato preferido si el modelId no trae extensión. */
  format?: 'glb' | 'stl' | 'step' | 'obj';
}

export class Studio3DClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly generateTimeoutMs: number;

  constructor(options: Studio3DClientOptions) {
    if (!options.apiKey) {
      throw new Studio3DError('apiKey (JWT) es requerido', 0, 'MISSING_API_KEY');
    }
    const envBaseUrl = (globalThis as { process?: { env?: Record<string, string | undefined> } })
      .process?.env?.BYEBUT_API_URL;
    this.baseUrl = (options.baseUrl ?? envBaseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.generateTimeoutMs = options.generateTimeoutMs ?? DEFAULT_GENERATE_TIMEOUT_MS;
  }

  // ─── Internals ──────────────────────────────────────────────────────────

  private url(path: string): string {
    return `${this.baseUrl}/api/v1/studio-3d${path}`;
  }

  private async request<T>(
    method: string,
    path: string,
    options: { body?: unknown; timeoutMs?: number; expectBlob?: boolean } = {}
  ): Promise<T> {
    const timeout = options.timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    let response: Response;
    try {
      response = await this.fetchImpl(this.url(path), {
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Studio3DError(`Request timeout después de ${timeout}ms`, 0, 'TIMEOUT');
      }
      throw new Studio3DError(
        `Error de red: ${err instanceof Error ? err.message : String(err)}`,
        0,
        'NETWORK_ERROR'
      );
    }
    clearTimeout(timer);

    if (options.expectBlob) {
      if (!response.ok) {
        throw await this.toError(response);
      }
      return (await response.blob()) as unknown as T;
    }

    const text = await response.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // respuesta no-JSON en endpoint JSON → error de contrato
    }

    if (!response.ok) {
      const parsed = ErrorSchema.safeParse(data);
      const body: ApiErrorBody = parsed.success ? parsed.data : {};
      throw new Studio3DError(
        body.message ?? body.error ?? `HTTP ${response.status}`,
        response.status,
        body.error_code ?? body.code ?? body.error,
        body.details ?? body.hint
      );
    }

    return data as T;
  }

  private async toError(response: Response): Promise<Studio3DError> {
    try {
      const data: unknown = await response.json();
      const parsed = ErrorSchema.safeParse(data);
      const body: ApiErrorBody = parsed.success ? parsed.data : {};
      return new Studio3DError(
        body.message ?? body.error ?? `HTTP ${response.status}`,
        response.status,
        body.error_code ?? body.code ?? body.error,
        body.details ?? body.hint
      );
    } catch {
      return new Studio3DError(`HTTP ${response.status}`, response.status);
    }
  }

  // ─── NL → spec ──────────────────────────────────────────────────────────

  /**
   * Compila un prompt en lenguaje natural a un spec byebut-sculpt Pipe,
   * sin generar el modelo (dry-run). El `spec` devuelto se puede editar y
   * enviar a {@link generate}.
   *
   * @param prompt Descripción en español/inglés (máx. 2000 chars).
   * @returns Spec compilado con shape detectada y tamaño en mm.
   * @throws {Studio3DError} 422 PROMPT_NOT_UNDERSTOOD si no reconoce la forma.
   *
   * @example
   * const { spec, shape } = await client.parsePrompt('un gato de 10cm');
   */
  async parsePrompt(prompt: string): Promise<ParsePromptResult> {
    const data = await this.request<unknown>('POST', '/parse-prompt', { body: { prompt } });
    return ParsePromptResponseSchema.parse(data);
  }

  // ─── Templates ──────────────────────────────────────────────────────────

  /**
   * Lista el catálogo de templates paramétricos (caja, cilindro, engranaje,
   * texto 3D, etc.). Cada template tiene un `spec` con placeholders
   * `{{param}}` listos para {@link generateFromTemplate}.
   */
  async listTemplates(): Promise<TemplatesResult> {
    const data = await this.request<unknown>('GET', '/templates');
    return TemplatesResponseSchema.parse(data);
  }

  /**
   * Obtiene un template por id (ej: `'gear'`, `'text3d'`).
   * @throws {Studio3DError} 404-style si el id no existe.
   */
  async getTemplate(id: string): Promise<Studio3DTemplate> {
    const { templates } = await this.listTemplates();
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) {
      throw new Studio3DError(`Template '${id}' no existe`, 404, 'TEMPLATE_NOT_FOUND');
    }
    return tpl;
  }

  // ─── Textures ───────────────────────────────────────────────────────────

  /**
   * Lista los presets de material PBR (maderas, metales, piedras, sintéticos)
   * con valores `metallic`/`roughness`/`color` aplicables al scene graph.
   */
  async listTextures(): Promise<TexturesResult> {
    const data = await this.request<unknown>('GET', '/textures');
    return TexturesResponseSchema.parse(data);
  }

  /**
   * Lista solo los presets (sin wrapper de respuesta).
   */
  async listTexturePresets(): Promise<TexturePreset[]> {
    return (await this.listTextures()).presets;
  }

  // ─── Generación ─────────────────────────────────────────────────────────

  /**
   * Genera un modelo 3D. Acepta `spec` Pipe explícita o `prompt` en
   * lenguaje natural (el servidor resuelve prompt → spec con el compilador
   * determinista + fallback LLM). El modelo se guarda 24h por hash.
   *
   * @param request `{ spec | prompt, unit?, format?, render?, renderView? }`.
   * @returns `modelId` + URLs de descarga (`glbUrl`, `pngPreviewUrl`) y
   *          metadatos de verificación sha256.
   * @throws {Studio3DError} 503 si byebut-sculpt no está disponible.
   *
   * @example
   * const result = await client.generate({ prompt: 'una taza', format: 'glb', render: true });
   * // result.glbUrl → '/api/v1/assets/models/<hash>.glb'
   */
  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const parsed = GenerateRequestSchema.parse(request);
    const body: GenerateRequestParsed = parsed;
    const data = await this.request<unknown>('POST', '/generate', {
      body,
      timeoutMs: this.generateTimeoutMs,
    });
    return GenerateResponseSchema.parse(data);
  }

  /**
   * Genera un modelo a partir de un template del catálogo: busca el
   * template, sustituye los placeholders `{{param}}` del spec y llama a
   * {@link generate}.
   *
   * @param templateId Id del template (ver {@link listTemplates}).
   * @param params Valores para los placeholders declarados en `template.params`.
   * @param options unit/format/render/renderView (mismos defaults que generate).
   *
   * @example
   * const gear = await client.generateFromTemplate('gear', { teeth: 30, module: 2, height: 15 });
   */
  async generateFromTemplate(
    templateId: string,
    params: Record<string, number | string>,
    options: {
      unit?: GenerateRequest['unit'];
      format?: GenerateRequest['format'];
      render?: boolean;
      renderView?: GenerateRequest['renderView'];
    } = {}
  ): Promise<GenerateResult> {
    const template = await this.getTemplate(templateId);
    const spec = substituteTemplateParams(template.spec, params);
    return this.generate({ spec, ...options });
  }

  /**
   * Renderiza un preview PNG de un spec Pipe (vista iso/front/top/quad).
   * @returns `Blob` con el PNG.
   */
  async renderPreview(request: RenderRequest): Promise<Blob> {
    const parsed = RenderRequestSchema.parse(request);
    return this.request<Blob>('POST', '/render', {
      body: parsed,
      timeoutMs: this.generateTimeoutMs,
      expectBlob: true,
    });
  }

  /**
   * Convierte una imagen (PNG/JPG en base64) a un modelo 3D de relieve
   * (STL/OBJ). Motor local CPU — sin GPU ni servicios externos.
   */
  async imageTo3d(request: ImageTo3dRequest): Promise<ImageTo3dResult> {
    const parsed = ImageTo3dRequestSchema.parse(request);
    const data = await this.request<unknown>('POST', '/image-to-3d', {
      body: parsed,
      timeoutMs: this.generateTimeoutMs,
    });
    return ImageTo3dResponseSchema.parse(data);
  }

  // ─── Descarga / estado ──────────────────────────────────────────────────

  /**
   * Descarga el archivo binario de un modelo generado (GLB/STL/STEP/OBJ/PNG
   * preview). `modelId` acepta el hash devuelto por {@link generate} con o
   * sin extensión.
   *
   * @param modelId Hash sha256-12 o UUID, ej: `'a1b2c3d4e5f6'` o `'a1b2c3d4e5f6.glb'`.
   * @param options.format Si el id no trae extensión, prueba este formato.
   * @returns `Blob` con el modelo (content-type según extensión).
   */
  async getModel(modelId: string, options: ModelDownloadOptions = {}): Promise<Blob> {
    const id =
      options.format && !/\.[a-z0-9]+$/i.test(modelId) ? `${modelId}.${options.format}` : modelId;
    return this.request<Blob>('GET', `/models/${encodeURIComponent(id)}`, {
      expectBlob: true,
    });
  }

  /**
   * URL pública de descarga de un modelo (path relativo al backend).
   * Útil para `<model-viewer src>` o `<a href download>` sin fetch.
   */
  modelUrl(modelId: string, format?: ModelDownloadOptions['format']): string {
    const id = format && !/\.[a-z0-9]+$/i.test(modelId) ? `${modelId}.${format}` : modelId;
    return `${this.baseUrl}/api/v1/assets/models/${id}`;
  }

  /**
   * Estado de disponibilidad del motor byebut-sculpt (honesto: `available`
   * refleja si el binario responde `--version`).
   */
  async getStatus(): Promise<EngineStatus> {
    const data = await this.request<unknown>('GET', '/status');
    return EngineStatusSchema.parse(data);
  }

  /**
   * Guía de instalación de byebut-sculpt (binario, source, MCP).
   * Devuelve el JSON crudo del endpoint /setup.
   */
  async getSetupGuide(): Promise<unknown> {
    return this.request<unknown>('GET', '/setup');
  }
}

// ─── Helpers exportados ─────────────────────────────────────────────────────

/**
 * Sustituye placeholders `{{param}}` en un spec template por valores.
 * Lanza error si falta un placeholder requerido (no declarado con default).
 *
 * @param spec Template con `{{nombre}}`.
 * @param params Valores (number|string). Se serializan tal cual.
 */
export function substituteTemplateParams(
  spec: string,
  params: Record<string, number | string>
): string {
  return spec.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    if (!(name in params)) {
      throw new Studio3DError(
        `Falta el parámetro '${name}' para el template`,
        0,
        'MISSING_TEMPLATE_PARAM'
      );
    }
    return String(params[name]);
  });
}
