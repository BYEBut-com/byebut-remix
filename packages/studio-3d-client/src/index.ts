/**
 * @byebut/studio-3d-client — Typed client for ByeBut Studio 3D API.
 *
 * @example
 * import { Studio3DClient } from '@byebut/studio-3d-client';
 *
 * const client = new Studio3DClient({ apiKey: process.env.BYEBUT_JWT! });
 * const model = await client.generate({ prompt: 'una taza de café' });
 */

export { Studio3DClient } from './client.js';
export type { Studio3DClientOptions, ModelDownloadOptions } from './client.js';
export { substituteTemplateParams } from './client.js';
export { Studio3DError } from './types.js';

export type {
  ApiErrorBody,
  EngineStatus,
  GenerateRequest,
  GenerateRequestParsed,
  GenerateResult,
  ImageTo3dRequest,
  ImageTo3dResult,
  ModelFormat,
  ModelUnit,
  ParsePromptResult,
  RenderRequest,
  RenderView,
  Studio3DTemplate,
  TemplateParam,
  TemplatesResult,
  TextureMaterial,
  TexturePreset,
  TexturesResult,
} from './types.js';

export {
  EngineStatusSchema,
  GenerateRequestSchema,
  GenerateResponseSchema,
  ImageTo3dRequestSchema,
  ImageTo3dResponseSchema,
  ModelFormatSchema,
  ModelUnitSchema,
  ParsePromptResponseSchema,
  RenderRequestSchema,
  RenderViewSchema,
  Studio3DTemplateSchema,
  TemplateParamSchema,
  TemplatesResponseSchema,
  TexturesResponseSchema,
  TextureMaterialSchema,
  TexturePresetSchema,
} from './types.js';
