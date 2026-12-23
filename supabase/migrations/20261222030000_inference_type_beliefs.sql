-- Inference Triad Fase 1 — inference_type en beliefs (env + actor).
-- Spec: docs/INFERENCE_TRIAD_SPEC.md §Fase 1.
-- deductive: hecho verificable / cumplimiento / deducción formal;
-- inductive: correlación, trend, forecast, evidencia estadística;
-- abductive: explicación causal (exige falsifier — ver mind model).
-- NULL permitido para filas históricas — no hay backfill.

ALTER TABLE env_beliefs
  ADD COLUMN IF NOT EXISTS inference_type TEXT
  CHECK (inference_type IS NULL OR inference_type IN ('deductive','inductive','abductive'));

ALTER TABLE actor_beliefs
  ADD COLUMN IF NOT EXISTS inference_type TEXT
  CHECK (inference_type IS NULL OR inference_type IN ('deductive','inductive','abductive'));
