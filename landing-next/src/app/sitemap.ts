import type { MetadataRoute } from 'next';
import { BLOG_POSTS } from '@/data/blogPosts';
import { getPublicBaseUrl } from '@/lib/metadata';

/**
 * Sitemap dinámico para ByeBut Landing
 * Genera automáticamente URLs para todas las páginas públicas.
 *
 * Criterio de inclusión (auditado contra las page.tsx de src/app el 2026-11-19):
 * - INCLUYE: caminos de uso (/enterprise, /for-business), páginas de
 *   producto, contenido, blog, legal, herramientas públicas.
 * - EXCLUYE: auth (/login, /register, /auth/*, /signup), dashboards y admin
 *   autenticados (/dashboard/*, /admin/*), flujos transaccionales
 *   (checkout, success/failure/pending, onboarding interno), páginas de
 *   desarrollo bloqueadas en producción (/web3-dev, /identity-dev),
 *   previews dinámicos (/ide/preview/*, /ide/landing-preview/*, /qr/*)
 *   y utilidades sin valor SEO (/offline, /components-showcase).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getPublicBaseUrl();
  const currentDate = new Date().toISOString().split('T')[0];

  type ChangeFreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  const entry = (path: string, priority: number, changeFrequency: ChangeFreq = 'monthly') => ({
    url: `${baseUrl}${path}`,
    lastModified: currentDate,
    changeFrequency,
    priority,
  });

  // ── Core ──────────────────────────────────────────────────────────────
  const corePages = [
    entry('/', 1.0, 'weekly'),
    entry('/about', 0.6),
    entry('/brand', 0.4),
    entry('/contact', 0.5),
    entry('/community', 0.5),
    entry('/press', 0.4),
    entry('/roadmap', 0.5),
    entry('/security', 0.5),
    entry('/uy', 0.6),
  ];

  // ── Caminos y producto ────────────────────────────────────────────────
  // Las landings verticales (/families, /schools, /healthcare, /government,
  // /retail, /office, /tech-startups, /faq/families) redirigen 308 a /
  // desde 2026-12-11 — no van al sitemap. Quedan los caminos reales.
  const verticalPages = [
    entry('/enterprise', 0.9, 'weekly'),
    entry('/for-business', 0.8, 'weekly'),
    entry('/eco-timing', 0.7),
    entry('/tv', 0.6),
  ];

  // ── Producto ──────────────────────────────────────────────────────────
  // NOTA: /ide/*, /predictions y /agent-test son herramientas internas —
  // quedan fuera del sitemap a propósito (ver criterio en el header).
  const productPages = [
    entry('/factcheck', 0.8, 'weekly'),
    entry('/carbon', 0.6, 'weekly'),
    entry('/developers', 0.7, 'weekly'),
    entry('/video-studio', 0.6, 'weekly'),
    entry('/code-clone-army', 0.5, 'weekly'),
    entry('/roi', 0.6),
    entry('/demo', 0.7, 'weekly'),
    entry('/orbita', 0.5),
    entry('/energy', 0.5),
    entry('/tasacion', 0.6),
    entry('/games', 0.4),
    // /studio es hub interno de creación (gate admin) — fuera del sitemap.
  ];

  // ── Contenido ─────────────────────────────────────────────────────────
  const contentPages = [
    entry('/blog', 0.7, 'weekly'),
    entry('/faq', 0.6),
    entry('/resources', 0.6),
    entry('/resources/parenting-guide', 0.6),
    entry('/resources/reports', 0.6),
  ];

  // ── Legal ─────────────────────────────────────────────────────────────
  const legalPages = [
    entry('/privacy', 0.3, 'yearly'),
    entry('/privacy-center', 0.5, 'yearly'),
    entry('/terms', 0.3, 'yearly'),
    entry('/cookies', 0.3, 'yearly'),
    entry('/gdpr', 0.3, 'yearly'),
    entry('/coppa', 0.3, 'yearly'),
    entry('/refund-policy', 0.3, 'yearly'),
  ];

  // ── Blog posts (dinámico desde el dataset estructurado) ───────────────
  const blogPostPages = BLOG_POSTS.map((post) => entry(`/blog/${post.slug}`, 0.6, 'monthly'));

  return [
    ...corePages,
    ...verticalPages,
    ...productPages,
    ...contentPages,
    ...legalPages,
    ...blogPostPages,
  ];
}
