import type { MetadataRoute } from 'next';
import { BLOG_POSTS } from '@/data/blogPosts';

/**
 * Sitemap dinámico para ByeBut Landing
 * Genera automáticamente URLs para todas las páginas públicas.
 *
 * Criterio de inclusión (auditado contra las page.tsx de src/app el 2026-11-19):
 * - INCLUYE: landings por vertical, páginas de producto, contenido, blog,
 *   legal, herramientas públicas.
 * - EXCLUYE: auth (/login, /register, /auth/*, /signup), dashboards y admin
 *   autenticados (/dashboard/*, /admin/*), flujos transaccionales
 *   (checkout, success/failure/pending, onboarding interno), páginas de
 *   desarrollo bloqueadas en producción (/web3-dev, /identity-dev),
 *   previews dinámicos (/ide/preview/*, /ide/landing-preview/*, /qr/*)
 *   y utilidades sin valor SEO (/offline, /components-showcase).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://byebut.com';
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
    entry('/partners', 0.5),
    entry('/roadmap', 0.5),
    entry('/security', 0.5),
  ];

  // ── Verticais (landings públicas) ─────────────────────────────────────
  const verticalPages = [
    entry('/families', 0.9, 'weekly'),
    entry('/family', 0.8),
    entry('/schools', 0.9, 'weekly'),
    entry('/school', 0.8),
    entry('/enterprise', 0.9, 'weekly'),
    entry('/government', 0.8),
    entry('/healthcare', 0.8),
    entry('/retail', 0.7),
    entry('/office', 0.7),
    entry('/casino', 0.7),
    entry('/tv', 0.6),
    entry('/mobile', 0.6),
    entry('/tech-startups', 0.6),
  ];

  // ── Producto ──────────────────────────────────────────────────────────
  const productPages = [
    entry('/factcheck', 0.9, 'weekly'),
    entry('/carbon', 0.9, 'weekly'),
    entry('/developers', 0.7, 'weekly'),
    entry('/predictions', 0.8, 'weekly'),
    entry('/video-studio', 0.8, 'weekly'),
    entry('/code-clone-army', 0.8, 'weekly'),
    entry('/energy-discovery', 0.7),
    entry('/resonance', 0.6),
    entry('/ide', 0.7, 'weekly'),
    entry('/ide/app-generator', 0.7),
    entry('/ide/studio', 0.7),
    entry('/ide/casino', 0.6),
    entry('/ide/full-stack', 0.6),
    entry('/ide/component-library', 0.6),
    entry('/ide/auto-discovery', 0.6),
    entry('/ide/repairs', 0.6),
    entry('/roi-calculator', 0.7),
  ];

  // ── Contenido ─────────────────────────────────────────────────────────
  const contentPages = [
    entry('/blog', 0.7, 'weekly'),
    entry('/faq', 0.6),
    entry('/faq/families', 0.6),
    entry('/resources', 0.6),
    entry('/resources/parenting-guide', 0.6),
    entry('/resources/reports', 0.6),
  ];

  // ── Legal ─────────────────────────────────────────────────────────────
  const legalPages = [
    entry('/privacy', 0.3, 'yearly'),
    entry('/privacy-center', 0.3, 'yearly'),
    entry('/privacy-updated', 0.2, 'yearly'),
    entry('/terms', 0.3, 'yearly'),
    entry('/terms-updated', 0.2, 'yearly'),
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
