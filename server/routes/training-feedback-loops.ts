/**
 * Training Feedback Loops — Phase 2 Endpoints
 *
 * API endpoints para:
 * 1. Prediction feedback en tiempo real (predicción → feedback real → métrica actualizada)
 * 2. Broadcast de insights cross-agent de alto valor
 * 3. Extracto de unknown unknowns y conversión a training data
 * 4. Training orchestrator auto-training de agentes
 * 5. Coherence metrics dashboard
 *
 * Integración:
 * - Llama a rust-autonomous-sidecar (/api/v1/training/*)
 * - Almacena estado en Supabase (training_feedback, cross_agent_insights, unknown_unknowns)
 * - Emite eventos a Redis para streaming real-time
 */

import { Router, Request, Response } from 'express';
import axios, { AxiosError } from 'axios';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getRedisClient } from '../utils/redis.js';

const router = Router();

// ============================================================================
// TYPES
// ============================================================================

interface PredictionFeedbackRequest {
  prediction_id: string;
  domain: string; // repo:code_quality, knowledge:ESG, etc.
  predicted_value: number;
  actual_value: number;
  confidence_pct: number; // 0–100
  was_successful: boolean;
  metadata?: Record<string, any>;
  /** Método que generó la predicción (stats_ema, ml_v1, llm...). */
  method_id?: string;
  /** Features numéricas para el dataset ML del ensemble. */
  features?: Record<string, number>;
}

interface PredictionFeedbackResponse {
  accuracy_delta: number;
  new_accuracy_metric: number; // por dominio
  thresholds_adjusted: boolean;
  suggestions: string[];
  feedback_id: string;
}

interface CrossAgentInsightRequest {
  source_agent: string;
  insight_content: string;
  confidence: number; // 0.0–1.0
  applicable_to_agents: string[];
  domain?: string;
  metadata?: Record<string, any>;
}

interface TrainingTaskRequest {
  agent_name: string;
  domain: string;
  corpus_size: number;
  validation_enabled: boolean;
  store_results: boolean;
}

interface CoherenceMetricsResponse {
  dataset_coherence_score: number;
  cross_agent_alignment: number;
  feedback_loop_latency_secs: number;
  unknown_unknowns_rate: number;
  training_data_currency: number;
  measured_at: string;
}

// ============================================================================
// ENDPOINT 1: Prediction Feedback (Real-time Loop Closure)
// ============================================================================

/**
 * POST /api/v1/training/prediction-feedback
 *
 * Registra feedback real de una predicción ejecutada.
 *
 * Flow:
 * 1. Recibe prediction_id, predicted_value, actual_value
 * 2. Calcula accuracy_delta
 * 3. Llama a rust-autonomous-sidecar para actualizar PredictionFeedbackLoop
 * 4. Registra en Supabase table `training_feedback`
 * 5. Si accuracy baja, auto-trigger ajuste de thresholds
 * 6. Emite evento Redis para streaming
 * 7. Detecta unknown_unknowns (si |predicted - actual| > 3*stddev)
 */
router.post('/prediction-feedback', async (req: Request, res: Response) => {
  try {
    const feedback: PredictionFeedbackRequest = req.body;
    const redis = await getRedisClient();

    console.log(
      `[TrainingFeedbackLoop] Registrando feedback: prediction=${feedback.prediction_id}, domain=${feedback.domain}, predicted=${feedback.predicted_value}, actual=${feedback.actual_value}`
    );

    // 1. Calcular delta
    const accuracy_delta = feedback.actual_value - feedback.predicted_value;
    const abs_error_pct = (Math.abs(accuracy_delta) / Math.max(1, feedback.predicted_value)) * 100;

    // 2. Llamar al prediction-sidecar (:8087) — endpoint real de learning.
    // Antes apuntaba a RUST_SIDECAR_URL:/api/v1/training/feedback que no
    // existía en ningún servicio (código muerto).
    const rustResponse = await axios
      .post(
        `${process.env.RUST_PREDICTION_SIDECAR_URL || 'http://localhost:8087'}/api/v1/predictions/learning/feedback-scalar`,
        {
          prediction_id: feedback.prediction_id,
          domain: feedback.domain,
          predicted_value: feedback.predicted_value,
          actual_value: feedback.actual_value,
          confidence_pct: feedback.confidence_pct,
          was_successful: feedback.was_successful,
          // Atribución por método + features para el ensemble/ML del sidecar.
          ...(feedback.method_id ? { method_id: feedback.method_id } : {}),
          ...(feedback.features ? { features: feedback.features } : {}),
          ...(feedback.metadata ? { metadata: feedback.metadata } : {}),
        }
      )
      .catch((err) => {
        console.warn(`[TrainingFeedbackLoop] Rust backend unavailable:`, err.message);
        return null;
      });

    const rustData = rustResponse?.data || {};

    // 3. Persistir en Supabase
    const { data: feedbackRecord, error: dbError } = await supabaseAdmin
      .from('training_feedback')
      .insert([
        {
          prediction_id: feedback.prediction_id,
          domain: feedback.domain,
          predicted_value: feedback.predicted_value,
          actual_value: feedback.actual_value,
          accuracy_delta,
          abs_error_pct,
          confidence_pct: feedback.confidence_pct,
          was_successful: feedback.was_successful,
          metadata: feedback.metadata || {},
          created_at: new Date().toISOString(),
        },
      ])
      .select();

    if (dbError) {
      console.error('[TrainingFeedbackLoop] DB error:', dbError);
      return res.status(500).json({ error: dbError.message });
    }

    const feedback_id = feedbackRecord?.[0]?.id || 'unknown';

    // 4. Detectar unknown unknowns (si error es anómalo)
    if (abs_error_pct > 30) {
      console.warn(
        `[TrainingFeedbackLoop] Unknown unknown detected: ${abs_error_pct}% error on ${feedback.prediction_id}`
      );

      // Persistir en tabla unknown_unknowns
      await supabaseAdmin.from('unknown_unknowns').insert([
        {
          feedback_id,
          prediction_id: feedback.prediction_id,
          error_pct: abs_error_pct,
          actual_value: feedback.actual_value,
          predicted_value: feedback.predicted_value,
          description: `High error: predicted ${feedback.predicted_value}, actual ${feedback.actual_value}`,
          status: 'detected',
          created_at: new Date().toISOString(),
        },
      ]);

      // Emitir evento para auto-investigación
      if (redis) {
        await redis
          .xadd(
            'byebut:unknown_unknowns',
            '*',
            'prediction_id',
            feedback.prediction_id,
            'error_pct',
            String(abs_error_pct),
            'timestamp',
            new Date().toISOString()
          )
          .catch((err) => console.warn('[Redis] XADD failed:', err.message));
      }
    }

    // 5. Respuesta
    const response: PredictionFeedbackResponse = {
      accuracy_delta,
      new_accuracy_metric: rustData.new_accuracy_metric || 0,
      thresholds_adjusted: rustData.thresholds_adjusted || false,
      suggestions: rustData.suggestions || [],
      feedback_id,
    };

    // 6. Emitir evento para streaming
    if (redis) {
      await redis
        .xadd(
          'byebut:training_feedback',
          '*',
          'feedback_id',
          feedback_id,
          'prediction_id',
          feedback.prediction_id,
          'accuracy_delta',
          String(accuracy_delta),
          'timestamp',
          new Date().toISOString()
        )
        .catch((err) => console.warn('[Redis] XADD failed:', err.message));
    }

    res.json(response);
  } catch (error) {
    console.error('[TrainingFeedbackLoop] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 2: Broadcast High-Value Insights
// ============================================================================

/**
 * POST /api/v1/training/broadcast-insight
 *
 * Cuando CrossAgentLearning detecta un insight de alto valor (confidence > 0.85),
 * multibroadcast a agentes interesados.
 *
 * Flow:
 * 1. Recibe insight + source_agent + confidence + applicable_agents
 * 2. Valida que confidence > 0.75
 * 3. Persiste en Supabase `cross_agent_insights`
 * 4. Emite a Redis Streams para que agentes lo consuman (push model)
 * 5. Registra en audit trail
 */
router.post('/broadcast-insight', async (req: Request, res: Response) => {
  try {
    const insight: CrossAgentInsightRequest = req.body;

    if (insight.confidence < 0.75) {
      return res.status(400).json({ error: 'Confidence must be ≥ 0.75 for broadcast' });
    }

    console.log(
      `[CrossAgentInsight] Broadcasting from ${insight.source_agent}: confidence=${insight.confidence}`
    );

    // 1. Persistir en Supabase
    const { data: insightRecord, error: dbError } = await supabaseAdmin
      .from('cross_agent_insights')
      .insert([
        {
          source_agent: insight.source_agent,
          content: insight.insight_content,
          confidence: insight.confidence,
          applicable_to_agents: insight.applicable_to_agents,
          domain: insight.domain || 'general',
          status: 'broadcast',
          metadata: insight.metadata || {},
          created_at: new Date().toISOString(),
        },
      ])
      .select();

    if (dbError) {
      console.error('[CrossAgentInsight] DB error:', dbError);
      return res.status(500).json({ error: dbError.message });
    }

    const insight_id = insightRecord?.[0]?.id || 'unknown';

    // 2. Emitir a Redis para cada agente target (stream: agente:insights:{name})
    const redisClient = await getRedisClient();
    if (redisClient) {
      for (const target_agent of insight.applicable_to_agents) {
        try {
          await redisClient.xadd(
            `byebut:agent_insights:${target_agent}`,
            '*',
            'insight_id',
            insight_id,
            'source_agent',
            insight.source_agent,
            'content',
            insight.insight_content,
            'confidence',
            String(insight.confidence),
            'timestamp',
            new Date().toISOString()
          );
        } catch (err) {
          console.warn(`[Redis] Failed to broadcast to ${target_agent}:`, err);
        }
      }
    }

    // 3. Audit trail
    console.log(
      `[CrossAgentInsight] Broadcasted to ${insight.applicable_to_agents.length} agents: ${insight.applicable_to_agents.join(', ')}`
    );

    res.json({
      insight_id,
      broadcasted_to: insight.applicable_to_agents.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[CrossAgentInsight] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 3: Extract Unknown Unknowns → Training Data
// ============================================================================

/**
 * POST /api/v1/training/extract-unknown-unknowns
 *
 * Ejecutado periódicamente (cada 6 horas):
 * 1. Consultar tabla `unknown_unknowns` con status='detected'
 * 2. Para cada anomalía, generar una "investigación" task
 * 3. Asignar a agentes disponibles para analizar
 * 4. Convertir resultados en nuevo SFT entry
 * 5. Append a `canonical/self_generated/unknown_unknowns_learned.jsonl`
 * 6. Reload dataset automáticamente
 */
router.post('/extract-unknown-unknowns', async (req: Request, res: Response) => {
  try {
    console.log('[ExtractUnknownUnknowns] Iniciando extracción de anomalías...');

    // 1. Consultar anomalías no procesadas
    const { data: unknownUnknowns, error: queryError } = await supabaseAdmin
      .from('unknown_unknowns')
      .select('*')
      .eq('status', 'detected')
      .order('created_at', { ascending: true })
      .limit(10);

    if (queryError) {
      console.error('[ExtractUnknownUnknowns] DB error:', queryError);
      return res.status(500).json({ error: queryError.message });
    }

    if (!unknownUnknowns || unknownUnknowns.length === 0) {
      return res.json({ extracted: 0, message: 'No anomalies to process' });
    }

    console.log(
      `[ExtractUnknownUnknowns] Found ${unknownUnknowns.length} anomalies to investigate`
    );

    let extracted = 0;

    for (const anomaly of unknownUnknowns) {
      try {
        // 2. Generar investigación task para agentes (stub: aquí iría lógica de asignación)
        const investigation = {
          prediction_id: anomaly.prediction_id,
          error_pct: anomaly.error_pct,
          description: anomaly.description,
          analysis: `Investigar por qué la predicción fue tan errónea: ${anomaly.predicted_value} (predicted) vs ${anomaly.actual_value} (actual)`,
        };

        // 3. Convertir en SFT entry (stub: simplificado)
        const sftEntry = {
          entry_id: `uu-${anomaly.id}`,
          domain: 'repo:predictions', // Dominio genérico para unknown unknowns
          input: {
            query: `Why did the prediction for ${anomaly.prediction_id} fail by ${anomaly.error_pct}%?`,
          },
          expected_output: `Root cause analysis needed. Predicted: ${anomaly.predicted_value}, Actual: ${anomaly.actual_value}. Suggests model miscalibration or distribution shift.`,
          confidence: 0.7, // Start low, será validado cruzadamente
          source_agent: 'UnknownUnknownExtractor',
          verified_by: null,
          ingested_at: new Date().toISOString(),
          tags: ['unknown_unknown', 'anomaly_investigation'],
          audit_log: [
            {
              action: 'created_from_anomaly',
              actor: 'system',
              timestamp: new Date().toISOString(),
              details: { anomaly_id: anomaly.id },
            },
          ],
        };

        // 4. Ingesta REAL al dataset canónico: POST al autonomous-sidecar
        // /api/v1/subagents/dataset/examples → self_generated/self_training.jsonl
        // → reload del CanonicalDataset en memoria. Antes era un stub que
        // solo hacía console.log y el conocimiento se perdía.
        const autonomousUrl = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://localhost:8084';
        await axios
          .post(`${autonomousUrl}/api/v1/subagents/dataset/examples`, {
            query: sftEntry.input.query,
            output: sftEntry.expected_output,
            domain: sftEntry.domain,
            source_agent: sftEntry.source_agent,
          })
          .catch((ingestErr: AxiosError) => {
            console.warn(
              `[ExtractUnknownUnknowns] Dataset ingest failed for ${anomaly.id}:`,
              ingestErr.message
            );
          });

        // 5. Marcar la anomalía como procesada
        await supabaseAdmin
          .from('unknown_unknowns')
          .update({
            status: 'processed',
            sft_entry: sftEntry,
            processed_at: new Date().toISOString(),
          })
          .eq('id', anomaly.id);

        console.log(`[ExtractUnknownUnknowns] Ingested SFT entry from anomaly ${anomaly.id}`);

        extracted++;
      } catch (err) {
        console.error(`[ExtractUnknownUnknowns] Error processing anomaly ${anomaly.id}:`, err);
      }
    }

    // 6. El dataset se recarga solo: append_example() en el sidecar llama
    // reload_canonical_dataset() tras cada ingest (no hace falta reload manual).
    console.log(
      `[ExtractUnknownUnknowns] Extracted ${extracted} anomalies into canonical dataset.`
    );

    res.json({
      extracted,
      message: `Processed ${extracted}/${unknownUnknowns.length} anomalies. Dataset will reload automatically.`,
    });
  } catch (error) {
    console.error('[ExtractUnknownUnknowns] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 4: Auto-Train Agent (Orchestrator)
// ============================================================================

/**
 * POST /api/v1/training/train-agent
 *
 * Entrenar un agente específico en su dominio especializado.
 *
 * Body:
 * {
 *   "agent_name": "AutoRepairAgent",
 *   "domain": "repairs:fixes",
 *   "corpus_size": 50,
 *   "validation_enabled": true,
 *   "store_results": true
 * }
 */
router.post('/train-agent', async (req: Request, res: Response) => {
  try {
    const task: TrainingTaskRequest = req.body;
    const redis = await getRedisClient();

    console.log(
      `[TrainingOrchestrator] Training ${task.agent_name} in domain ${task.domain} with corpus_size=${task.corpus_size}`
    );

    // 1. Llamar a rust-autonomous-sidecar para ejecutar training
    const rustResponse = await axios
      .post(
        `${process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://localhost:8084'}/api/v1/training/train-agent`,
        task,
        { timeout: 300000 } // 5 min timeout
      )
      .catch((err: AxiosError) => {
        console.error('[TrainingOrchestrator] Rust error:', err.message);
        return null;
      });

    if (!rustResponse) {
      return res.status(500).json({ error: 'Rust sidecar unavailable or timeout' });
    }

    const trainingResult = rustResponse.data;

    // 2. Persistir resultados si store_results=true
    if (task.store_results) {
      await supabaseAdmin.from('training_passes').insert([
        {
          pass_id: trainingResult.pass_id || `pass-${Date.now()}`,
          agent_name: task.agent_name,
          domain: task.domain,
          corpus_size: task.corpus_size,
          accuracy_avg: trainingResult.accuracy_avg || 0,
          accuracy_std: trainingResult.accuracy_std || 0,
          unknown_unknowns_detected: trainingResult.unknown_unknowns_detected || 0,
          new_training_examples: trainingResult.new_training_examples || 0,
          improvement_delta: trainingResult.improvement_delta || 0,
          duration_secs: trainingResult.duration_secs || 0,
          created_at: new Date().toISOString(),
        },
      ]);
    }

    // 3. Emitir evento Redis
    if (redis) {
      await redis
        .xadd(
          'byebut:training_passes',
          '*',
          'agent_name',
          task.agent_name,
          'domain',
          task.domain,
          'accuracy_avg',
          String(trainingResult.accuracy_avg || 0),
          'timestamp',
          new Date().toISOString()
        )
        .catch((err) => console.warn('[Redis] XADD failed:', err.message));
    }

    res.json({
      pass_id: trainingResult.pass_id,
      agent_name: task.agent_name,
      accuracy_avg: trainingResult.accuracy_avg,
      message: `Training complete. Accuracy: ${((trainingResult.accuracy_avg || 0) * 100).toFixed(1)}%`,
    });
  } catch (error) {
    console.error('[TrainingOrchestrator] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 5: Coherence Metrics
// ============================================================================

/**
 * GET /api/v1/training/coherence-metrics
 *
 * Devuelve métricas de coherencia actual del sistema.
 */
router.get('/coherence-metrics', async (req: Request, res: Response) => {
  try {
    // 1. Consultar métricas de Supabase (o cacheadas en Redis)
    const { data: latestMetrics } = await supabaseAdmin
      .from('coherence_metrics')
      .select('*')
      .order('measured_at', { ascending: false })
      .limit(1);

    if (!latestMetrics || latestMetrics.length === 0) {
      // Sin datos medidos: no inventar defaults. has_data=false y métricas null.
      return res.json({
        has_data: false,
        dataset_coherence_score: null,
        cross_agent_alignment: null,
        feedback_loop_latency_secs: null,
        unknown_unknowns_rate: null,
        training_data_currency: null,
        measured_at: null,
      } as unknown as CoherenceMetricsResponse);
    }

    return res.json({
      has_data: true,
      ...(latestMetrics[0] as CoherenceMetricsResponse),
    } as CoherenceMetricsResponse);
  } catch (error) {
    console.error('[CoherenceMetrics] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 6: Consolidate Metrics (periodic task)
// ============================================================================

/**
 * POST /api/v1/training/consolidate-metrics
 *
 * Ejecutado por CI job diariamente para consolidar métricas.
 * Calcula coherence score, alignment, etc. y persiste en Supabase.
 */
router.post('/consolidate-metrics', async (req: Request, res: Response) => {
  try {
    console.log('[ConsolidateMetrics] Consolidating training metrics...');

    // (Stub) Llamar al autonomous-sidecar (:8084) para métricas reales del
    // pipeline de entrenamiento (dataset, agentes, fingerprint).
    const rustResponse = await axios
      .get(
        `${process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://localhost:8084'}/api/v1/training/metrics`,
        {
          timeout: 60000,
        }
      )
      .catch((err) => {
        console.warn('[ConsolidateMetrics] Rust backend unavailable:', err.message);
        return null;
      });

    if (!rustResponse) {
      return res.status(500).json({ error: 'Rust sidecar unavailable' });
    }

    const metrics = rustResponse.data;

    // Solo persistir campos que el sidecar realmente reportó.
    // NO rellenar con defaults: una métrica ausente no es una métrica medida.
    const row: Record<string, number | string> = {
      measured_at: new Date().toISOString(),
    };
    const metricFields = [
      'dataset_coherence_score',
      'cross_agent_alignment',
      'feedback_loop_latency_secs',
      'unknown_unknowns_rate',
      'training_data_currency',
    ] as const;
    let persistedFields = 0;
    for (const field of metricFields) {
      const value = metrics?.[field];
      if (typeof value === 'number' && Number.isFinite(value)) {
        row[field] = value;
        persistedFields += 1;
      }
    }

    if (persistedFields === 0) {
      return res.status(502).json({
        error: 'SIDECAR_METRICS_INCOMPLETE',
        message:
          'El sidecar no devolvió ninguna métrica numérica válida; no se persistió nada en coherence_metrics.',
        metrics,
      });
    }

    const { error: insertError } = await supabaseAdmin
      .from('coherence_metrics')
      .insert([row]);

    if (insertError) {
      return res.status(500).json({ error: insertError.message });
    }

    res.json({
      message: 'Metrics consolidated',
      persisted_fields: persistedFields,
      metrics,
    });
  } catch (error) {
    console.error('[ConsolidateMetrics] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

// ============================================================================
// ENDPOINT 7: Cross-Validate Example (spot-check)
// ============================================================================

/**
 * POST /api/v1/training/cross-validate-example
 *
 * Todos los 12 agentes procesan el mismo ejemplo.
 * Mide consenso y detecta divergencias.
 */
router.post('/cross-validate-example', async (req: Request, res: Response) => {
  try {
    const { example_id, domain } = req.body;

    console.log(`[CrossValidate] Validating example ${example_id} in domain ${domain}`);

    // Llamar a Rust backend
    const rustResponse = await axios
      .post(
        `${process.env.RUST_SIDECAR_URL || 'http://localhost:8084'}/api/v1/training/cross-validate`,
        { example_id, domain },
        { timeout: 300000 }
      )
      .catch((err) => {
        console.error('[CrossValidate] Rust error:', err.message);
        return null;
      });

    if (!rustResponse) {
      return res.status(500).json({ error: 'Rust sidecar unavailable' });
    }

    const validationResult = rustResponse.data;

    // Persistir resultado
    await supabaseAdmin.from('cross_validations').insert([
      {
        example_id,
        domain,
        consensus_score: validationResult.consensus_score,
        agreement_count: validationResult.agreement_count,
        divergence_detected: validationResult.consensus_score < 0.7,
        divergence_analysis: validationResult.divergence_analysis,
        created_at: new Date().toISOString(),
      },
    ]);

    res.json(validationResult);
  } catch (error) {
    console.error('[CrossValidate] Error:', error);
    res.status(500).json({ error: String(error) });
  }

  return;
});

export default router;
