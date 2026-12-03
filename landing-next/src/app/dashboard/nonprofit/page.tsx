import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function NonprofitDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="nonprofit"
      title="Sin fines de lucro"
      description="Administrá registros de tu organización y actividad persistidos."
      forecastDomain="Sociology"
    />
  );
}
