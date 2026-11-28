/**
 * Builder compartido de la respuesta de login exitoso (Next).
 *
 * Centraliza el shape JSON + cookie httpOnly `byebut_session` para que
 * /api/auth/login y /api/auth/mfa/challenge emitan EXACTAMENTE la misma
 * sesión (mismos campos que el route de login actual — no romper el
 * contrato que consume auth-store.ts).
 */

import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';

export interface LoginSuccessParams {
  accessToken: string;
  refreshToken: string;
  /** unix seconds */
  expiresAt: number;
  user: User;
  userId: string;
  email: string | null | undefined;
  displayName: string;
  userType: string;
}

export function buildLoginSuccessResponse(params: LoginSuccessParams): NextResponse {
  const response = NextResponse.json({
    success: true,
    message: 'Sesión iniciada correctamente',
    userId: params.userId,
    email: params.email,
    displayName: params.displayName,
    userType: params.userType,
    token: params.accessToken,
    refreshToken: params.refreshToken,
    expiresAt: new Date(params.expiresAt * 1000).toISOString(),
    user: params.user,
  });

  // Fijar cookie HTTP para que el middleware y los layouts del dashboard
  // la lean server-side (idéntico al route de login).
  response.cookies.set('byebut_session', params.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.max(0, params.expiresAt - Math.floor(Date.now() / 1000)),
  });

  return response;
}
