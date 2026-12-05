/**
 * PromptInterpreter — convierte lenguaje natural en AppBlueprint.
 *
 * Pipeline:
 *   1. LLM local (Ollama, default qwen2.5-coder:7b) genera JSON blueprint.
 *   2. Validación Zod + sanitización contra whitelist de capabilities.
 *   3. Fallback heurístico si Ollama no está disponible o devuelve basura.
 *
 * Config por env:
 *   OLLAMA_URL          (default http://localhost:11434)
 *   STUDIO_LLM_MODEL    (default qwen2.5:1.5b-instruct — CPU-friendly; subí a qwen2.5-coder:7b si tenés GPU)
 *   STUDIO_LLM_TIMEOUT_MS (default 180000)
 */

import { z } from 'zod';
import { logger } from './logger.js';
import {
  GeneratorEngine,
  type AppBlueprint,
  type Capability,
  type EntitySpec,
  type EndpointSpec,
  type PageSpec,
} from './generatorEngine.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const LLM_MODEL = process.env.STUDIO_LLM_MODEL || 'qwen2.5:1.5b-instruct';
const LLM_TIMEOUT_MS = Number(process.env.STUDIO_LLM_TIMEOUT_MS || 180_000);
// STUDIO_NO_LLM=on|true|1 → salta el path LLM y va directo a heurística
// (modo determinista: el blueprint lo decide el keyword-matcher, no un modelo).
const NO_LLM = ['on', 'true', '1', 'yes'].includes(
  (process.env.STUDIO_NO_LLM || '').toLowerCase()
);

const FIELD_TYPES = ['string', 'number', 'boolean', 'date', 'json', 'uuid'] as const;

// ---------------------------------------------------------------------------
// Zod schema for the LLM JSON output (loose — we sanitize afterwards)
// ---------------------------------------------------------------------------

const LlmFieldSchema = z.object({
  name: z.string().min(1).max(60),
  type: z.enum(FIELD_TYPES).catch('string'),
  optional: z.boolean().optional(),
});

const LlmEntitySchema = z.object({
  name: z.string().min(1).max(60),
  fields: z.array(LlmFieldSchema).min(1).max(20).catch([]),
});

const LlmEndpointSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).catch('GET'),
  path: z.string().min(1).max(120),
  entity: z.string().optional(),
  description: z.string().max(300).catch(''),
  auth: z.boolean().optional(),
});

const LlmPageSchema = z.object({
  route: z.string().min(1).max(120),
  title: z.string().max(120).catch('Page'),
  layout: z.enum(['dashboard', 'public', 'auth']).optional(),
  components: z.array(z.string().max(80)).max(20).catch([]),
});

const LlmBlueprintSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(1000),
  domain: z.string().min(1).max(60),
  capabilities: z
    .array(z.union([z.string(), z.object({ id: z.string() })]))
    .max(12)
    .catch([]),
  entities: z
    .array(LlmEntitySchema)
    .min(1)
    .max(10)
    .catch([
      {
        name: 'Item',
        fields: [{ name: 'name', type: 'string' }],
      },
    ]),
  endpoints: z.array(LlmEndpointSchema).max(60).catch([]),
  pages: z
    .array(LlmPageSchema)
    .min(1)
    .max(20)
    .catch([
      { route: '/', title: 'Dashboard', layout: 'dashboard' as const, components: [] as string[] },
    ]),
  theme: z
    .object({
      primaryColor: z.string().max(20).optional(),
      secondaryColor: z.string().max(20).optional(),
      darkMode: z.boolean().optional(),
    })
    .optional(),
});

type LlmBlueprint = z.infer<typeof LlmBlueprintSchema>;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface InterpretOptions {
  region?: string;
  /** Extra instructions appended to the prompt (e.g. "en español", "estilo minimalista"). */
  style?: string;
  /** Force the deterministic heuristic path (no LLM call). Overrides env default. */
  noLlm?: boolean;
}

export interface InterpretResult {
  blueprint: AppBlueprint;
  source: 'llm' | 'llm_repaired' | 'heuristic';
  warnings: string[];
  /** Non-fatal clarifying questions the UI could surface. */
  clarifications: string[];
}

const SUPPORTED_CAPABILITIES = new Set(GeneratorEngine.getSupportedCapabilityIds());

export async function interpretPrompt(
  prompt: string,
  options: InterpretOptions = {}
): Promise<InterpretResult> {
  const warnings: string[] = [];
  const clarifications: string[] = [];

  if (!prompt || prompt.trim().length < 5) {
    throw new Error('prompt must be at least 5 characters');
  }

  const skipLlm = NO_LLM || options.noLlm === true;

  // 1) Try LLM path (unless explicitly disabled)
  if (!skipLlm) {
    try {
      const raw = await callOllama(buildLlmPrompt(prompt, options));
      const parsed = parseAndValidate(raw);
      if (parsed) {
        const blueprint = sanitizeBlueprint(parsed, options.region || 'global', warnings);
        return { blueprint, source: 'llm', warnings, clarifications };
      }
      warnings.push('llm_output_invalid');
    } catch (err) {
      warnings.push(`llm_unavailable: ${err instanceof Error ? err.message : String(err)}`);
      logger.warn('[PromptInterpreter] LLM path failed, falling back to heuristics', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    warnings.push('llm_disabled');
  }

  // 2) Heuristic fallback — always produces a usable blueprint
  const blueprint = heuristicBlueprint(prompt, options.region || 'global');
  return { blueprint, source: 'heuristic', warnings, clarifications };
}

// ---------------------------------------------------------------------------
// Ollama client
// ---------------------------------------------------------------------------

async function callOllama(userPrompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LLM_MODEL,
        prompt: userPrompt,
        stream: false,
        format: 'json',
        options: { temperature: 0.2, num_predict: 1400 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`ollama http ${res.status}`);
    }
    const data = (await res.json()) as { response?: string };
    if (!data.response) throw new Error('empty ollama response');
    return data.response;
  } finally {
    clearTimeout(timer);
  }
}

function buildLlmPrompt(prompt: string, options: InterpretOptions): string {
  const capabilities = [...SUPPORTED_CAPABILITIES].join(', ');
  return `You are an app blueprint generator. Convert the user request into a JSON AppBlueprint.

RULES:
- Output ONLY valid JSON, no markdown, no explanation.
- capabilities MUST only use these ids: ${capabilities}
- Field types must be one of: string, number, boolean, date, json, uuid
- entities need at least 1 field each; prefer snake_case names.
- endpoints: standard REST CRUD per entity (GET/POST/PUT/DELETE /api/<entity>s).
- pages: at least one dashboard page; use layout "dashboard" for app pages, "public" for landing, "auth" for login.
- name: short app name (max 40 chars). domain: short category (e.g. "booking", "ecommerce", "saas").

SCHEMA:
{"name":"...","description":"...","domain":"...","capabilities":["crud_api"],"entities":[{"name":"...","fields":[{"name":"...","type":"string"}]}],"endpoints":[{"method":"GET","path":"/api/...","entity":"...","description":"..."}],"pages":[{"route":"/","title":"...","layout":"dashboard","components":[]}],"theme":{"primaryColor":"#3b82f6","secondaryColor":"#8b5cf6","darkMode":false}}

USER REQUEST: ${prompt}
${options.style ? `STYLE: ${options.style}` : ''}
${options.region ? `REGION: ${options.region}` : ''}

JSON:`;
}

function parseAndValidate(raw: string): LlmBlueprint | null {
  try {
    // Strip code fences if the model ignored format:"json"
    const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    const json = JSON.parse(cleaned.slice(start, end + 1));
    const result = LlmBlueprintSchema.safeParse(json);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Sanitization → AppBlueprint
// ---------------------------------------------------------------------------

function sanitizeBlueprint(raw: LlmBlueprint, region: string, warnings: string[]): AppBlueprint {
  // Capabilities: whitelist filter, dedupe, guarantee minimum viable set
  const seen = new Set<string>();
  const capabilities: Capability[] = [];
  for (const cap of raw.capabilities) {
    const id = typeof cap === 'string' ? cap : cap.id;
    if (SUPPORTED_CAPABILITIES.has(id) && !seen.has(id)) {
      seen.add(id);
      capabilities.push({ id, label: id.split('_').map(capitalize).join(' ') });
    } else if (!SUPPORTED_CAPABILITIES.has(id)) {
      warnings.push(`dropped_unsupported_capability:${id}`);
    }
  }
  if (capabilities.length === 0) {
    capabilities.push({ id: 'crud_api', label: 'Crud Api' });
    capabilities.push({ id: 'data_visualization', label: 'Data Visualization' });
    warnings.push('no_valid_capabilities_defaulted');
  }

  // Entities: coerce field types, ensure non-empty fields
  const entities: EntitySpec[] = raw.entities
    .map((e) => ({
      name: toSnake(e.name),
      fields: e.fields
        .filter((f) => f.name && f.name.trim().length > 0)
        .map((f) => ({
          name: toSnake(f.name),
          type: (FIELD_TYPES as readonly string[]).includes(f.type)
            ? (f.type as EntitySpec['fields'][number]['type'])
            : 'string',
          ...(f.optional ? { optional: true } : {}),
        })),
    }))
    .filter((e) => e.fields.length > 0);

  if (entities.length === 0) {
    entities.push({
      name: 'item',
      fields: [
        { name: 'name', type: 'string' },
        { name: 'created_at', type: 'date' },
      ],
    });
    warnings.push('entities_defaulted');
  }

  // Endpoints: use LLM's, else synthesize CRUD per entity
  const endpoints: EndpointSpec[] = raw.endpoints
    .filter((ep) => ep.path.startsWith('/'))
    .map((ep) => ({
      method: ep.method,
      path: ep.path.startsWith('/api') ? ep.path : `/api${ep.path}`,
      ...(ep.entity ? { entity: toSnake(ep.entity) } : {}),
      description: ep.description || `${ep.method} ${ep.path}`,
      ...(ep.auth !== undefined ? { auth: ep.auth } : {}),
    }));

  if (endpoints.length === 0) {
    for (const entity of entities) {
      const base = `/api/${entity.name}s`;
      endpoints.push(
        { method: 'GET', path: base, entity: entity.name, description: `List ${entity.name}s` },
        {
          method: 'POST',
          path: base,
          entity: entity.name,
          description: `Create ${entity.name}`,
          auth: true,
        },
        {
          method: 'GET',
          path: `${base}/:id`,
          entity: entity.name,
          description: `Get ${entity.name}`,
        },
        {
          method: 'PUT',
          path: `${base}/:id`,
          entity: entity.name,
          description: `Update ${entity.name}`,
          auth: true,
        },
        {
          method: 'DELETE',
          path: `${base}/:id`,
          entity: entity.name,
          description: `Delete ${entity.name}`,
          auth: true,
        }
      );
    }
    warnings.push('endpoints_synthesized');
  }

  // Pages: ensure at least one; coerce routes; dedupe (engine chokes on dup routes)
  const seenRoutes = new Set<string>();
  const pages: PageSpec[] = [];
  for (const p of raw.pages) {
    const route = p.route.startsWith('/') ? p.route : `/${p.route}`;
    const normalized = route === '/' ? '/' : route.replace(/\/+$/, '');
    if (seenRoutes.has(normalized)) continue;
    seenRoutes.add(normalized);
    pages.push({
      route: normalized,
      title: p.title || 'Page',
      ...(p.layout ? { layout: p.layout } : {}),
      components: p.components || [],
    });
  }
  if (!pages.some((p) => p.route === '/' || p.route === '/dashboard')) {
    pages.unshift({ route: '/', title: 'Dashboard', layout: 'dashboard', components: [] });
  }

  return {
    name: raw.name.trim().slice(0, 80),
    description: raw.description.trim().slice(0, 1000),
    domain: toSnake(raw.domain).slice(0, 60),
    region,
    capabilities,
    entities,
    endpoints,
    pages,
    ...(raw.theme ? { theme: raw.theme as AppBlueprint['theme'] } : {}),
  };
}

// ---------------------------------------------------------------------------
// Heuristic fallback — keyword-driven minimal blueprint
// ---------------------------------------------------------------------------

const DOMAIN_KEYWORDS: Array<{
  domain: string;
  caps: string[];
  entity: string;
  keywords: string[];
}> = [
  {
    domain: 'booking',
    caps: ['crud_api', 'data_visualization', 'notifications'],
    entity: 'appointment',
    keywords: [
      'turno',
      'reserva',
      'cita',
      'booking',
      'agenda',
      'peluquer',
      'barber',
      'restaurante',
      'restoran',
      'hotel',
      'turnos',
      'reservas',
      'citas',
    ],
  },
  {
    domain: 'ecommerce',
    caps: ['crud_api', 'search', 'export_reports'],
    entity: 'product',
    keywords: [
      'tienda',
      'store',
      'shop',
      'producto',
      'catalogo',
      'carrito',
      'checkout',
      'ecommerce',
      'e-commerce',
      'venta',
    ],
  },
  {
    domain: 'saas',
    caps: ['auth_system', 'crud_api', 'data_visualization'],
    entity: 'account',
    keywords: ['saas', 'suscripcion', 'subscription', 'panel', 'admin', 'crm', 'software'],
  },
  {
    domain: 'fitness',
    caps: ['crud_api', 'data_visualization', 'rule_engine'],
    entity: 'workout',
    keywords: ['gym', 'fitness', 'entren', 'workout', 'deporte', 'ejercicio', 'rutina'],
  },
  {
    domain: 'health',
    caps: ['crud_api', 'data_visualization', 'notifications'],
    entity: 'patient',
    keywords: ['salud', 'health', 'paciente', 'clinic', 'médic', 'medic', 'turno médico'],
  },
  {
    domain: 'education',
    caps: ['crud_api', 'auth_system', 'export_reports'],
    entity: 'student',
    keywords: [
      'escuela',
      'school',
      'curso',
      'course',
      'alumno',
      'estudiante',
      'student',
      'clase',
      'educaci',
    ],
  },
  {
    domain: 'iot',
    caps: ['crud_api', 'realtime', 'data_visualization'],
    entity: 'device',
    keywords: ['iot', 'sensor', 'dispositivo', 'device', 'monitoreo', 'monitor'],
  },
  {
    domain: 'content',
    caps: ['crud_api', 'search', 'export_reports'],
    entity: 'article',
    keywords: ['blog', 'articulo', 'article', 'noticia', 'news', 'contenido', 'cms'],
  },
];

function heuristicBlueprint(prompt: string, region: string): AppBlueprint {
  const lower = prompt.toLowerCase();
  const match = DOMAIN_KEYWORDS.find((d) => d.keywords.some((k) => lower.includes(k)));

  const domain = match?.domain || 'saas';
  const entityName = match?.entity || 'item';
  const caps = (match?.caps || ['crud_api', 'data_visualization']).filter((c) =>
    SUPPORTED_CAPABILITIES.has(c)
  );

  const name = extractName(prompt) || 'Mi App';
  const entity: EntitySpec = {
    name: entityName,
    fields: [
      { name: 'name', type: 'string' },
      { name: 'description', type: 'string', optional: true },
      { name: 'status', type: 'string', optional: true },
      { name: 'created_at', type: 'date' },
    ],
  };

  const base = `/api/${entityName}s`;
  const capabilities: Capability[] = caps.map((id) => ({
    id,
    label: id.split('_').map(capitalize).join(' '),
  }));

  return {
    name,
    description: prompt.slice(0, 300),
    domain,
    region,
    capabilities,
    entities: [entity],
    endpoints: [
      { method: 'GET', path: base, entity: entityName, description: `List ${entityName}s` },
      {
        method: 'POST',
        path: base,
        entity: entityName,
        description: `Create ${entityName}`,
        auth: true,
      },
      { method: 'GET', path: `${base}/:id`, entity: entityName, description: `Get ${entityName}` },
      {
        method: 'PUT',
        path: `${base}/:id`,
        entity: entityName,
        description: `Update ${entityName}`,
        auth: true,
      },
      {
        method: 'DELETE',
        path: `${base}/:id`,
        entity: entityName,
        description: `Delete ${entityName}`,
        auth: true,
      },
    ],
    pages: [
      { route: '/', title: 'Dashboard', layout: 'dashboard', components: [] },
      {
        route: `/${entityName}s`,
        title: `${capitalize(entityName)}s`,
        layout: 'dashboard',
        components: [],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function toSnake(s: string): string {
  return (
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'item'
  );
}

function extractName(prompt: string): string | null {
  const m = prompt.match(/["'“”]([^"'“”]{3,60})["'“”]/);
  if (m?.[1]) return m[1].trim();
  const m2 = prompt.match(
    /(?:llamad[oa]|nombre|called|named)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ0-9 _-]{3,50})/i
  );
  if (m2?.[1]) return m2[1].trim();
  return null;
}
