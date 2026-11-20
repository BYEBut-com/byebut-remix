/**
 * useLandingContent - Lee el content store de la landing (Express + Postgres).
 *
 * GET /api/v1/landing/content?segment=X&locale=es → { sections: {...} }
 * Solo status='live' llega al frontend; los drafts viven en la cola de
 * aprobación admin. Si el store está vacío o el backend cae, devuelve null
 * y cada sección usa su copy hardcodeado como fallback — la landing nunca
 * se rompe por falta de contenido.
 *
 * Cache: una sola fetch por (segment, locale) compartida entre todos los
 * componentes vía module-level promise cache.
 */

'use client';

import { useEffect, useState } from 'react';
import { buildApiUrl } from '@/lib/api';

export interface LandingContentMeta {
  segment: string;
  version: number;
  updated_at: string;
}

export interface LandingContentResponse {
  sections: Record<string, Record<string, unknown>>;
  meta: Record<string, LandingContentMeta>;
}

const cache = new Map<string, Promise<LandingContentResponse | null>>();

function fetchContent(segment: string, locale: string) {
  const key = `${segment}|${locale}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(
      buildApiUrl(
        `/api/v1/landing/content?segment=${encodeURIComponent(segment)}&locale=${encodeURIComponent(locale)}`
      ),
      { credentials: 'include' }
    )
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.success || !data.sections) return null;
        return data as LandingContentResponse;
      })
      .catch(() => null);
    cache.set(key, pending);
  }
  return pending;
}

/**
 * Devuelve el mapa de secciones live para el segmento activo.
 * `null` mientras carga o si no hay contenido — el caller hace fallback.
 */
export function useLandingContent(segment?: string | null, locale = 'es') {
  const seg = segment || '*';
  const [content, setContent] = useState<LandingContentResponse | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    fetchContent(seg, locale).then((data) => {
      if (!cancelled) {
        setContent(data);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [seg, locale]);

  /** Campos de una sección concreta ({} si no existe). */
  const get = (sectionId: string): Record<string, unknown> =>
    content?.sections?.[sectionId] ?? {};

  return { content, get, loaded, hasContent: !!content && Object.keys(content.sections).length > 0 };
}
