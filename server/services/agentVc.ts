/**
 * Agent VC headers — autenticación de callers internos por Verifiable
 * Credential (W3C VC firmada Ed25519 por :8080).
 *
 * El gate `agent_vc` de rust-autonomous-sidecar (:8084) exige `x-agent-vc`
 * en los endpoints de ejecución (/execute, /tasks, /duo, engine execute)
 * cuando BYEBUT_AGENT_VC_MODE=enforce. En audit solo loguea.
 *
 * Convención de env (emitidas vía POST :8080/api/vc/agents/issue):
 *   BYEBUT_AGENT_VC            → credencial genérica dev-tooling (scripts)
 *   BYEBUT_AGENT_VC_EXPRESS    → backend Express (este proceso)
 *   BYEBUT_AGENT_VC_SELFPLAY   → rust-prediction-sidecar self-play
 *   BYEBUT_AGENT_VC_INTERNAL   → self-calls dentro de :8084 (event_reactor)
 *
 * Cada servicio usa su credencial específica con fallback a la genérica.
 */

function vcValue(specific?: string): string | undefined {
  const v = (specific ? process.env[specific] : undefined) ?? process.env.BYEBUT_AGENT_VC;
  const t = v?.trim();
  return t ? t : undefined;
}

/** Headers para el backend Express → sidecars gated. */
export function agentVcHeaders(): Record<string, string> {
  const vc = vcValue('BYEBUT_AGENT_VC_EXPRESS');
  return vc ? { 'x-agent-vc': vc } : {};
}
