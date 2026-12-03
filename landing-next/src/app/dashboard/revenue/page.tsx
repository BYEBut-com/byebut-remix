import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function RevenueDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="revenue"
      title="Ingresos"
      description="Administrá registros de ingresos persistidos por organización."
      forecastDomain="Finance"
    />
  );
}
