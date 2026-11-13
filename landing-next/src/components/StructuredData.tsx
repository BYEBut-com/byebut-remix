/**
 * Componente de Schema.org JSON-LD para SEO
 * Genera structured data para FAQs, Organization, Product, etc.
 */

interface FAQItem {
  question: string;
  answer: string;
}

interface StructuredDataProps {
  type: 'FAQPage' | 'Organization' | 'Product' | 'WebSite' | 'BreadcrumbList';
  data?: FAQItem[] | any;
}

export function StructuredData({ type, data }: StructuredDataProps) {
  let jsonLd: any = {};

  switch (type) {
    case 'FAQPage':
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (data as FAQItem[]).map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      };
      break;

    case 'Organization':
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'ByeBut',
        url: 'https://byebut.com',
        logo: 'https://byebut.com/byebut-logo.svg',
        description:
          'Plataforma de bienestar digital con IA predictiva para familias, empresas y escuelas.',
        sameAs: [
          'https://twitter.com/byebut',
          'https://linkedin.com/company/byebut',
          'https://github.com/byebut',
        ],
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: '+1-555-123-4567',
          contactType: 'customer service',
          availableLanguage: ['Spanish', 'English'],
        },
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Montevideo',
          addressCountry: 'UY',
        },
      };
      break;

    case 'Product':
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'ByeBut - Bienestar Digital',
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Windows, macOS, Linux, iOS, Android',
        offers: {
          '@type': 'Offer',
          price: '9.99',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.8',
          ratingCount: '1250',
          bestRating: '5',
          worstRating: '1',
        },
        description:
          'Gestiona dispositivos, límites de uso y bienestar digital con IA predictiva.',
      };
      break;

    case 'WebSite':
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'ByeBut',
        url: 'https://byebut.com',
        description:
          'Plataforma de bienestar digital con IA predictiva para familias, empresas y escuelas.',
        potentialAction: {
          '@type': 'SearchAction',
          target: 'https://byebut.com/search?q={search_term_string}',
          'query-input': 'required name=search_term_string',
        },
      };
      break;

    case 'BreadcrumbList':
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: (data as any[]).map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          item: item.url,
        })),
      };
      break;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

/**
 * FAQ structured data predefinido para ByeBut
 */
export const ByeButFAQs: FAQItem[] = [
  {
    question: '¿Qué es ByeBut?',
    answer:
      'ByeBut es una plataforma de bienestar digital que utiliza IA predictiva para ayudar a familias, empresas y escuelas a gestionar el uso de dispositivos de manera saludable y productiva.',
  },
  {
    question: '¿Cómo funciona el control parental?',
    answer:
      'ByeBut permite establecer límites de tiempo, bloquear aplicaciones específicas, monitorear actividad en tiempo real y recibir reportes detallados del uso de dispositivos.',
  },
  {
    question: '¿Es seguro mi información?',
    answer:
      'Sí, utilizamos encriptación de extremo a extremo, cumplimos con GDPR y COPPA, y nunca vendemos tus datos a terceros. Toda la información está protegida con los estándares más altos de seguridad.',
  },
  {
    question: '¿Qué planes de precios ofrecen?',
    answer:
      'Ofrecemos planes desde $9.99 USD/mes para familias, con descuentos para escuelas y empresas. Todos los planes incluyen 7 días de prueba gratuita.',
  },
  {
    question: '¿Funciona en todos los dispositivos?',
    answer:
      'ByeBut es compatible con Windows, macOS, Linux, iOS y Android. También tenemos extensiones para navegadores web.',
  },
  {
    question: '¿Puedo cancelar mi suscripción?',
    answer:
      'Sí, puedes cancelar en cualquier momento sin penalidades. Tu acceso continuará hasta el final del período de facturación actual.',
  },
];
