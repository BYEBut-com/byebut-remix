import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function FintechDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="fintech"
      title="Fintech"
      description="Administrá registros financieros persistidos por organización."
      forecastDomain="Finance"
    />
  );
}
