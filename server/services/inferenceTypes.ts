/**
 * Inference Types — clasificador determinista de tipos de inferencia.
 *
 * Spec: docs/INFERENCE_TRIAD_SPEC.md §Fase 1.
 *  - deductive: hecho verificable, cumplimiento, deducción formal
 *  - inductive: correlación, trend, forecast, evidencia estadística
 *  - abductive: explicación causal (exige falsifier)
 *
 * Reglas primero (deterministas, gratis); el LLM es fallback en la ruta.
 * Default honesto: 'inductive' — la evidencia empírica es el caso medio.
 */

export type InferenceType = 'deductive' | 'inductive' | 'abductive';

export const INFERENCE_TYPES: readonly InferenceType[] = ['deductive', 'inductive', 'abductive'];

const ABDUCTIVE_RE =
  /(caus[oó]|causa|porque|debido a|empuj|gatill|trigger|caused|because|drives|leads? to|explica por qu[eé]|root cause|por qu[eé] pas[oó])/i;
const DEDUCTIVE_RE =
  /(cumple|cumplimiento|norma|ley\b|regulaci[oó]n|certifica|verificable|debe\b|deber[ií]a|proh[ií]be|shall\b|must\b|compliance|regulation|legal|obligatorio|requisito|conforme a|art[ií]culo)/i;
const INDUCTIVE_RE =
  /(probabilidad|tasa|trend|forecast|pron[oó]stico|correlaci[oó]n|crece|aumenta|decrece|promedio|estad[ií]stic|predict|growth|increase|decline|promedio|media\b|tendencia)/i;

export interface RuleClassification {
  inference_type: InferenceType;
  confidence: number;
  source: 'rules';
  matched: string | null;
}

/**
 * Clasifica texto libre (belief_key + belief_value + falsifier, o un task).
 * Reglas con prioridad: abductiva (causal explícito) > deductiva (norma)
 * > inductiva (estadística). Sin match → inductive con confidence baja.
 */
export function classifyByRules(text: string): RuleClassification {
  const t = String(text ?? '').slice(0, 4000);
  if (!t.trim()) {
    return { inference_type: 'inductive', confidence: 0.2, source: 'rules', matched: null };
  }
  const ab = t.match(ABDUCTIVE_RE);
  if (ab) {
    return { inference_type: 'abductive', confidence: 0.7, source: 'rules', matched: ab[0] };
  }
  const de = t.match(DEDUCTIVE_RE);
  if (de) {
    return { inference_type: 'deductive', confidence: 0.65, source: 'rules', matched: de[0] };
  }
  const in_ = t.match(INDUCTIVE_RE);
  if (in_) {
    return { inference_type: 'inductive', confidence: 0.6, source: 'rules', matched: in_[0] };
  }
  return { inference_type: 'inductive', confidence: 0.3, source: 'rules', matched: null };
}
