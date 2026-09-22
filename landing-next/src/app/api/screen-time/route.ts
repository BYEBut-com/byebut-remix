// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\app\api\screen-time\route.ts
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import { NextRequest, NextResponse } from 'next/server';

// Constants
const DEFAULT_BACKEND_URL = 'http://localhost:3002';
const SCREEN_TIME_ENDPOINT = '/api/screen-time';
const AUTHORIZATION_HEADER = 'authorization';
const BEARER_PREFIX = 'Bearer ';

// Error messages
const ERROR_MESSAGES = {
  UNAUTHORIZED: 'Unauthorized',
  FAILED_TO_FETCH: 'Failed to fetch screen time data',
  INVALID_DEVICE_ID: 'Invalid device ID',
} as const;

export async function GET(request: NextRequest) {
  try {
    const backendUrl = process.env.BACKEND_URL || DEFAULT_BACKEND_URL;
    const authHeader = request.headers.get(AUTHORIZATION_HEADER);

    if (!authHeader) {
      return NextResponse.json(
        { error: ERROR_MESSAGES.UNAUTHORIZED },
        { status: 401 }
      );
    }

    const accessToken = authHeader.replace(BEARER_PREFIX, '');
    if (!accessToken) {
      return NextResponse.json(
        { error: ERROR_MESSAGES.UNAUTHORIZED },
        { status: 401 }
      );
    }

    const deviceId = request.nextUrl.searchParams.get('deviceId');
    const url = deviceId
      ? `${backendUrl}${SCREEN_TIME_ENDPOINT}?deviceId=${encodeURIComponent(deviceId)}`
      : `${backendUrl}${SCREEN_TIME_ENDPOINT}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `${BEARER_PREFIX}${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Backend error:', response.status, errorText);
      return NextResponse.json(
        { error: ERROR_MESSAGES.FAILED_TO_FETCH, status: response.status },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching screen time:', error);
    return NextResponse.json(
      { error: ERROR_MESSAGES.FAILED_TO_FETCH },
      { status: 500 }
    );
  }
}