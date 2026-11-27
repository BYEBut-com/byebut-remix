import { redirect } from 'next/navigation';

/**
 * /predictions — DECISIÓN (auditoría 2026-11-27, P3):
 *
 * Esta ruta era una herramienta INTERNA (scan de codebase + predicciones
 * del Imperial Intelligence Engine) montada en una ruta pública. Sus
 * endpoints `/api/agent/imperial-intelligence/*` requieren admin en
 * producción → la página siempre degradaba a error 401/403 para
 * visitantes. El sitemap ya la excluía como "herramienta interna".
 *
 * La herramienta canónica para predicciones es
 * `/admin/internal/predictions` (usePredictionData →
 * /api/v1/predictions/* con auth). Se redirige acá para no mantener una
 * UI duplicada muerta; si en el futuro hace falta una vista pública de
 * predicciones, debe ser una página de marketing/SEO nueva y honesta,
 * no este panel.
 */
export default function PredictionsPage() {
  redirect('/admin/internal/predictions');
}
