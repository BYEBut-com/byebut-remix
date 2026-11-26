'use client';

import { useEffect, useState } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ChevronDown, Trash2, Shield, AlertCircle, Users, Calendar, Copy } from 'lucide-react';
import { useOrg } from '@/lib/OrgContext';
import {
  isOrgAdmin,
  getRoleLabel,
  getRoleBgColor,
  getRoleColor,
  getTierLabel,
  getTierBgColor,
  getTierColor,
  getOrgPlanLimits,
} from '@/lib/orgHelpers';

interface OrgMember {
  id: string;
  user_id: string;
  org_id: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  invited_at: string;
  accepted_at: string | null;
  user_email?: string;
  user_name?: string;
}

interface PendingInvite {
  id: string;
  email: string;
  role: string;
  created_at: string;
}

export default function OrgAdminPage() {
  const MULTI_TENANT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MULTI_TENANT === 'true';

  // Feature flag guard
  if (!MULTI_TENANT_ENABLED) {
    redirect('/dashboard');
  }

  const { currentOrg, loading: orgLoading } = useOrg();
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviting, setInviting] = useState(false);
  const [expandedRoleUserId, setExpandedRoleUserId] = useState<string | null>(null);

  // Fetch members
  useEffect(() => {
    if (!currentOrg || orgLoading) return;

    const fetchMembers = async () => {
      try {
        setLoading(true);
        const response = await fetch(`/api/v1/organizations/${currentOrg.id}/members`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('No se pudieron cargar los miembros');
        }

        const data = await response.json();
        setMembers(data.members || []);
        setPendingInvites(data.pending_invites || []);
        setError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error desconocido';
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchMembers();
  }, [currentOrg, orgLoading]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOrg || !inviteEmail.trim()) return;

    try {
      setInviting(true);
      const response = await fetch(`/api/v1/organizations/${currentOrg.id}/members`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: inviteEmail,
          role: inviteRole,
        }),
      });

      if (!response.ok) {
        throw new Error('No se pudo enviar la invitación');
      }

      setInviteEmail('');
      // Refetch pending invites
      const membersRes = await fetch(`/api/v1/organizations/${currentOrg.id}/members`, {
        credentials: 'include',
      });
      const data = await membersRes.json();
      setPendingInvites(data.pending_invites || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!currentOrg) return;
    if (!confirm('¿Seguro que querés eliminar a este miembro?')) return;

    try {
      const response = await fetch(`/api/v1/organizations/${currentOrg.id}/members/${memberId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('No se pudo eliminar al miembro');
      }

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    }
  };

  const handleChangeRole = async (memberId: string, newRole: string) => {
    if (!currentOrg) return;

    try {
      const response = await fetch(`/api/v1/organizations/${currentOrg.id}/members/${memberId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });

      if (!response.ok) {
        throw new Error('No se pudo actualizar el rol');
      }

      const updatedMember = await response.json();
      setMembers((prev) => prev.map((m) => (m.id === memberId ? updatedMember.member : m)));
      setExpandedRoleUserId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!currentOrg) return;
    if (!confirm('¿Revocar esta invitación?')) return;

    try {
      const response = await fetch(`/api/v1/organizations/${currentOrg.id}/invites/${inviteId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('No se pudo revocar la invitación');
      }

      setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    }
  };

  if (orgLoading || !currentOrg) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="inline-block h-12 w-12 bg-gray-200 dark:bg-gray-700 rounded-lg animate-pulse mb-4" />
          <p className="text-slate-400 dark:text-gray-400">Cargando organización…</p>
        </div>
      </div>
    );
  }

  const limits = getOrgPlanLimits(currentOrg.tier);
  const isAdmin = isOrgAdmin(currentOrg);

  return (
    <div className="space-y-8 p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-100 dark:text-white">
            Configuración de la organización
          </h1>
          <p className="text-slate-400 dark:text-gray-400 mt-1">Gestioná tu organización</p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
          <div className="flex gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900 dark:text-red-200">Error</h3>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Org Header Section */}
      <div className="rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-sm font-medium text-slate-400 dark:text-gray-400">
              Nombre de la organización
            </p>
            <p className="text-lg font-semibold text-slate-100 dark:text-white mt-1">
              {currentOrg.name}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-400 dark:text-gray-400">Plan</p>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-sm font-semibold ${getTierBgColor(currentOrg.tier)} ${getTierColor(currentOrg.tier)}`}
              >
                {getTierLabel(currentOrg.tier)}
              </span>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-400 dark:text-gray-400">
              ID de la organización
            </p>
            <div className="mt-1 flex items-center gap-2">
              <code className="text-sm text-slate-400 dark:text-gray-300 font-mono">
                {currentOrg.id.slice(0, 8)}...
              </code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(currentOrg.id);
                }}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                title="Copiar ID completo"
              >
                <Copy className="h-4 w-4 text-slate-400 dark:text-gray-400" />
              </button>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-400 dark:text-gray-400">Creada</p>
            <p className="text-sm text-slate-400 dark:text-gray-300 mt-1">
              {new Date(currentOrg.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Plan Limits */}
        <div className="mt-6 pt-6 border-t border-white/[0.08] dark:border-gray-700">
          <h3 className="font-semibold text-slate-100 dark:text-white mb-4">Límites del plan</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 rounded-lg bg-[#0B0F19] dark:bg-gray-800">
              <p className="text-xs text-slate-400 dark:text-gray-400 font-medium">
                Máx. dispositivos
              </p>
              <p className="text-lg font-bold text-slate-100 dark:text-white mt-1">
                {limits.maxDevices === -1 ? '∞' : limits.maxDevices}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#0B0F19] dark:bg-gray-800">
              <p className="text-xs text-slate-400 dark:text-gray-400 font-medium">Máx. miembros</p>
              <p className="text-lg font-bold text-slate-100 dark:text-white mt-1">
                {limits.maxMembers === -1 ? '∞' : limits.maxMembers}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#0B0F19] dark:bg-gray-800">
              <p className="text-xs text-slate-400 dark:text-gray-400 font-medium">
                Almacenamiento
              </p>
              <p className="text-lg font-bold text-slate-100 dark:text-white mt-1">
                {limits.maxStorageGB === -1 ? '∞' : `${limits.maxStorageGB}GB`}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#0B0F19] dark:bg-gray-800">
              <p className="text-xs text-slate-400 dark:text-gray-400 font-medium">
                Llamadas API/mes
              </p>
              <p className="text-lg font-bold text-slate-100 dark:text-white mt-1">
                {limits.maxApiCalls === -1 ? '∞' : (limits.maxApiCalls / 1000000).toFixed(1)}M
              </p>
            </div>
          </div>
        </div>

        {/* Billing CTA */}
        <div className="mt-6 flex gap-3">
          <Link
            href="/dashboard/billing"
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            Mejorar plan
          </Link>
        </div>
      </div>

      {/* Members Table */}
      {isAdmin && (
        <>
          <div className="rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6">
            <h2 className="text-xl font-bold text-slate-100 dark:text-white mb-6 flex items-center gap-2">
              <Users className="h-5 w-5" />
              Miembros ({members.length})
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Miembros de la organización</caption>
                <thead>
                  <tr className="border-b border-white/[0.08] dark:border-gray-700">
                    <th
                      scope="col"
                      className="text-left px-4 py-3 text-sm font-semibold text-slate-400 dark:text-gray-300"
                    >
                      Miembro
                    </th>
                    <th
                      scope="col"
                      className="text-left px-4 py-3 text-sm font-semibold text-slate-400 dark:text-gray-300"
                    >
                      Rol
                    </th>
                    <th
                      scope="col"
                      className="text-left px-4 py-3 text-sm font-semibold text-slate-400 dark:text-gray-300"
                    >
                      Estado
                    </th>
                    <th
                      scope="col"
                      className="text-left px-4 py-3 text-sm font-semibold text-slate-400 dark:text-gray-300"
                    >
                      Se unió
                    </th>
                    <th
                      scope="col"
                      className="text-left px-4 py-3 text-sm font-semibold text-slate-400 dark:text-gray-300"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Cargando miembros…
                      </td>
                    </tr>
                  ) : members.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Todavía no hay miembros
                      </td>
                    </tr>
                  ) : (
                    members.map((member) => (
                      <tr
                        key={member.id}
                        className="border-b border-gray-100 dark:border-gray-800 hover:bg-[#0B0F19] dark:hover:bg-gray-800/50"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-400 flex items-center justify-center text-white text-sm font-semibold">
                              {(member.user_email || 'U')[0].toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium text-slate-100 dark:text-white">
                                {member.user_name || member.user_email || 'Desconocido'}
                              </p>
                              <p className="text-xs text-slate-400 dark:text-gray-400">
                                {member.user_email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="relative">
                            <button
                              onClick={() =>
                                setExpandedRoleUserId(
                                  expandedRoleUserId === member.id ? null : member.id
                                )
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold ${getRoleBgColor(member.role)} ${getRoleColor(member.role)} transition-colors`}
                              disabled={!isAdmin || member.role === 'owner'}
                            >
                              {getRoleLabel(member.role)}
                              {isAdmin && member.role !== 'owner' && (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>

                            {expandedRoleUserId === member.id &&
                              isAdmin &&
                              member.role !== 'owner' && (
                                <div className="absolute top-full mt-1 left-0 bg-[#151B2E] dark:bg-gray-800 border border-white/[0.08] dark:border-gray-700 rounded-lg shadow-lg z-10">
                                  {(['admin', 'member', 'viewer'] as const).map((role) => (
                                    <button
                                      key={role}
                                      onClick={() => handleChangeRole(member.id, role)}
                                      className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 first:rounded-t-lg last:rounded-b-lg transition-colors"
                                    >
                                      {getRoleLabel(role)}
                                    </button>
                                  ))}
                                </div>
                              )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {member.accepted_at ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-xs font-semibold">
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 text-xs font-semibold">
                              Pendiente
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-400 dark:text-gray-400">
                          {member.accepted_at
                            ? new Date(member.accepted_at).toLocaleDateString()
                            : new Date(member.invited_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          {isAdmin && member.role !== 'owner' && (
                            <button
                              onClick={() => handleRemoveMember(member.id)}
                              className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                              title="Eliminar miembro"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invite Section */}
          <div className="rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6">
            <h2 className="text-xl font-bold text-slate-100 dark:text-white mb-6 flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Invitar miembros
            </h2>

            <form onSubmit={handleInvite} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="invite-email"
                    className="block text-sm font-medium text-slate-300 dark:text-gray-300 mb-2"
                  >
                    Dirección de email
                  </label>
                  <input
                    id="invite-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@example.com"
                    className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-[#151B2E] dark:bg-gray-800 text-slate-100 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="invite-role"
                    className="block text-sm font-medium text-slate-300 dark:text-gray-300 mb-2"
                  >
                    Rol
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                    className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-[#151B2E] dark:bg-gray-800 text-slate-100 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="member">Miembro</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={inviting}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition-colors"
              >
                {inviting ? 'Enviando…' : 'Enviar invitación'}
              </button>
            </form>

            {/* Pending Invites */}
            {pendingInvites.length > 0 && (
              <div className="mt-6 pt-6 border-t border-white/[0.08] dark:border-gray-700">
                <h3 className="text-sm font-semibold text-slate-100 dark:text-white mb-4">
                  Invitaciones pendientes ({pendingInvites.length})
                </h3>
                <div className="space-y-2">
                  {pendingInvites.map((invite) => (
                    <div
                      key={invite.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-[#0B0F19] dark:bg-gray-800"
                    >
                      <div className="flex items-center gap-3">
                        <Calendar className="h-4 w-4 text-slate-400 dark:text-gray-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-100 dark:text-white">
                            {invite.email}
                          </p>
                          <p className="text-xs text-slate-400 dark:text-gray-400">
                            Invitado el {new Date(invite.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRevokeInvite(invite.id)}
                        className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                        title="Revocar invitación"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Danger Zone */}
      {isAdmin && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/10 p-6">
          <h2 className="text-xl font-bold text-red-900 dark:text-red-200 mb-4">Zona de peligro</h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-red-900 dark:text-red-200">Transferir propiedad</p>
                <p className="text-sm text-red-800 dark:text-red-300">
                  Transferí el control total a otro miembro
                </p>
              </div>
              <button
                disabled
                title="Todavía no está implementado"
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-medium transition-colors cursor-not-allowed"
              >
                Transferir
              </button>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-red-900 dark:text-red-200">Eliminar organización</p>
                <p className="text-sm text-red-800 dark:text-red-300">
                  Eliminá permanentemente esta organización
                </p>
              </div>
              <button
                disabled
                title="Contactá a soporte para eliminar la organización"
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-medium transition-colors cursor-not-allowed"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
