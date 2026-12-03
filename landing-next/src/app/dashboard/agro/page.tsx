import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function AgroDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="agro"
      title="Agro"
      description="Administrá registros agropecuarios persistidos por organización."
      forecastDomain="Biology"
    />
  );
}
