/**
 * EnterpriseDashboard for Multi-tenancy Advanced
 *
 * Enterprise features:
 * - Organization management
 * - Member management with roles
 * - Plan and billing management
 * - White-label configuration
 * - Usage analytics
 */

import { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  CreditCard,
  Settings,
  BarChart3,
  Plus,
  Edit,
  Trash2,
  Shield,
  Globe,
  Loader2,
  AlertCircle,
  Crown,
  UserMinus,
  Check,
  X,
} from 'lucide-react';
import { useOrganization } from '../../../hooks/useOrganization';
import { authenticatedFetch, type Organization } from '../../../lib/api';
import { useConfirm } from '@/components/ui/confirm-dialog';

export default function EnterpriseDashboard({ organizationId }: { organizationId?: string }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'billing' | 'branding'>(
    'overview'
  );
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(organizationId || null);
  const { organizations, loading, error, refresh } = useOrganization();

  // Auto-select first organization if none selected
  useEffect(() => {
    if (!selectedOrgId && organizations.length > 0) {
      setSelectedOrgId(organizations[0].id);
    }
  }, [organizations, selectedOrgId]);

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Enterprise Dashboard
          </h3>
          <button
            disabled
            title="Próximamente"
            className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nueva Organización
          </button>
        </div>
      </div>

      <div className="border-b border-white/[0.08]">
        <div className="flex">
          {[
            { id: 'overview', label: 'Resumen', icon: BarChart3 },
            { id: 'members', label: 'Miembros', icon: Users },
            { id: 'billing', label: 'Facturación', icon: CreditCard },
            { id: 'branding', label: 'Branding', icon: Globe },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-slate-300 border-b-2 border-emerald-500/60 bg-white/[0.06]'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-500">
            <Shield className="w-12 h-12 mx-auto mb-3" />
            <p>Error: {error}</p>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && <OverviewTab organizations={organizations} />}
            {activeTab === 'members' && <MembersTab orgId={selectedOrgId} />}
            {activeTab === 'billing' && <BillingTab orgId={selectedOrgId} />}
            {activeTab === 'branding' && <BrandingTab />}
          </>
        )}
      </div>
    </div>
  );
}

function OverviewTab({ organizations }: { organizations: Organization[] }) {
  return (
    <div className="space-y-6">
      {organizations.map((org) => (
        <div key={org.id} className="border rounded-xl p-4">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h4 className="font-semibold text-white">{org.name}</h4>
              <p className="text-sm text-slate-500">{org.slug}</p>
            </div>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                org.subscription_status === 'active'
                  ? 'bg-emerald-500/15 text-green-300'
                  : 'bg-amber-500/15 text-yellow-300'
              }`}
            >
              {org.subscription_status}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="text-center p-3 bg-white/[0.03] rounded-lg">
              <div className="text-2xl font-bold text-white">{org.total_members}</div>
              <div className="text-xs text-slate-500">Miembros</div>
            </div>
            <div className="text-center p-3 bg-white/[0.03] rounded-lg">
              <div className="text-2xl font-bold text-white">{org.active_users_30d}</div>
              <div className="text-xs text-slate-500">Activos 30d</div>
            </div>
            <div className="text-center p-3 bg-white/[0.03] rounded-lg">
              <div className="text-2xl font-bold text-white capitalize">{org.plan_type}</div>
              <div className="text-xs text-slate-500">Plan</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MembersTab({ orgId }: { orgId: string | null }) {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMembers();
  }, [orgId]);

  const loadMembers = async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/v1/organizations/${orgId}/members`);
      if (!response.ok) {
        throw new Error('Failed to load members');
      }
      const data = await response.json();
      setMembers(data.members || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  };

  const confirm = useConfirm();

  const handleRemoveMember = async (userId: string) => {
    const ok = await confirm({
      message: '¿Estás seguro de eliminar este miembro?',
      destructive: true,
    });
    if (!ok) return;

    try {
      const response = await authenticatedFetch(
        `/api/v1/organizations/${orgId}/members/${userId}`,
        {
          method: 'DELETE',
        }
      );
      if (!response.ok) {
        throw new Error('Failed to remove member');
      }
      await loadMembers();
    } catch (err) {
      console.error('Error removing member:', err);
      await confirm({ message: 'Error al eliminar miembro' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-500">
        <AlertCircle className="w-12 h-12 mx-auto mb-3" />
        <p>Error: {error}</p>
        <button onClick={loadMembers} className="mt-3 text-sm text-blue-400 hover:text-blue-300">
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-white">Miembros de la Organización</h4>
        <button
          disabled
          title="Próximamente"
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Invitar Miembro
        </button>
      </div>

      {members.length === 0 ? (
        <div className="text-center py-8 text-slate-500">
          <Users className="w-12 h-12 mx-auto mb-3 text-slate-400" />
          <p>No hay miembros en la organización</p>
        </div>
      ) : (
        <div className="space-y-3">
          {members.map((member) => (
            <div
              key={member.id}
              className="border rounded-xl p-4 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/[0.08] flex items-center justify-center">
                  <Users className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <h5 className="font-medium text-white">{member.name || 'Usuario'}</h5>
                  <p className="text-sm text-slate-500">{member.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    member.role === 'owner'
                      ? 'bg-purple-500/15 text-purple-300'
                      : member.role === 'admin'
                        ? 'bg-blue-500/15 text-blue-300'
                        : 'bg-white/[0.08] text-slate-300'
                  }`}
                >
                  {member.role === 'owner' && <Crown className="w-3 h-3 inline mr-1" />}
                  {member.role}
                </span>
                {member.role !== 'owner' && (
                  <button
                    onClick={() => handleRemoveMember(member.id)}
                    className="p-2 hover:bg-red-500/15 rounded-lg"
                    title="Eliminar miembro"
                  >
                    <UserMinus className="w-4 h-4 text-slate-400" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BillingTab({ orgId }: { orgId: string | null }) {
  const [billingInfo, setBillingInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadBillingInfo();
  }, [orgId]);

  const loadBillingInfo = async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/v1/organizations/${orgId}/billing`);
      if (!response.ok) {
        throw new Error('Failed to load billing info');
      }
      const data = await response.json();
      setBillingInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load billing info');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-500">
        <AlertCircle className="w-12 h-12 mx-auto mb-3" />
        <p>Error: {error}</p>
        <button
          onClick={loadBillingInfo}
          className="mt-3 text-sm text-blue-400 hover:text-blue-300"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-white">Información de Facturación</h4>
        <button
          disabled
          title="Próximamente"
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
        >
          <Edit className="w-4 h-4" />
          Actualizar
        </button>
      </div>

      {billingInfo ? (
        <div className="space-y-4">
          <div className="border rounded-xl p-4">
            <h5 className="font-medium text-white mb-3">Plan Actual</h5>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-bold text-white capitalize">
                  {billingInfo.plan_type || 'Free'}
                </p>
                <p className="text-sm text-slate-500">
                  {billingInfo.subscription_status || 'active'}
                </p>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  billingInfo.subscription_status === 'active'
                    ? 'bg-emerald-500/15 text-green-300'
                    : 'bg-amber-500/15 text-yellow-300'
                }`}
              >
                {billingInfo.subscription_status || 'Active'}
              </span>
            </div>
          </div>

          <div className="border rounded-xl p-4">
            <h5 className="font-medium text-white mb-3">Método de Pago</h5>
            <div className="flex items-center gap-3">
              <CreditCard className="w-8 h-8 text-slate-500" />
              <div>
                <p className="text-sm font-medium text-white">
                  **** **** **** {billingInfo.last4 || '****'}
                </p>
                <p className="text-xs text-slate-500">
                  Expira: {billingInfo.expiry_date || 'MM/YY'}
                </p>
              </div>
            </div>
          </div>

          <div className="border rounded-xl p-4">
            <h5 className="font-medium text-white mb-3">Historial de Pagos</h5>
            <div className="space-y-2">
              {(billingInfo.payments || []).map((payment: any) => (
                <div key={payment.id} className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-white">{payment.description}</p>
                    <p className="text-xs text-slate-500">{payment.date}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white">${payment.amount}</span>
                    {payment.status === 'paid' ? (
                      <Check className="w-4 h-4 text-green-400" />
                    ) : (
                      <X className="w-4 h-4 text-red-400" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-8 text-slate-500">
          <CreditCard className="w-12 h-12 mx-auto mb-3 text-slate-400" />
          <p>No hay información de facturación disponible</p>
        </div>
      )}
    </div>
  );
}

function BrandingTab() {
  const [branding, setBranding] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadBranding();
  }, []);

  const loadBranding = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/white-label/config');
      if (!response.ok) {
        throw new Error('Failed to load branding');
      }
      const data = await response.json();
      setBranding(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load branding');
    } finally {
      setLoading(false);
    }
  };

  const confirm = useConfirm();

  const handleSaveBranding = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/white-label/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(branding),
      });
      if (!response.ok) {
        throw new Error('Failed to save branding');
      }
      await confirm({ message: 'Branding guardado exitosamente' });
    } catch (err) {
      console.error('Error saving branding:', err);
      await confirm({ message: 'Error al guardar branding' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-500">
        <AlertCircle className="w-12 h-12 mx-auto mb-3" />
        <p>Error: {error}</p>
        <button onClick={loadBranding} className="mt-3 text-sm text-blue-400 hover:text-blue-300">
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-white">Configuración de Branding White-Label</h4>
        <button
          onClick={handleSaveBranding}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
        >
          <Settings className="w-4 h-4" />
          Guardar Cambios
        </button>
      </div>

      <div className="space-y-4">
        <div className="border rounded-xl p-4">
          <h5 className="font-medium text-white mb-3">Identidad Visual</h5>
          <div className="space-y-4">
            <div>
              <label
                className="block text-sm font-medium text-slate-300 mb-1"
                htmlFor="fld-nombre-de-la-marca"
              >
                Nombre de la Marca
              </label>
              <input
                id="fld-nombre-de-la-marca"
                type="text"
                value={branding?.brand_name || ''}
                onChange={(e) => setBranding({ ...branding, brand_name: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Tu Marca"
              />
            </div>
            <div>
              <label
                className="block text-sm font-medium text-slate-300 mb-1"
                htmlFor="fld-color-primario"
              >
                Color Primario
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="fld-color-primario"
                  type="color"
                  value={branding?.primary_color || '#000000'}
                  onChange={(e) => setBranding({ ...branding, primary_color: e.target.value })}
                  className="w-10 h-10 rounded border"
                />
                <input
                  type="text"
                  value={branding?.primary_color || '#000000'}
                  onChange={(e) => setBranding({ ...branding, primary_color: e.target.value })}
                  className="flex-1 border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label
                className="block text-sm font-medium text-slate-300 mb-1"
                htmlFor="fld-logo-url"
              >
                Logo URL
              </label>
              <input
                id="fld-logo-url"
                type="url"
                value={branding?.logo_url || ''}
                onChange={(e) => setBranding({ ...branding, logo_url: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="https://example.com/logo.png"
              />
            </div>
          </div>
        </div>

        <div className="border rounded-xl p-4">
          <h5 className="font-medium text-white mb-3">Dominio Personalizado</h5>
          <div className="space-y-4">
            <div>
              <label
                className="block text-sm font-medium text-slate-300 mb-1"
                htmlFor="fld-dominio"
              >
                Dominio
              </label>
              <input
                id="fld-dominio"
                type="text"
                value={branding?.custom_domain || ''}
                onChange={(e) => setBranding({ ...branding, custom_domain: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="app.tuempresa.com"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Globe className="w-4 h-4" />
              <span>Requiere configuración DNS adicional</span>
            </div>
          </div>
        </div>

        <div className="border rounded-xl p-4">
          <h5 className="font-medium text-white mb-3">Email Personalizado</h5>
          <div className="space-y-4">
            <div>
              <label
                className="block text-sm font-medium text-slate-300 mb-1"
                htmlFor="fld-email-sender"
              >
                Email Sender
              </label>
              <input
                id="fld-email-sender"
                type="email"
                value={branding?.email_sender || ''}
                onChange={(e) => setBranding({ ...branding, email_sender: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="noreply@tuempresa.com"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Check className="w-4 h-4 text-green-400" />
              <span>Requiere verificación de dominio</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
