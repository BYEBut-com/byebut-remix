import { IDEDashboard } from '@/components/ide/IDEDashboard';
import { authorizeIDEAccess } from '@/lib/ide-access';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

export default async function IDEPage() {
  const cookieStore = await cookies();
  const access = await authorizeIDEAccess(
    await headers(),
    cookieStore.get('byebut_session')?.value,
  );

  if (!access.allowed) {
    redirect('/auth?mode=login');
  }

  return (
    <div className="min-h-screen">
      <IDEDashboard />
    </div>
  );
}