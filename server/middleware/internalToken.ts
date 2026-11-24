/**
 * Internal service-to-service token resolution.
 *
 * INTERNAL_QUEUE_TOKEN protege endpoints internos (marketing queue,
 * uptime ingest, broadcast). Reglas:
 * - Si la env var está seteada → ese es el token esperado.
 * - En producción SIN la env var → null (fail-closed: el caller debe
 *   rechazar con 503, nunca aceptar un default conocido).
 * - En desarrollo sin la env var → 'change-me' (conveniencia local).
 */
export function resolveInternalToken(): string | null {
  const token = process.env.INTERNAL_QUEUE_TOKEN;
  if (token) return token;
  if (process.env.NODE_ENV === 'production') return null;
  return 'change-me';
}
