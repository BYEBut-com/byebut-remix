import type { Metadata } from 'next';
import EnterprisePageClient from './EnterprisePageClient';

export const metadata: Metadata = {
  title: 'ByeBut Enterprise | Bienestar Corporativo + ESG Reporting + Compliance',
  description:
    'Reduce burnout corporativo, mejora productividad y genera reportes ESG automáticos certificados. Solución empresarial de bienestar digital.',
  keywords: [
    'bienestar corporativo',
    'productividad',
    'ESG reporting',
    'compliance GDPR',
    'burnout detection',
  ],
  openGraph: {
    title: 'ByeBut Enterprise | Bienestar Corporativo + ESG',
    description:
      'Bienestar corporativo que mejora productividad con ESG reporting automático y compliance integrado.',
    url: 'https://byebut.com/enterprise',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-enterprise.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Enterprise',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function EnterprisePage() {
  // Tenant context will be available via middleware headers
  // For now, use defaults until middleware integration is fully tested
  const productType = 'enterprise_corporate';
  const tenantId = 'enterprise_default';
  const organizationId = 'org_enterprise_default';
  const brandColor = '#8B5CF6';

  return (
    <EnterprisePageClient
      productType={productType}
      tenantId={tenantId}
      organizationId={organizationId}
      brandColor={brandColor}
    />
  );
}
