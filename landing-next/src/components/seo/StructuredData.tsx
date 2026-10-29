/**
 * StructuredData - Componente para JSON-LD (Schema.org)
 *
 * Proporciona structured data para SEO avanzado:
 * - Organization schema
 * - Product schema
 * - FAQ schema
 * - BreadcrumbList schema
 */

'use client';

import { useEffect } from 'react';

interface StructuredDataProps {
  type: 'organization' | 'product' | 'faq' | 'breadcrumb';
  data: any;
}

export function StructuredData({ type, data }: StructuredDataProps) {
  useEffect(() => {
    // Remove existing script with same id if any
    const existingScript = document.getElementById(`structured-data-${type}`);
    if (existingScript) {
      existingScript.remove();
    }

    // Create new script tag
    const script = document.createElement('script');
    script.id = `structured-data-${type}`;
    script.type = 'application/ld+json';
    script.text = JSON.stringify(data);
    document.head.appendChild(script);

    // Cleanup on unmount
    return () => {
      const scriptToRemove = document.getElementById(`structured-data-${type}`);
      if (scriptToRemove) {
        scriptToRemove.remove();
      }
    };
  }, [type, data]);

  return null;
}

// Organization Schema
export function OrganizationSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'ByeBut',
    url: 'https://byebut.com',
    logo: 'https://byebut.com/logo.png',
    description: 'Plataforma de bienestar digital con IA para familias, empresas y organizaciones.',
    foundingDate: '2024',
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+1-800-BYEBUT',
      contactType: 'customer service',
      availableLanguage: ['Spanish', 'English'],
    },
    sameAs: [
      'https://twitter.com/byebut',
      'https://linkedin.com/company/byebut',
      'https://github.com/byebut',
    ],
  };

  return <StructuredData type="organization" data={data} />;
}

// Product Schema (multiple products for each segment)
export function ProductSchema() {
  const products = [
    {
      '@type': 'Product',
      name: 'ByeBut Family',
      description: 'Bienestar digital familiar con límites inteligentes y recompensas',
      category: 'Bienestar Digital',
      offers: {
        '@type': 'Offer',
        price: '9.99',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
    {
      '@type': 'Product',
      name: 'ByeBut Enterprise',
      description: 'Bienestar corporativo con ESG reporting y compliance',
      category: 'Bienestar Digital Empresarial',
      offers: {
        '@type': 'Offer',
        price: '2500',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
    {
      '@type': 'Product',
      name: 'ByeBut Schools',
      description: 'Bienestar digital escolar con gestión de dispositivos',
      category: 'Bienestar Digital Educativo',
      offers: {
        '@type': 'Offer',
        price: '500',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
  ];

  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: product,
    })),
  };

  return <StructuredData type="product" data={data} />;
}

// FAQ Schema
export function FAQSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Qué es ByeBut?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'ByeBut es una plataforma de bienestar digital con IA que ayuda a familias, empresas y organizaciones a gestionar el uso de tecnología de manera saludable y productiva.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cómo funciona el Innovation Hub?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'El Innovation Hub de ByeBut tiene 6 motores de innovación (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN) que trabajan en conjunto para detectar patrones, prevenir problemas y optimizar automáticamente tu ecosistema digital.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Qué incluye el plan familiar?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'El plan familiar incluye límites inteligentes, filtros de contenido, reportes de bienestar, recompensas por tiempo offline y soporte para hasta 4 niños.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Ofrecen ESG reporting?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí, ByeBut Enterprise incluye reportes ESG automáticos certificados, medición de CO₂ por dispositivo y compliance con frameworks internacionales.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Tienen versión on-premise?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí, ofrecemos arquitectura híbrida flexible con opciones cloud-first y on-premise según tus necesidades de seguridad y compliance.',
        },
      },
    ],
  };

  return <StructuredData type="faq" data={data} />;
}

// BreadcrumbList Schema
export function BreadcrumbSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Inicio',
        item: 'https://byebut.com',
      },
    ],
  };

  return <StructuredData type="breadcrumb" data={data} />;
}
