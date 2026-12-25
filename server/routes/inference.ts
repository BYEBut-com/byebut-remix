/**
 * Inference — clasificador de tipos de inferencia + métricas.
 *
 * Spec: docs/INFERENCE_TRIAD_SPEC.md §Fase 2.
 *
 *  - POST /classify  {text?|task?} → {inference_type, machinery,
 *    min_evidence, confidence, source, latency_ms}
 *      Fast-path reglas deterministas; si no decide → LLM :8092;
 *      si el LLM falla → inductive/fallback honesto.
 *  - GET  /metrics   contadores del clasificador + distribución de
 *    inference_type en env_beliefs/actor_beliefs (has_data:false si la
 *    migración aún no corrió — nunca crashea).
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { logger } from '../services/logger.js';
import { classifyByRules, type InferenceType } from '../services/inferenceTypes.js';
import { recordClassify, snapshot as metricsSnapshot } from '../services/inferenceMetrics.js';
import { llmBaseUrl, extractChatContent } from '../services/envSignals.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();
const LLM_TIMEOUT_MS = 30_000;
const RULES_CONFIDENCE_THRESHOLD = 0.6;

const MACHINERY: Record<InferenceType, string> = {
  deductive: 'rule_engine',
  inductive: 'prediction_sidecar',
  abductive: 'duo',
};

const MIN_EVIDENCE: Record<InferenceType, string> = {
  deductive: 'fuente primaria T1 + aserción verificable',
  inductive: 'muestra estadística suficiente + intervalo de confianza',
  abductive: 'falsifier declarado + evidencia causal contrastable',
};

function classifyWithLlm(
  text: string
): Promise<{ type: InferenceType; confidence: number } | null> {
  const prompt = [
    'Clasificá el siguiente texto en UN tipo de inferencia y respondé SOLO JSON:',
    '{"inference_type":"deductive|inductive|abductive","confidence":0..1}',
    'deductive=hecho verificable/cumplimiento/regla; inductive=estadística/tendencia/forecast;',
    'abductive=explicación causal (por qué). Texto:',
    text.slice(0, 2000),
  ].join('\n');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.BYEBUT_LLM_API_KEY?.trim();
  if (apiKey) headers['x-api-key'] = apiKey;

  return axios
    .post(
      `${llmBaseUrl()}/api/chat`,
      {
        model: process.env.INFERENCE_CLASSIFY_MODEL?.trim() || 'gemini-flash-lite-latest',
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        temperature: 0,
        max_tokens: 120,
        task_type: 'classification',
      },
      { timeout: LLM_TIMEOUT_MS, headers }
    )
    .then((res) => {
      const content = extractChatContent(res.data);
      const match = content.match(/\{[^}]*"inference_type"[^}]*\}/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]) as { inference_type?: string; confidence?: number };
      const type = parsed.inference_type as InferenceType | undefined;
      if (type !== 'deductive' && type !== 'inductive' && type !== 'abductive') return null;
      const confidence =
        typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5;
      return { type, confidence };
    })
    .catch(() => null);
}

router.post('/classify', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const body = (req.body ?? {}) as { text?: unknown; task?: unknown };
    const text = [body.text, body.task]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join('\n')
      .slice(0, 4000);
    if (!text.trim()) {
      res.status(400).json({ error: 'text_or_task_required' });
      return;
    }

    const rules = classifyByRules(text);
    let result: { inference_type: InferenceType; confidence: number; source: string };

    if (rules.confidence >= RULES_CONFIDENCE_THRESHOLD) {
      result = {
        inference_type: rules.inference_type,
        confidence: rules.confidence,
        source: 'rules',
      };
    } else {
      const llm = await classifyWithLlm(text);
      result = llm
        ? { inference_type: llm.type, confidence: llm.confidence, source: 'llm' }
        : { inference_type: 'inductive', confidence: 0.2, source: 'fallback' };
    }

    const latencyMs = Date.now() - started;
    recordClassify(result.inference_type, latencyMs, result.source);

    res.json({
      inference_type: result.inference_type,
      machinery: MACHINERY[result.inference_type],
      min_evidence: MIN_EVIDENCE[result.inference_type],
      confidence: result.confidence,
      source: result.source,
      latency_ms: latencyMs,
    });
  } catch (err) {
    logger.error('[inference] classify falló', { error: (err as Error).message });
    res.status(500).json({ error: 'classify_failed' });
  }
});

router.get('/metrics', async (_req: Request, res: Response) => {
  try {
    const base = metricsSnapshot();
    const beliefs_by_type: Record<string, number> = {};
    // Fase 3: abductive exige falsifier — contabilidad de cumplimiento.
    const abductive_falsifier: Record<string, number> = { with_falsifier: 0, missing_falsifier: 0 };
    let has_data = true;
    for (const table of ['env_beliefs', 'actor_beliefs']) {
      const { data, error } = await supabaseAdmin
        .from(table)
        .select('inference_type, falsifier')
        .not('inference_type', 'is', null)
        .limit(10000);
      if (error) {
        // Columna aún no migrada o tabla inaccesible → honesto, no crash.
        has_data = false;
        continue;
      }
      for (const row of data ?? {}) {
        const r = row as { inference_type?: string; falsifier?: string | null };
        const t = r.inference_type ?? 'null';
        beliefs_by_type[`${table}:${t}`] = (beliefs_by_type[`${table}:${t}`] ?? 0) + 1;
        if (t === 'abductive') {
          const has = typeof r.falsifier === 'string' && r.falsifier.trim().length > 0;
          const key = has ? 'with_falsifier' : 'missing_falsifier';
          abductive_falsifier[key] = (abductive_falsifier[key] ?? 0) + 1;
        }
      }
    }
    res.json({
      ...base,
      beliefs_by_type: has_data ? beliefs_by_type : null,
      abductive_falsifier: has_data ? abductive_falsifier : null,
      has_data,
    });
  } catch (err) {
    logger.error('[inference] metrics falló', { error: (err as Error).message });
    res.status(500).json({ error: 'metrics_failed' });
  }
});

export default router;
