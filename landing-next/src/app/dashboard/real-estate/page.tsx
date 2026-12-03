import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function RealEstateDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="real-estate"
      title="Real Estate"
      description="Administrá registros inmobiliarios persistidos por organización."
      forecastDomain="Economics"
    />
  );
}
