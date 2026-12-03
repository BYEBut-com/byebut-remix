import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function LegalDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="legal"
      title="Legal"
      description="Administrá registros legales persistidos por organización."
      forecastDomain="Legal"
    />
  );
}
