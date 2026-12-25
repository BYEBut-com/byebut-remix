import ValuationDashboard from './ValuationDashboard';

/**
 * Valuation (Ground Truth Engine) es una herramienta INTERNA del proyecto —
 * expone métricas financieras y de tracción del repo. Misma regla que
 * /dashboard/video-studio y /admin/internal: solo admins internos.
 *
 * El layout de /admin/internal ya aplica checkAdminAccess() — repetirlo acá
 * mete una API dinámica (cookies/headers) en un segmento prerenderizado
 * estático y rompe el render con DYNAMIC_SERVER_USAGE (React #441 / 503).
 */
export default function ValuationPage() {
  return <ValuationDashboard />;
}
