import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function HospitalityDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="hospitality"
      title="Hospitalidad"
      description="Administrá registros de hospitalidad persistidos por organización."
      forecastDomain="Economics"
    />
  );
}
