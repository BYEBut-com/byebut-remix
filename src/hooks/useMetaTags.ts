import { useEffect } from 'react';

export interface MetaTagsConfig {
  title: string;
  description: string;
  canonical: string;
  image?: string;
  type?: 'website' | 'article';
  twitterCard?: 'summary' | 'summary_large_image';
  ogType?: string;
  keywords?: string;
  lang?: string;
}

/**
 * Hook para establecer meta tags dinámicamente
 * Útil para SEO en SPAs (Single Page Applications)
 * 
 * @example
 * useMetaTags({
 *   title: 'ByeBut: Conexión Familiar',
 *   description: '94% menos peleas en 1 semana',
 *   canonical: 'https://byebut.com/family',
 *   image: 'https://byebut.com/og-family.jpg',
 * });
 */
export function useMetaTags(config: MetaTagsConfig) {
  useEffect(() => {
    // Set document title
    document.title = config.title;

    // Helper to set or update meta tags
    const setMetaTag = (name: string, content: string, isProperty = false) => {
      const attr = isProperty ? 'property' : 'name';
      let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
      
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, name);
        document.head.appendChild(tag);
      }
      
      tag.content = content;
    };

    // Standard meta tags
    setMetaTag('description', config.description);
    if (config.keywords) {
      setMetaTag('keywords', config.keywords);
    }

    // Open Graph tags (Facebook, LinkedIn, WhatsApp)
    setMetaTag('og:title', config.title, true);
    setMetaTag('og:description', config.description, true);
    setMetaTag('og:type', config.ogType || 'website', true);
    if (config.image) {
      setMetaTag('og:image', config.image, true);
      setMetaTag('og:image:width', '1200', true);
      setMetaTag('og:image:height', '630', true);
    }

    // Twitter Card tags
    setMetaTag('twitter:title', config.title);
    setMetaTag('twitter:description', config.description);
    if (config.image) {
      setMetaTag('twitter:image', config.image);
    }
    setMetaTag('twitter:card', config.twitterCard || 'summary_large_image');

    // Canonical URL
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = config.canonical;

    // Alternate hreflang for multilingual
    const langs = ['es', 'en', 'pt'];
    langs.forEach((lang) => {
      let alt = document.querySelector<HTMLLinkElement>(
        `link[rel="alternate"][hreflang="${lang}"]`
      );
      if (!alt) {
        alt = document.createElement('link');
        alt.rel = 'alternate';
        alt.hreflang = lang;
        document.head.appendChild(alt);
      }
      // Build alternate URL based on lang
      const baseUrl = config.canonical.split('/').slice(0, 3).join('/');
      const path = config.canonical.split('/').slice(3).join('/');
      alt.href = lang === 'es' ? config.canonical : `${baseUrl}/${lang}/${path}`;
    });

    // Return cleanup function (optional)
    return () => {
      // Meta tags persist across page navigations in SPAs
      // Only remove if you need to reset them
    };
  }, [config]);
}
