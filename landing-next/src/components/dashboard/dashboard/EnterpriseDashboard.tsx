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
import { Building2, Users, CreditCard, Settings, BarChart3, Plus, Edit, Trash2, Shield, Globe, Loader2 } from 'lucide-react';
import { useOrganization } from '../../../hooks/hooks/useOrganization';
import { type Organization } from '../../../lib/api';

export default function EnterpriseDashboard({ organizationId }: { organizationId?: string }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'billing' | 'branding'>('overview');
  const { organizations, loading, error, refresh } = useOrganization();

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Enterprise Dashboard
          </h3>
          <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Nueva Organización
          </button>
        </div>
      </div>

      <div className="border-b border-gray-200">
        <div className="flex">
          {[
            { id: 'overview', label: 'Resumen', icon: BarChart3 },
            { id: 'members', label: 'Miembros', icon: Users },
            { id: 'billing', label: 'Facturación', icon: CreditCard },
            { id: 'branding', label: 'Branding', icon: Globe }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-slate-800 border-b-2 border-slate-800 bg-slate-50'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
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
            <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-500">
            <Shield className="w-12 h-12 mx-auto mb-3" />
            <p>Error: {error}</p>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && <OverviewTab organizations={organizations} />}
            {activeTab === 'members' && <MembersTab />}
            {activeTab === 'billing' && <BillingTab />}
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
      {organizations.map(org => (
        <div key={org.id} className="border rounded-xl p-4">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h4 className="font-semibold text-gray-900">{org.name}</h4>
              <p className="text-sm text-gray-500">{org.slug}</p>
            </div>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              org.subscription_status === 'active' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
            }`}>
              {org.subscription_status}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">{org.total_members}</div>
              <div className="text-xs text-gray-500">Miembros</div>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900">{org.active_users_30d}</div>
              <div className="text-xs text-gray-500">Activos 30d</div>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <div className="text-2xl font-bold text-gray-900 capitalize">{org.plan_type}</div>
              <div className="text-xs text-gray-500">Plan</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MembersTab() {
  return (
    <div className="text-center py-8 text-gray-500">
      <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" />
      <p>Gestión de miembros</p>
    </div>
  );
}

function BillingTab() {
  return (
    <div className="text-center py-8 text-gray-500">
      <CreditCard className="w-12 h-12 mx-auto mb-3 text-gray-300" />
      <p>Gestión de facturación</p>
    </div>
  );
}

function BrandingTab() {
  return (
    <div className="text-center py-8 text-gray-500">
      <Globe className="w-12 h-12 mx-auto mb-3 text-gray-300" />
      <p>Configuración de branding white-label</p>
    </div>
  );
}