/**
 * Dynamic SEO Metadata Generator
 * 
 * Generates SEO metadata for each page based on locale and content.
 */

import { Metadata } from 'next';

interface SEOConfig {
  title: string;
  description: string;
  keywords?: string[];
  ogImage?: string;
  canonical?: string;
  noIndex?: boolean;
}

export function generateMetadata(config: SEOConfig, locale: string = 'es'): Metadata {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://byebut.com';
  const canonicalUrl = config.canonical ? `${baseUrl}${config.canonical}` : baseUrl;
  const ogImage = config.ogImage || `${baseUrl}/og-image.png`;

  return {
    title: config.title,
    description: config.description,
    keywords: config.keywords?.join(', '),
    
    // Open Graph
    openGraph: {
      title: config.title,
      description: config.description,
      url: canonicalUrl,
      siteName: 'ByeBut',
      locale: locale,
      type: 'website',
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: config.title,
        },
      ],
    },
    
    // Twitter
    twitter: {
      card: 'summary_large_image',
      title: config.title,
      description: config.description,
      images: [ogImage],
    },
    
    // Canonical
    alternates: {
      canonical: canonicalUrl,
      languages: {
        en: `${baseUrl}/en`,
        es: `${baseUrl}/es`,
        pt: `${baseUrl}/pt`,
      },
    },
    
    // Robots
    robots: {
      index: !config.noIndex,
      follow: !config.noIndex,
      googleBot: {
        index: !config.noIndex,
        follow: !config.noIndex,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    
    // Verification
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION,
    },
  };
}

// Page-specific metadata
export const pageMetadata = {
  home: {
    es: {
      title: 'ByeBut - Transforma tus hábitos digitales',
      description: 'La forma más inteligente de gestionar el tiempo de pantalla y construir hábitos digitales saludables para tu familia.',
      keywords: ['control parental', 'tiempo de pantalla', 'hábitos digitales', 'familia', 'bienestar digital'],
    },
    en: {
      title: 'ByeBut - Transform Your Digital Habits',
      description: 'The smartest way to manage screen time and build healthy digital habits for your family.',
      keywords: ['parental control', 'screen time', 'digital habits', 'family', 'digital wellness'],
    },
    pt: {
      title: 'ByeBut - Transforme seus hábitos digitais',
      description: 'A forma mais inteligente de gerenciar o tempo de tela e construir hábitos digitais saudáveis para sua família.',
      keywords: ['controle parental', 'tempo de tela', 'hábitos digitais', 'família', 'bem-estar digital'],
    },
  },
  auth: {
    es: {
      title: 'Iniciar Sesión - ByeBut',
      description: 'Accede a tu cuenta de ByeBut para gestionar el tiempo de pantalla de tu familia.',
      keywords: ['login', 'autenticación', 'cuenta'],
    },
    en: {
      title: 'Sign In - ByeBut',
      description: 'Access your ByeBut account to manage your family\'s screen time.',
      keywords: ['login', 'authentication', 'account'],
    },
    pt: {
      title: 'Entrar - ByeBut',
      description: 'Acesse sua conta ByeBut para gerenciar o tempo de tela da sua família.',
      keywords: ['login', 'autenticação', 'conta'],
    },
  },
  dashboard: {
    es: {
      title: 'Dashboard - ByeBut',
      description: 'Gestiona el tiempo de pantalla, dispositivos y hábitos digitales de tu familia.',
      keywords: ['dashboard', 'panel de control', 'gestión'],
    },
    en: {
      title: 'Dashboard - ByeBut',
      description: 'Manage your family\'s screen time, devices, and digital habits.',
      keywords: ['dashboard', 'control panel', 'management'],
    },
    pt: {
      title: 'Painel - ByeBut',
      description: 'Gerencie o tempo de tela, dispositivos e hábitos digitais da sua família.',
      keywords: ['painel', 'painel de controle', 'gerenciamento'],
    },
  },
};
