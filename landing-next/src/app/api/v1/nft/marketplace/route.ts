import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

// DEPRECATED: Este endpoint ahora es un proxy al backend Node.js
// El marketplace usa Supabase como fuente de verdad
// Ver: server/services/nftMarketplaceService.ts

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

export async function GET() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/v1/nft/marketplace`);
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error fetching marketplace listings' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const response = await fetch(`${BACKEND_URL}/api/v1/nft/marketplace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('[Marketplace POST] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Marketplace transaction failed' },
      { status: 500 }
    );
  }
}
