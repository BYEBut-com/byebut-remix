import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function LogisticsDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="logistics"
      title="Logística"
      description="Administrá registros logísticos persistidos por organización."
      forecastDomain="Transportation"
    />
  );
}
