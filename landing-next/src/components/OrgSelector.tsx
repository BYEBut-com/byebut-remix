'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronDown, Building2, Plus } from 'lucide-react';
import { useOrg } from '@/lib/OrgContext';
import { useAuthStore } from '@/contexts/auth-store';
import { getTierLabel, getTierBgColor, getTierColor, getRoleLabel } from '@/lib/orgHelpers';

interface OrgSelectorProps {
  className?: string;
}

export function OrgSelector({ className = '' }: OrgSelectorProps) {
  const { currentOrg, orgs, setCurrentOrg, loading } = useOrg();
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  // Crear orgs vive en /admin/internal — solo admins internos ven el CTA.
  const role = user?.app_metadata?.role as string | undefined;
  const canCreateOrg = role === 'admin' || role === 'super_admin';

  // Multi-tenant disabled: render nothing
  if (!currentOrg && !loading && orgs.length === 0) {
    return null;
  }

  const handleOrgChange = (org: typeof currentOrg) => {
    if (org) {
      setCurrentOrg(org);
      setIsOpen(false);
    }
  };

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select organization"
        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
      >
        {loading ? (
          <div className="h-5 w-5 bg-gray-300 dark:bg-gray-600 rounded animate-pulse" />
        ) : (
          <>
            <Building2 className="h-5 w-5 text-zinc-400 dark:text-gray-300" />
            <span className="text-sm font-medium text-zinc-100 dark:text-white">
              {currentOrg?.name || 'Select Org'}
            </span>
            {currentOrg?.tier && (
              <span
                className={`text-xs px-2 py-1 rounded ${getTierBgColor(currentOrg.tier)} ${getTierColor(currentOrg.tier)} font-semibold`}
              >
                {getTierLabel(currentOrg.tier)}
              </span>
            )}
            <ChevronDown className="h-4 w-4 text-zinc-400 dark:text-gray-300" />
          </>
        )}
      </button>

      {isOpen && !loading && (
        <div
          className="absolute top-full left-0 mt-2 w-64 rounded-lg border border-zinc-800 dark:border-gray-700 bg-zinc-900 dark:bg-gray-900 shadow-lg z-50"
          role="listbox"
        >
          {orgs.length === 0 ? (
            <div className="p-4 text-center">
              <p className="text-sm text-zinc-400 dark:text-gray-400 mb-3">No organizations yet</p>
              {canCreateOrg && (
                <Link
                  href="/admin/internal/org-admin/create"
                  className="inline-flex items-center gap-2 px-3 py-2 rounded bg-emerald-500 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Create Organization
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="p-2 border-b border-zinc-800 dark:border-gray-700 max-h-64 overflow-y-auto">
                {orgs.map((org) => (
                  <button
                    key={org.id}
                    onClick={() => handleOrgChange(org)}
                    role="option"
                    aria-selected={currentOrg?.id === org.id}
                    className={`w-full text-left px-4 py-3 rounded-md transition-colors flex items-center justify-between gap-2 ${
                      currentOrg?.id === org.id
                        ? 'bg-blue-100 dark:bg-blue-900'
                        : 'hover:bg-zinc-900 dark:hover:bg-gray-800'
                    }`}
                  >
                    <div className="flex flex-col gap-1 flex-1">
                      <span
                        className={`text-sm font-medium ${
                          currentOrg?.id === org.id
                            ? 'text-blue-900 dark:text-blue-100'
                            : 'text-zinc-100 dark:text-gray-100'
                        }`}
                      >
                        {org.name}
                      </span>
                      <span className="text-xs text-zinc-400 dark:text-gray-400">
                        {getRoleLabel(org.role)}
                      </span>
                    </div>
                    <span
                      className={`text-xs px-2 py-1 rounded font-semibold ${getTierBgColor(org.tier)} ${getTierColor(org.tier)}`}
                    >
                      {getTierLabel(org.tier)}
                    </span>
                  </button>
                ))}
              </div>

              {canCreateOrg && (
                <div className="p-3 border-t border-zinc-800 dark:border-gray-700">
                  <Link
                    href="/admin/internal/org-admin/create"
                    className="block w-full text-center px-3 py-2 rounded text-sm font-medium bg-zinc-900 dark:bg-gray-800 text-zinc-100 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                  >
                    <Plus className="h-4 w-4 inline mr-2" />
                    New Organization
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
