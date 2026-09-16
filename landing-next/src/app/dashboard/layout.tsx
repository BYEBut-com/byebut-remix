import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

export default async function DashboardRouteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    redirect('/auth');
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  const sessionToken = cookieStore.get('byebut_session')?.value;
  const { data: { user } } = sessionToken
    ? await createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth.getUser(sessionToken)
    : await supabase.auth.getUser();

  if (!user) {
    redirect('/auth');
  }

  return children;
}