import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function EnergyDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="energy"
      title="Energía"
      description="Administrá registros energéticos persistidos por organización."
      forecastDomain="EnergySystems"
    />
  );
}
