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
      description:
        'La forma más inteligente de gestionar el tiempo de pantalla y construir hábitos digitales saludables para tu familia.',
      keywords: [
        'control parental',
        'tiempo de pantalla',
        'hábitos digitales',
        'familia',
        'bienestar digital',
      ],
    },
    en: {
      title: 'ByeBut - Transform Your Digital Habits',
      description:
        'The smartest way to manage screen time and build healthy digital habits for your family.',
      keywords: ['parental control', 'screen time', 'digital habits', 'family', 'digital wellness'],
    },
    pt: {
      title: 'ByeBut - Transforme seus hábitos digitais',
      description:
        'A forma mais inteligente de gerenciar o tempo de tela e construir hábitos digitais saudáveis para sua família.',
      keywords: [
        'controle parental',
        'tempo de tela',
        'hábitos digitais',
        'família',
        'bem-estar digital',
      ],
    },
  },
  auth: {
    es: {
      title: 'Iniciar Sesión - ByeBut',
      description:
        'Accede a tu cuenta de ByeBut para gestionar el tiempo de pantalla de tu familia.',
      keywords: ['login', 'autenticación', 'cuenta'],
    },
    en: {
      title: 'Sign In - ByeBut',
      description: "Access your ByeBut account to manage your family's screen time.",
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
      description:
        'Gestiona el tiempo de pantalla, dispositivos y hábitos digitales de tu familia.',
      keywords: ['dashboard', 'panel de control', 'gestión'],
    },
    en: {
      title: 'Dashboard - ByeBut',
      description: "Manage your family's screen time, devices, and digital habits.",
      keywords: ['dashboard', 'control panel', 'management'],
    },
    pt: {
      title: 'Painel - ByeBut',
      description: 'Gerencie o tempo de tela, dispositivos e hábitos digitais da sua família.',
      keywords: ['painel', 'painel de controle', 'gerenciamento'],
    },
  },
  blog: {
    es: {
      title: 'Blog de Crianza Digital & Ciberseguridad Familiar - ByeBut',
      description:
        'Artículos, guías y análisis de especialistas en control parental, bienestar digital infantil y ciberseguridad con privacidad local-first.',
      keywords: [
        'blog control parental',
        'bienestar digital',
        'seguridad internet ninos',
        'crianza consciente',
        'byebut recursos',
      ],
    },
    en: {
      title: 'Digital Parenting & Family Cybersecurity Blog - ByeBut',
      description:
        "Expert articles, guides and analysis on parental control, children's digital wellness and cybersecurity with local-first privacy.",
      keywords: [
        'parental control blog',
        'digital wellness',
        'kids internet safety',
        'conscious parenting',
        'byebut resources',
      ],
    },
    pt: {
      title: 'Blog de Criação Digital & Cibersegurança Familiar - ByeBut',
      description:
        'Artigos, guias e análises de especialistas em controle parental, bem-estar digital infantil e cibersegurança com privacidade local-first.',
      keywords: [
        'blog controle parental',
        'bem-estar digital',
        'segurança internet criancas',
        'criacao consciente',
        'byebut recursos',
      ],
    },
  },
  interactiveDemo: {
    es: {
      title: 'Demo Interactiva del Agente IA Local-First - ByeBut',
      description:
        'Probá en vivo cómo el agente de inteligencia parental de ByeBut detecta grooming, adicción y riesgos digitales directamente en el dispositivo sin subir datos a la nube.',
      keywords: [
        'demo ia parental',
        'agente local-first',
        'control parental interactivo',
        'seguridad on-device',
      ],
    },
    en: {
      title: 'Interactive Local-First AI Agent Demo - ByeBut',
      description:
        "Try live how ByeBut's parental intelligence agent detects grooming, addiction and digital risks directly on-device without uploading data to the cloud.",
      keywords: [
        'parental ai demo',
        'local-first agent',
        'interactive parental control',
        'on-device security',
      ],
    },
    pt: {
      title: 'Demo Interativa do Agente IA Local-First - ByeBut',
      description:
        'Teste ao vivo como o agente de inteligência parental do ByeBut detecta grooming, vício e riscos digitais diretamente no dispositivo sem enviar dados para a nuvem.',
      keywords: [
        'demo ia parental',
        'agente local-first',
        'controle parental interativo',
        'seguranca on-device',
      ],
    },
  },
};
