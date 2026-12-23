import { notFound, redirect } from 'next/navigation';
import { checkAdminAccess } from '@/lib/admin-access';

/**
 * El IDE canónico vive en /ide (layout propio, checkAdminAccess).
 * /dashboard/ide redirige a /ide solo para admins; para no-admins devuelve 404.
 */
export default async function DashboardIDERedirect() {
  const access = await checkAdminAccess();

  if (access !== 'allowed') {
    notFound();
  }

  redirect('/ide');
}
