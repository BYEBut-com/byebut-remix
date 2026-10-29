import { NextRequest, NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const BACKEND_URL = getBackendBaseUrl();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const accessToken = request.headers.get('authorization')?.replace('Bearer ', '');

    console.log('[Frontend] Processing family subscription with card token:', {
      payerEmail: body.payerEmail,
      billingCycle: body.billingCycle,
      hasCardToken: !!body.cardTokenId,
    });

    const response = await fetch(`${BACKEND_URL}/api/payments/family-subscription-with-card`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[Frontend] Backend error:', errorData);
      throw new Error(errorData.message || 'Failed to create family subscription with card token');
    }

    const data = await response.json();
    console.log('[Frontend] Family subscription with card token created successfully');

    return NextResponse.json(data);
  } catch (error) {
    console.error('[Frontend] Error creating family subscription with card token:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to create family subscription with card token',
      },
      { status: 500 }
    );
  }
}
