import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002';

export async function GET(request: NextRequest) {
  try {
    const accessToken = request.headers.get('authorization')?.replace('Bearer ', '');
    const deviceId = request.nextUrl.searchParams.get('deviceId');
    
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const url = deviceId 
      ? `${BACKEND_URL}/api/screen-time?deviceId=${deviceId}`
      : `${BACKEND_URL}/api/screen-time`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch screen time data');
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching screen time:', error);
    return NextResponse.json(
      { error: 'Failed to fetch screen time data' },
      { status: 500 }
    );
  }
}