/**
 * Cliente API para Studio 3D Generator
 * 
 * Maneja la comunicación con los endpoints de generación 3D
 */

import { type ByeButSculptSpec } from './spec-validator';

export interface APIConfig {
  baseUrl: string;
  timeout?: number;
  retries?: number;
}

export interface ParsePromptRequest {
  prompt: string;
  templateHint?: string;
}

export interface ParsePromptResponse {
  spec: ByeButSculptSpec;
  confidence: number;
  alternatives?: ByeButSculptSpec[];
}

export interface GenerateRequest {
  spec: ByeButSculptSpec;
  format: 'glb' | 'obj' | 'stl' | 'step';
  format_options?: {
    precision?: number;
    optimize?: boolean;
    embedTextures?: boolean;
  };
}

export interface GenerateResponse {
  id: string;
  url: string;
  format: string;
  fileSize: number;
  metadata: {
    vertices: number;
    faces: number;
    generationTime: number;
    complexity: 'simple' | 'medium' | 'complex';
  };
}

export interface ImageTo3DRequest {
  imageUrl: string;
  style?: 'photorealistic' | 'stylized' | 'abstract';
  method?: 'depth' | 'normal' | 'semantic';
}

export interface ImageTo3DResponse extends GenerateResponse {
  sourceImage: string;
  confidence: number;
}

export interface TemplateResponse {
  id: string;
  name: string;
  spec: ByeButSculptSpec;
  preview?: string;
  category: string;
}

export interface TextureResponse {
  id: string;
  name: string;
  spec: {
    texture: string;
    metalness?: number;
    roughness?: number;
    normalMap?: string;
    albedoMap?: string;
  };
  preview?: string;
}

export class Studio3DClient {
  private baseUrl: string;
  private timeout: number;
  private retries: number;

  constructor(config: APIConfig = { baseUrl: '/api/v1', timeout: 30000, retries: 3 }) {
    this.baseUrl = config.baseUrl;
    this.timeout = config.timeout || 30000;
    this.retries = config.retries || 3;
  }

  /**
   * Parsear un prompt natural a especificación byebut-sculpt
   */
  async parsePrompt(request: ParsePromptRequest): Promise<ParsePromptResponse> {
    return this.request<ParsePromptResponse>(
      '/studio/parse-prompt',
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      'parse-prompt'
    );
  }

  /**
   * Generar un modelo 3D
   */
  async generate(request: GenerateRequest, onProgress?: (progress: number) => void): Promise<GenerateResponse> {
    const eventSource = new EventSource(
      `${this.baseUrl}/assets/generate?format=${request.format}&streaming=true`
    );

    return new Promise((resolve, reject) => {
      eventSource.addEventListener('progress', (event) => {
        const data = JSON.parse(event.data);
        onProgress?.(data.progress);
      });

      eventSource.addEventListener('complete', (event) => {
        const data = JSON.parse(event.data);
        eventSource.close();
        resolve(data);
      });

      eventSource.addEventListener('error', () => {
        eventSource.close();
        // Fallback a request normal si streaming no está disponible
        this.request<GenerateResponse>(
          '/assets/generate',
          {
            method: 'POST',
            body: JSON.stringify(request),
          },
          'generate'
        )
          .then(resolve)
          .catch(reject);
      });

      // Enviar la request
      fetch(`${this.baseUrl}/assets/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      }).catch(() => {
        // Error capturado por el event source
      });
    });
  }

  /**
   * Generar modelo desde imagen
   */
  async imageTo3D(request: ImageTo3DRequest): Promise<ImageTo3DResponse> {
    return this.request<ImageTo3DResponse>(
      '/assets/image-to-3d',
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      'image-to-3d'
    );
  }

  /**
   * Obtener lista de templates disponibles
   */
  async getTemplates(category?: string): Promise<TemplateResponse[]> {
    const url = category ? `/media/byebut-templates?category=${category}` : '/media/byebut-templates';

    return this.request<TemplateResponse[]>(
      url,
      { method: 'GET' },
      'get-templates'
    );
  }

  /**
   * Obtener un template específico
   */
  async getTemplate(templateId: string): Promise<TemplateResponse> {
    return this.request<TemplateResponse>(
      `/media/byebut-templates/${templateId}`,
      { method: 'GET' },
      'get-template'
    );
  }

  /**
   * Obtener lista de texturas disponibles
   */
  async getTextures(preset?: string): Promise<TextureResponse[]> {
    const url = preset ? `/media/byebut-textures?preset=${preset}` : '/media/byebut-textures';

    return this.request<TextureResponse[]>(
      url,
      { method: 'GET' },
      'get-textures'
    );
  }

  /**
   * Obtener una textura específica
   */
  async getTexture(textureId: string): Promise<TextureResponse> {
    return this.request<TextureResponse>(
      `/media/byebut-textures/${textureId}`,
      { method: 'GET' },
      'get-texture'
    );
  }

  /**
   * Descargar modelo generado
   */
  async downloadModel(url: string, filename: string): Promise<void> {
    const response = await fetch(url);
    const blob = await response.blob();

    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();

    URL.revokeObjectURL(link.href);
  }

  /**
   * Verificar estado de generación (para jobs asíncronos)
   */
  async getGenerationStatus(jobId: string): Promise<{
    id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    progress: number;
    result?: GenerateResponse;
    error?: string;
  }> {
    return this.request(
      `/assets/generate/${jobId}`,
      { method: 'GET' },
      'get-status'
    );
  }

  /**
   * Cancelar generación en progreso
   */
  async cancelGeneration(jobId: string): Promise<{ success: boolean }> {
    return this.request(
      `/assets/generate/${jobId}/cancel`,
      { method: 'POST' },
      'cancel-generation'
    );
  }

  /**
   * Request helper con reintentos y timeout
   */
  private async request<T>(
    endpoint: string,
    options: RequestInit,
    operationName: string
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.retries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(`${this.baseUrl}${endpoint}`, {
          ...options,
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...options.headers,
          },
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const error = await response.json().catch(() => ({
            message: response.statusText,
          }));

          throw new Error(`${response.status}: ${error.message || error.detail}`);
        }

        return await response.json();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // No reintentar si es error de cliente
        if (
          error instanceof Error &&
          (error.message.includes('400') || error.message.includes('401') || error.message.includes('403'))
        ) {
          throw error;
        }

        // Esperar antes de reintentar (exponential backoff)
        if (attempt < this.retries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
        }
      }
    }

    throw lastError || new Error(`Request failed: ${operationName}`);
  }
}

/**
 * Instancia global del cliente (singleton)
 */
let clientInstance: Studio3DClient | null = null;

export function getStudio3DClient(config?: APIConfig): Studio3DClient {
  if (!clientInstance) {
    clientInstance = new Studio3DClient(config);
  }
  return clientInstance;
}

export function resetStudio3DClient(): void {
  clientInstance = null;
}
