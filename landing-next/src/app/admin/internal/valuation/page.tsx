import { notFound } from 'next/navigation';
import { checkAdminAccess } from '@/lib/admin-access';
import ValuationDashboard from './ValuationDashboard';

/**
 * Valuation (Ground Truth Engine) es una herramienta INTERNA del proyecto —
 * expone métricas financieras y de tracción del repo. Misma regla que
 * /dashboard/video-studio y /admin/internal: solo admins internos.
 */
export default async function ValuationPage() {
  const access = await checkAdminAccess();
  if (access !== 'allowed') notFound();

  return <ValuationDashboard />;
}
