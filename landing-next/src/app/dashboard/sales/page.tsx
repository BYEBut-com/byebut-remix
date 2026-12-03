import { VerticalItemsDashboard } from '@/components/dashboard/VerticalItemsDashboard';

export default function SalesDashboardPage() {
  return (
    <VerticalItemsDashboard
      endpoint="sales"
      title="Ventas"
      description="Administrá registros de ventas persistidos por organización."
      forecastDomain="Economics"
    />
  );
}
