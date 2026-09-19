import EnterprisePageClient from './EnterprisePageClient';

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
