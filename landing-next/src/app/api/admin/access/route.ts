import { NextResponse } from 'next/server';
import { checkAdminAccess } from '@/lib/admin-access';

export async function GET() {
  const access = await checkAdminAccess();

  switch (access) {
    case 'allowed':
      return NextResponse.json({ allowed: true });
    case 'hidden':
      return NextResponse.json({ allowed: false }, { status: 404 });
    case 'unavailable':
      return NextResponse.json({ allowed: false }, { status: 503 });
    default:
      return NextResponse.json({ allowed: false }, { status: 403 });
  }
}
