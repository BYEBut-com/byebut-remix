'use client';

/**
 * MarketplaceBrowserWrapper
 *
 * Cliente que resuelve la identidad de marketplace del usuario autenticado y
 * la pasa a MarketplaceBrowser:
 *
 *   user.id (Supabase Auth) → account_members.user_id
 *   GET /api/v1/dashboard/accounts?limit=1        → account_id real
 *   GET /api/v1/dashboard/accounts/:id            → members[] → member_id real
 *
 * member_id es el `id` de la fila en account_members — lo que el backend de
 * marketplace/eco-points espera (NO el UUID de auth). Mientras resuelve (o si
 * el usuario no tiene cuenta/membresía) se pasa null y el browser muestra
 * estado deshabilitado honesto.
 */

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { authenticatedFetch } from '@/lib/api';
import { MarketplaceBrowser } from '@/components/marketplace/MarketplaceBrowser';

interface MarketplaceIdentity {
  accountId: string | null;
  memberId: string | null;
  /** true mientras se está resolviendo la membresía */
  loading: boolean;
}

export function MarketplaceBrowserWrapper() {
  const { user } = useAuth();
  const [identity, setIdentity] = useState<MarketplaceIdentity>({
    accountId: null,
    memberId: null,
    loading: true,
  });

  useEffect(() => {
    if (!user?.id) {
      setIdentity({ accountId: null, memberId: null, loading: false });
      return;
    }

    let cancelled = false;

    const resolve = async () => {
      try {
        // 1. Primera cuenta activa del usuario
        const accountsRes = await authenticatedFetch('/api/v1/dashboard/accounts?limit=1');
        if (!accountsRes.ok) throw new Error(`accounts ${accountsRes.status}`);
        const accountsData = (await accountsRes.json()) as {
          accounts?: { id?: string }[];
        };
        const accountId = accountsData.accounts?.[0]?.id ?? null;
        if (!accountId) throw new Error('no account');

        // 2. Miembros de esa cuenta → encontrar mi fila por user_id
        const accountRes = await authenticatedFetch(`/api/v1/dashboard/accounts/${accountId}`);
        if (!accountRes.ok) throw new Error(`account ${accountRes.status}`);
        const accountData = (await accountRes.json()) as {
          members?: { id?: string; user_id?: string; status?: string }[];
        };
        const myMember = (accountData.members ?? []).find(
          (m) => m.user_id === user.id && m.status !== 'suspended'
        );

        if (cancelled) return;
        setIdentity({
          accountId,
          memberId: myMember?.id ?? null,
          loading: false,
        });
      } catch {
        if (!cancelled) {
          setIdentity({ accountId: null, memberId: null, loading: false });
        }
      }
    };

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return (
    <MarketplaceBrowser
      accountId={identity.accountId}
      memberId={identity.memberId}
      identityLoading={identity.loading}
    />
  );
}
