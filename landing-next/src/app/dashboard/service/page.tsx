import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function ServiceDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="service"
      title="Servicios"
      description="Administrá registros de servicio persistidos por organización."
      forecastDomain="WorkCareer"
    />
  );
}
