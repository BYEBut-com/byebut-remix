/**
 * Contexto de request async (AsyncLocalStorage) para propagación de
 * correlación: requestLogger guarda el correlation ID acá y cualquier
 * cliente saliente (rustBridge axios, etc.) lo lee sin cambiar firmas.
 * Convención: docs/adr/0001-request-correlation-headers.md
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  correlationId?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContextStore>();

export function getCorrelationId(): string | undefined {
  return requestContext.getStore()?.correlationId;
}
