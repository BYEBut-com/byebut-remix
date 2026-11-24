import axios from 'axios';
import { logger } from './logger.js';
import { powerEnsure, powerServiceForUrl } from './powerGovernor.js';

export function getPredictionSidecarUrls(): string[] {
  const urls = [
    process.env.RUST_PREDICTION_SIDECAR_URL,
    process.env.RUST_SIDECAR_URL,
    'http://localhost:8087',
    'http://localhost:8080',
  ].filter((value): value is string => Boolean(value && value.trim()));

  return Array.from(new Set(urls.map((url) => url.replace(/\/$/, ''))));
}

export async function requestPredictionSidecar<T = unknown>(
  method: 'get' | 'post',
  path: string,
  body?: unknown,
  timeout = 500
): Promise<T> {
  const urls = getPredictionSidecarUrls();
  let lastError: unknown = null;

  for (const baseUrl of urls) {
    try {
      const url = `${baseUrl}${path}`;
      // Wake-on-demand: despierta el sidecar si el power governor lo
      // durmió (asleep). ~1-3ms en caliente; null si no gobernado.
      const powerService = powerServiceForUrl(baseUrl);
      if (powerService) await powerEnsure(powerService);
      // :8087 exige x-sidecar-key en rutas no-health; el secret vive en .env.
      const sidecarHeaders = process.env.SIDECAR_API_KEY
        ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
        : undefined;
      const response =
        method === 'get'
          ? await axios.get<T>(url, {
              timeout,
              headers: sidecarHeaders,
              validateStatus: () => true,
            })
          : await axios.post<T>(url, body, {
              timeout,
              headers: sidecarHeaders,
              validateStatus: () => true,
            });

      const httpStatus = typeof response?.status === 'number' ? response.status : 200;
      const payload = response && 'data' in response ? response.data : response;

      if (httpStatus >= 200 && httpStatus < 300) {
        return (payload ?? response) as T;
      }

      if (httpStatus === 404 || httpStatus === 405 || httpStatus === 501) {
        lastError = new Error(`Prediction endpoint unavailable at ${url} (${httpStatus})`);
        continue;
      }

      throw new Error(`Prediction sidecar responded with status ${httpStatus}`);
    } catch (error) {
      lastError = error;
    }
  }

  logger.warn('[PredictionSidecar] No prediction sidecar responded successfully', {
    urls,
    path,
    last_error: lastError instanceof Error ? lastError.message : String(lastError),
  });

  throw lastError ?? new Error('Prediction sidecar unavailable');
}
