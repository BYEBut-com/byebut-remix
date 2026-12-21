import { redirect } from 'next/navigation';

/**
 * Movido a /admin/internal/video-studio — Video Studio es un vertical
 * interno (solo admins) y ahora vive consolidado en el área admin/internal.
 * Este stub preserva links viejos (/dashboard/video-studio).
 */
export default function DashboardVideoStudioRedirect() {
  redirect('/admin/internal/video-studio');
}
