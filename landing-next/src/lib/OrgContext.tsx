'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';

// ============================================
// TYPES
// ============================================

export interface Org {
  id: string;
  name: string;
  slug: string;
  tier: 'free' | 'pro' | 'enterprise';
  role: 'owner' | 'admin' | 'member' | 'viewer';
  owner_id: string;
  is_active: boolean;
  created_at: string;
}

export interface OrgContextValue {
  currentOrg: Org | null;
  orgs: Org[];
  setCurrentOrg: (org: Org) => void;
  loading: boolean;
  error: string | null;
  clearError: () => void;
}

// ============================================
// CONTEXT
// ============================================

const OrgContext = createContext<OrgContextValue | undefined>(undefined);

// ============================================
// PROVIDER
// ============================================

interface OrgProviderProps {
  children: ReactNode;
}

const MULTI_TENANT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MULTI_TENANT === 'true';

export function OrgProvider({ children }: OrgProviderProps) {
  const [currentOrg, setCurrentOrgState] = useState<Org | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [loading, setLoading] = useState(!MULTI_TENANT_ENABLED); // Skip loading if disabled
  const [error, setError] = useState<string | null>(null);

  // ── Fetch organizations on mount ──────────────────────────────────────
  useEffect(() => {
    if (!MULTI_TENANT_ENABLED) return;

    const fetchOrgs = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch('/api/v1/organizations/my', {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) {
          if (response.status === 401) {
            // User not authenticated, silently fail
            setLoading(false);
            return;
          }
          throw new Error(`Failed to fetch organizations: ${response.status}`);
        }

        const data = await response.json();
        const fetchedOrgs: Org[] = data.organizations || [];
        setOrgs(fetchedOrgs);

        // Restore from localStorage or auto-select single org
        const savedOrgId = localStorage.getItem('byebut_current_org');
        let orgToSet = null;

        if (savedOrgId) {
          orgToSet = fetchedOrgs.find((o) => o.id === savedOrgId) || null;
        }

        if (!orgToSet && fetchedOrgs.length === 1) {
          orgToSet = fetchedOrgs[0];
        }

        if (orgToSet) {
          setCurrentOrgState(orgToSet);
          localStorage.setItem('byebut_current_org', orgToSet.id);
        }

        setLoading(false);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error fetching organizations';
        setError(message);
        setLoading(false);
      }
    };

    fetchOrgs();
  }, []);

  // ── setCurrentOrg wrapper with persistence ──────────────────────────────
  const setCurrentOrg = (org: Org) => {
    setCurrentOrgState(org);
    localStorage.setItem('byebut_current_org', org.id);

    // Dispatch custom event for subscribers
    window.dispatchEvent(
      new CustomEvent('org-changed', {
        detail: { org },
      })
    );
  };

  const clearError = () => setError(null);

  // ── Return noop provider if multi-tenant disabled ──────────────────────
  if (!MULTI_TENANT_ENABLED) {
    return (
      <OrgContext.Provider
        value={{
          currentOrg: null,
          orgs: [],
          setCurrentOrg: () => {},
          loading: false,
          error: null,
          clearError: () => {},
        }}
      >
        {children}
      </OrgContext.Provider>
    );
  }

  return (
    <OrgContext.Provider
      value={{
        currentOrg,
        orgs,
        setCurrentOrg,
        loading,
        error,
        clearError,
      }}
    >
      {children}
    </OrgContext.Provider>
  );
}

// ============================================
// HOOK
// ============================================

export function useOrg(): OrgContextValue {
  const context = useContext(OrgContext);
  if (!context) {
    throw new Error('useOrg must be used inside OrgProvider');
  }
  return context;
}
