import { redirect } from 'next/navigation';

/**
 * El IDE canónico vive en /ide (layout propio, authorizeIDEAccess).
 * /dashboard/ide era un duplicado exacto — ahora redirige para no
 * mantener dos entrypoints del mismo producto interno.
 */
export default function DashboardIDERedirect() {
  redirect('/ide');
}
