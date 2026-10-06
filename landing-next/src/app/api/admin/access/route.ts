import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { isInternalIDEUser } from '@/lib/ide-access';

export async function GET() {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_INTERNAL_IDE !== 'true') {
    return NextResponse.json({ allowed: false }, { status: 404 });
  }

  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ allowed: false }, { status: 503 });
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const allowed = user ? isInternalIDEUser(user) : false;

  return allowed
    ? NextResponse.json({ allowed: true })
    : NextResponse.json({ allowed: false }, { status: 403 });
}
