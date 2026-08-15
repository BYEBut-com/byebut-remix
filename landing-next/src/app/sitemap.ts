import { MetadataRoute } from 'next';
import { BLOG_POSTS } from '@/data/blogPosts';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://byebut.com';
  const locales = ['en', 'es', 'pt'];
  const now = new Date();

  // Core static routes
  const coreRoutes = [
    { path: '', priority: 1.0, changeFrequency: 'weekly' as const },
    { path: '/auth', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/dashboard', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/privacy-center', priority: 0.6, changeFrequency: 'monthly' as const },
    { path: '/blog', priority: 0.9, changeFrequency: 'weekly' as const },
    { path: '/about', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/contact', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/security', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/privacy', priority: 0.6, changeFrequency: 'monthly' as const },
    { path: '/terms', priority: 0.6, changeFrequency: 'monthly' as const },
    { path: '/roadmap', priority: 0.8, changeFrequency: 'weekly' as const },
    { path: '/partners', priority: 0.7, changeFrequency: 'monthly' as const },
  ];

  const sitemap: MetadataRoute.Sitemap = [];

  // Add localized core routes
  coreRoutes.forEach(({ path, priority, changeFrequency }) => {
    locales.forEach((locale) => {
      sitemap.push({
        url: `${baseUrl}/${locale}${path}`,
        lastModified: now,
        changeFrequency,
        priority,
        alternates: {
          languages: Object.fromEntries(
            locales.map((loc) => [loc, `${baseUrl}/${loc}${path}`])
          ),
        },
      });
    });

    // Also add canonical non-locale URL
    sitemap.push({
      url: `${baseUrl}${path}`,
      lastModified: now,
      changeFrequency,
      priority,
    });
  });

  // Add individual blog post routes (SSG — high SEO value)
  BLOG_POSTS.forEach((post) => {
    sitemap.push({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: new Date(post.publishedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    });

    // Localized blog article pages
    locales.forEach((locale) => {
      sitemap.push({
        url: `${baseUrl}/${locale}/blog/${post.slug}`,
        lastModified: new Date(post.publishedAt),
        changeFrequency: 'monthly' as const,
        priority: 0.75,
        alternates: {
          languages: Object.fromEntries(
            locales.map((loc) => [loc, `${baseUrl}/${loc}/blog/${post.slug}`])
          ),
        },
      });
    });
  });

  return sitemap;
}
