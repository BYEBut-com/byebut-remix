/**
 * PromptInterpreter — convierte lenguaje natural en AppBlueprint.
 *
 * Pipeline (arquitectura "imprenta", mismo patrón que byebut-sculpt):
 *   1. ByeMind (rust-llm-sidecar, runners llama.cpp locales) extrae la
 *      INTENCIÓN del usuario → JSON chico {name, domain, entities, caps}.
 *      El LLM NO escribe el blueprint completo — solo entiende.
 *   2. Compilador determinista expande la intención → AppBlueprint completo
 *      (endpoints CRUD + páginas sintetizados, sanitización Zod).
 *   3. Fallback heurístico si ByeMind no está disponible o devuelve basura.
 *
 * Config por env:
 *   BYEMIND_URL            (alias nuevo; default = OLLAMA_URL o http://localhost:11434)
 *   OLLAMA_URL             (en este repo apunta a rust-llm-sidecar :8092)
 *   STUDIO_LLM_MODEL       (default qwen2.5:1.5b-instruct — CPU-friendly;
 *                           subí a qwen3.5:4b si querés mejor extracción)
 *   STUDIO_LLM_TIMEOUT_MS  (default 180000)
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
import {
  DOMAIN_BLUEPRINTS,
  detectDomainBlueprint,
  extractHybridEntities,
  extractHybridPages,
  inferHeuristicCapabilities,
  scrapeReferenceStructure,
  type ReferenceScrapeResult,
} from './dominio-heuristics.js';

const LLM_URL = process.env.BYEMIND_URL || process.env.OLLAMA_URL || 'http://localhost:11434';
const LLM_MODEL = process.env.STUDIO_LLM_MODEL || 'qwen2.5:1.5b-instruct';
const LLM_TIMEOUT_MS = Number(process.env.STUDIO_LLM_TIMEOUT_MS || 180_000);
// STUDIO_NO_LLM=on|true|1 → salta el path LLM y va directo a heurística
// (modo determinista: el blueprint lo decide el keyword-matcher, no un modelo).
const NO_LLM = ['on', 'true', '1', 'yes'].includes((process.env.STUDIO_NO_LLM || '').toLowerCase());

const FIELD_TYPES = ['string', 'number', 'boolean', 'date', 'json', 'uuid'] as const;

// ---------------------------------------------------------------------------
// Zod schema for the LLM JSON output — INTENT only, not the full blueprint.
// The deterministic compiler expands this into endpoints/pages/spec.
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

const LlmIntentSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(600),
  domain: z.string().min(1).max(60),
  capabilities: z.array(z.string().max(60)).max(12).catch([]),
  entities: z
    .array(LlmEntitySchema)
    .min(1)
    .max(8)
    .catch([{ name: 'Item', fields: [{ name: 'name', type: 'string' }] }]),
});

type LlmIntent = z.infer<typeof LlmIntentSchema>;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface InterpretOptions {
  region?: string;
  /** Extra instructions appended to the prompt (e.g. "en español", "estilo minimalista"). */
  style?: string;
  /** Force the deterministic heuristic path (no LLM call). Overrides env default. */
  noLlm?: boolean;
  /** Disable optional headless reference scraping (useful in unit tests or offline mode). */
  skipScrape?: boolean;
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

  // 1) Try ByeMind path (unless explicitly disabled): el LLM extrae intención,
  //    el compilador determinista expande a blueprint completo.
  if (!skipLlm) {
    try {
      const raw = await callByeMind(buildIntentPrompt(prompt, options));
      const intent = parseIntent(raw);
      if (intent) {
        // **FASE 1 INTEGRATION**: predicción automática de capabilities
        const { predictCapabilities } = await import('./domainCapabilityPredictor.js');
        try {
          const prediction = await predictCapabilities(prompt, intent.domain);
          logger.info('[PromptInterpreter] Capability prediction', {
            source: prediction.source,
            confidence: prediction.confidence,
            capabilities: prediction.capabilities,
          });

          // Si la predicción es confiable, enriquecer intent con capabilities predichas
          // (merge con las que el LLM ya encontró, priorizando predicción)
          if (prediction.confidence >= 0.6) {
            const merged = new Set([...prediction.capabilities, ...intent.capabilities]);
            intent.capabilities = [...merged];
            warnings.push(`capabilities_predicted:${prediction.source}`);
          }
        } catch (predError) {
          logger.warn('[PromptInterpreter] Capability prediction failed', {
            error: predError instanceof Error ? predError.message : String(predError),
          });
          warnings.push('prediction_failed');
        }

        const blueprint = compileBlueprint(intent, prompt, options.region || 'global', warnings);
        return { blueprint, source: 'llm', warnings, clarifications };
      }
      warnings.push('llm_output_invalid');
    } catch (err) {
      warnings.push(`llm_unavailable: ${err instanceof Error ? err.message : String(err)}`);
      logger.warn('[PromptInterpreter] ByeMind path failed, falling back to heuristics', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    warnings.push('llm_disabled');
  }

  // 2) Heuristic fallback — always produces a usable, domain-specific blueprint.
  // Run deterministic domain detection and optional reference scraping in parallel (5s timeout).
  const [scraped] = await Promise.all([
    options.skipScrape ? Promise.resolve(null) : scrapeReferenceStructure(prompt, 5000),
  ]);
  if (scraped) {
    warnings.push(`reference_scraped:${scraped.source}`);
  }
  let blueprint = heuristicBlueprint(prompt, options.region || 'global', scraped);

  try {
    const { predictCapabilities } = await import('./domainCapabilityPredictor.js');
    const prediction = await predictCapabilities(prompt, blueprint.domain);
    logger.info('[PromptInterpreter] Capability prediction (heuristic fallback)', {
      source: prediction.source,
      confidence: prediction.confidence,
      capabilities: prediction.capabilities,
    });

    // Merge predicted capabilities (whitelisted) with existing heuristic/domain capabilities
    if (prediction.capabilities.length > 0) {
      const existingCapIds = blueprint.capabilities.map((c) => c.id);
      const validPredicted = prediction.capabilities.filter((id) => SUPPORTED_CAPABILITIES.has(id));
      const mergedIds = new Set([...validPredicted, ...existingCapIds]);
      blueprint.capabilities = [...mergedIds].map((id) => ({
        id,
        label: id
          .split('_')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' '),
      }));
      warnings.push(`capabilities_predicted_heuristic:${prediction.source}`);
    }
  } catch (predError) {
    logger.warn('[PromptInterpreter] Capability prediction failed (heuristic fallback)', {
      error: predError instanceof Error ? predError.message : String(predError),
    });
    warnings.push('prediction_failed_heuristic');
  }

  return { blueprint, source: 'heuristic', warnings, clarifications };
}

// ---------------------------------------------------------------------------
// ByeMind client (rust-llm-sidecar — runners llama.cpp locales, CPU)
// ---------------------------------------------------------------------------

async function callByeMind(userPrompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(`${LLM_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LLM_MODEL,
        prompt: userPrompt,
        stream: false,
        format: 'json',
        options: { temperature: 0.1, num_predict: 700 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`byemind http ${res.status}`);
    }
    const data = (await res.json()) as { response?: string };
    if (!data.response) throw new Error('empty byemind response');
    return data.response;
  } finally {
    clearTimeout(timer);
  }
}

function buildIntentPrompt(prompt: string, options: InterpretOptions): string {
  const capabilities = [...SUPPORTED_CAPABILITIES].join(', ');
  return `You are an intent extractor for an app generator. Read the user request and output ONLY a compact JSON object describing WHAT the app is — NOT the full spec. A deterministic compiler builds endpoints and pages for you.

SCHEMA:
{"name":"short app name","description":"one sentence","domain":"category e.g. booking|ecommerce|saas","capabilities":["ids"],"entities":[{"name":"snake_case","fields":[{"name":"snake_case","type":"string|number|boolean|date|json|uuid","optional":true}]}]}

RULES:
- Output ONLY valid JSON, no markdown, no explanation.
- capabilities MUST only use these ids: ${capabilities}
  FASE 1 Capabilities (high confidence):
    crud_api, data_visualization, auth_system, notifications, realtime,
    search, export_reports, rule_engine, sentiment_tracking, screen_time_analytics,
    co2_tracking, media_generation
- 1 to 4 entities max; each entity 2 to 8 fields. Include the obvious CRUD fields (name/title, status, created_at).
- Infer entities from the domain (e.g. turnos→appointment+client, tienda→product+order).
- name: max 40 chars. domain: one lowercase word.

USER REQUEST: ${prompt}
${options.style ? `STYLE: ${options.style}` : ''}
${options.region ? `REGION: ${options.region}` : ''}

JSON:`;
}

function parseIntent(raw: string): LlmIntent | null {
  try {
    // Strip code fences if the model ignored format:"json"
    const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    const json = JSON.parse(cleaned.slice(start, end + 1));
    const result = LlmIntentSchema.safeParse(json);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Deterministic compiler — intent → full AppBlueprint ("la imprenta")
// ---------------------------------------------------------------------------

function synthesizeCrudEndpoints(entities: EntitySpec[]): EndpointSpec[] {
  const endpoints: EndpointSpec[] = [];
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
  return endpoints;
}

function synthesizePages(entities: EntitySpec[], capabilities: Capability[]): PageSpec[] {
  const pages: PageSpec[] = [
    { route: '/', title: 'Dashboard', layout: 'dashboard', components: [] },
  ];
  for (const entity of entities) {
    pages.push({
      route: `/${entity.name}s`,
      title: `${capitalize(entity.name)}s`,
      layout: 'dashboard',
      components: [],
    });
  }
  if (capabilities.some((c) => c.id === 'auth_system')) {
    pages.push({ route: '/login', title: 'Login', layout: 'auth', components: [] });
  }
  return pages;
}

function compileBlueprint(
  intent: LlmIntent,
  prompt: string,
  region: string,
  warnings: string[]
): AppBlueprint {
  // Capabilities: whitelist filter, dedupe, guarantee minimum viable set
  const seen = new Set<string>();
  const capabilities: Capability[] = [];
  for (const id of intent.capabilities) {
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
  if (!capabilities.some((c) => c.id === 'crud_api')) {
    capabilities.unshift({ id: 'crud_api', label: 'Crud Api' });
  }

  // Entities: coerce field types, ensure non-empty fields
  const seenEntities = new Set<string>();
  const entities: EntitySpec[] = [];
  for (const e of intent.entities) {
    const name = toSnake(e.name);
    if (seenEntities.has(name)) continue;
    const fields = e.fields
      .filter((f) => f.name && f.name.trim().length > 0)
      .map((f) => ({
        name: toSnake(f.name),
        type: (FIELD_TYPES as readonly string[]).includes(f.type)
          ? (f.type as EntitySpec['fields'][number]['type'])
          : 'string',
        ...(f.optional ? { optional: true } : {}),
      }));
    if (fields.length === 0) continue;
    seenEntities.add(name);
    entities.push({ name, fields });
    if (entities.length >= 6) break;
  }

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

  // Endpoints + pages: 100% deterministas — el LLM no los escribe
  const endpoints = synthesizeCrudEndpoints(entities);
  const pages = synthesizePages(entities, capabilities);

  return {
    name: intent.name.trim().slice(0, 80) || 'Mi App',
    description: (intent.description.trim() || prompt).slice(0, 600),
    domain: toSnake(intent.domain).slice(0, 60) || 'saas',
    region,
    capabilities,
    entities,
    endpoints,
    pages,
  };
}

// ---------------------------------------------------------------------------
// Heuristic fallback — domain blueprint registry + hybrid extraction
// ---------------------------------------------------------------------------

function heuristicBlueprint(
  prompt: string,
  region: string,
  scraped: ReferenceScrapeResult | null = null
): AppBlueprint {
  const detection = detectDomainBlueprint(prompt);
  const extraCaps = inferHeuristicCapabilities(prompt);

  let domain: string;
  let defaultName: string;
  let entities: EntitySpec[];
  let pages: PageSpec[];
  let rawCaps: string[];

  if (detection.domainDef) {
    const def = detection.domainDef;
    domain = def.domain;
    defaultName = def.defaultName;
    entities = def.entities.map((e) => ({
      name: e.name,
      fields: e.fields.map((f) => ({ ...f })),
    }));
    pages = def.pages.map((p) => ({ ...p, components: [...p.components] }));
    const aliasCaps =
      detection.matchedAlias && def.aliasExtraCaps?.[detection.matchedAlias]
        ? def.aliasExtraCaps[detection.matchedAlias]
        : [];
    rawCaps = [...new Set([...aliasCaps, ...def.capabilities, ...extraCaps])];
  } else {
    // Hybrid blueprint when no domain meets the 0.6 threshold
    const extractedEntities = extractHybridEntities(prompt);
    const hasCustomEntities = extractedEntities.length > 0 && extractedEntities[0].name !== 'User';
    if (hasCustomEntities && prompt.trim().length >= 8) {
      domain = 'saas';
      defaultName = DOMAIN_BLUEPRINTS.saas.defaultName;
      entities = extractedEntities;
      pages = extractHybridPages(prompt, entities);
      rawCaps = [...new Set(['crud_api', 'data_visualization', ...extraCaps])];
    } else {
      // Generic/empty fallback → saas base blueprint (never "Mi App" / "item")
      const saas = DOMAIN_BLUEPRINTS.saas;
      domain = saas.domain;
      defaultName = saas.defaultName;
      entities = saas.entities.map((e) => ({
        name: e.name,
        fields: e.fields.map((f) => ({ ...f })),
      }));
      pages = saas.pages.map((p) => ({ ...p, components: [...p.components] }));
      rawCaps = [...new Set([...saas.capabilities, ...extraCaps])];
    }
  }

  // Merge optional scraped navigation/capabilities
  if (scraped) {
    const existingRoutes = new Set(pages.map((p) => p.route));
    for (const sp of scraped.pages) {
      if (!existingRoutes.has(sp.route)) {
        existingRoutes.add(sp.route);
        pages.push(sp);
      }
    }
    for (const sc of scraped.capabilities) {
      if (!rawCaps.includes(sc)) rawCaps.push(sc);
    }
  }

  const name = extractName(prompt) || defaultName;
  const endpoints = synthesizeCrudEndpoints(entities);
  const capabilities: Capability[] = rawCaps.map((id) => ({
    id,
    label: id.split('_').map(capitalize).join(' '),
  }));

  return {
    name,
    description: prompt.slice(0, 300),
    domain,
    region,
    capabilities,
    entities,
    endpoints,
    pages,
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
