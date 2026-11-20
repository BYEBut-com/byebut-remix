interface AgentTrafficEvent {
  userAgent: string | null;
  path: string;
  format: string;
  timestamp: string;
}

/**
 * Emitte un evento de tráfico de agentes IA (fire-and-forget).
 * Solo envía si AGENT_TRAFFIC_INGEST_URL está definida; nunca lanza
 * excepciones ni bloquea la respuesta del route handler.
 */
export async function emitAgentTrafficEvent(evt: AgentTrafficEvent): Promise<void> {
  const url = process.env.AGENT_TRAFFIC_INGEST_URL;
  if (!url) return;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evt),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch {
    // best-effort: la telemetría nunca rompe el contenido servido
  }
}
