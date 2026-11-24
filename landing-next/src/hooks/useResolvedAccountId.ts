'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Resuelve el account_id real del usuario autenticado.
 *
 * Uso: los widgets del dashboard genérico reciben `accountId` opcional por prop;
 * cuando no viene (WidgetGrid no lo pasa), este hook lo resuelve consultando
 * `GET /api/dashboard/accounts` con el access token de la sesión y tomando la
 * primera cuenta activa del usuario.
 *
 * Devuelve `null` mientras carga, si no hay sesión, o si el usuario no tiene
 * cuentas — el consumidor debe mostrar estado vacío/error honesto, nunca mocks.
 */
export function useResolvedAccountId(accountId?: string): {
  accountId: string | null;
  loading: boolean;
} {
  const { session } = useAuth();
  const [resolved, setResolved] = useState<string | null>(null);
  const [loading, setLoading] = useState(!accountId);

  useEffect(() => {
    if (accountId) {
      setResolved(accountId);
      setLoading(false);
      return;
    }
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    const token = session?.access_token;
    if (!apiUrl || !token) {
      setResolved(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`${apiUrl}/api/dashboard/accounts?limit=1`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const first = data?.accounts?.[0]?.id;
        setResolved(typeof first === 'string' ? first : null);
      })
      .catch(() => {
        if (!cancelled) setResolved(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accountId, session?.access_token]);

  return { accountId: accountId ?? resolved, loading };
}
