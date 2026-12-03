import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function ManufacturingDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="manufacturing"
      title="Manufactura"
      description="Administrá activos y registros industriales persistidos por organización."
      forecastDomain="IndustrialEngineering"
    />
  );
}
