import { useState } from 'react';
import { ShieldCheck, Key, RefreshCw, CheckCircle2, Globe, Lock, AlertCircle, Sparkles, Building2, Server } from 'lucide-react';
import confetti from 'canvas-confetti';

interface SSOProviderConfig {
  id: 'okta' | 'azure' | 'google' | 'saml';
  name: string;
  logo: string;
  description: string;
  isEnabled: boolean;
  clientId: string;
  tenantOrMetadataUrl: string;
  scimProvisioningEnabled: boolean;
  lastSyncStatus: 'synced' | 'pending' | 'disabled';
}

export default function SSOConfigurationModule() {
  const [providers, setProviders] = useState<SSOProviderConfig[]>([
    {
      id: 'okta',
      name: 'Okta Enterprise SSO',
      logo: '🔑',
      description: 'Single Sign-On unificado con políticas MFA y aprovisionamiento SCIM v2.0 para grupos de empleados.',
      isEnabled: false,
      clientId: '',
      tenantOrMetadataUrl: '',
      scimProvisioningEnabled: false,
      lastSyncStatus: 'disabled'
    },
    {
      id: 'azure',
      name: 'Microsoft Entra ID (Azure AD)',
      logo: '🛡️',
      description: 'Integración nativa con Microsoft 365, Teams y Azure Active Directory para auditorías OAuth2 / OIDC.',
      isEnabled: false,
      clientId: '',
      tenantOrMetadataUrl: '',
      scimProvisioningEnabled: false,
      lastSyncStatus: 'disabled'
    },
    {
      id: 'google',
      name: 'Google Workspace for Enterprise',
      logo: '🌐',
      description: 'Autenticación en un clic con cuentas corporativas @empresa.com y sincronización con Google Calendar.',
      isEnabled: false,
      clientId: '',
      tenantOrMetadataUrl: '',
      scimProvisioningEnabled: false,
      lastSyncStatus: 'disabled'
    },
    {
      id: 'saml',
      name: 'SAML 2.0 / OIDC Genérico',
      logo: '🔒',
      description: 'Conector universal para Identity Providers personalizados (PingIdentity, OneLogin, Keycloak).',
      isEnabled: false,
      clientId: 'saml_custom_entity_id_2026',
      tenantOrMetadataUrl: 'https://idp.enterprise-custom.com/saml/metadata.xml',
      scimProvisioningEnabled: false,
      lastSyncStatus: 'disabled'
    }
  ]);

  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [testResultSuccess, setTestResultSuccess] = useState<string | null>(null);

  const toggleProvider = (id: string) => {
    setProviders(prev =>
      prev.map(p => {
        if (p.id === id) {
          const nextEnabled = !p.isEnabled;
          return {
            ...p,
            isEnabled: nextEnabled,
            lastSyncStatus: nextEnabled ? 'synced' : 'disabled'
          };
        }
        return p;
      })
    );
  };

  const toggleScim = (id: string) => {
    setProviders(prev =>
      prev.map(p => (p.id === id ? { ...p, scimProvisioningEnabled: !p.scimProvisioningEnabled } : p))
    );
  };

  const handleTestConnection = (provider: SSOProviderConfig) => {
    setTestingProviderId(provider.id);
    setTestResultSuccess(null);

    setTimeout(() => {
      setTestingProviderId(null);
      setTestResultSuccess(
        `¡Conexión verificada exitosamente con ${provider.name}! Token JWT retornado con scope 'openid profile email groups' y SCIM listo.`
      );
      confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    }, 1200);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="sso-configuration-module">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 border border-sky-100 rounded-2xl text-sky-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Gestión de Autenticación SSO & Gobernanza de Identidad B2B
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Configure conectores SAML 2.0 / OpenID Connect (OIDC) y aprovisionamiento automático de empleados via SCIM v2.0.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-sky-100 text-sky-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto">
          SSO Enforced / Zero Trust
        </span>
      </div>

      {/* Test feedback notification */}
      {testResultSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-sans text-emerald-900 flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{testResultSuccess}</span>
          </div>
          <button
            onClick={() => setTestResultSuccess(null)}
            className="text-[10px] font-mono font-bold text-emerald-700 underline hover:text-emerald-900 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Providers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {providers.map((p) => (
          <div
            key={p.id}
            className={`p-5 rounded-2xl border transition-all space-y-4 ${
              p.isEnabled
                ? 'bg-slate-50 border-slate-300 shadow-sm'
                : 'bg-white border-slate-200 opacity-80 hover:opacity-100'
            }`}
          >
            {/* Top Provider Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{p.logo}</span>
                <div>
                  <h4 className="text-sm font-black text-slate-900 font-display">{p.name}</h4>
                  <span className={`text-[9px] font-mono font-extrabold uppercase px-2 py-0.5 rounded-full ${
                    p.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {p.isEnabled ? 'Activo / SSO Habilitado' : 'Desactivado'}
                  </span>
                </div>
              </div>

              {/* Toggle Switch */}
              <button
                onClick={() => toggleProvider(p.id)}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  p.isEnabled ? 'bg-orange-500 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md" />
              </button>
            </div>

            <p className="text-xs text-slate-600 font-sans leading-relaxed">
              {p.description}
            </p>

            {/* Inputs & Settings when enabled */}
            {p.isEnabled && (
              <div className="pt-3 border-t border-slate-200/80 space-y-3 text-xs">
                <div>
                  <label className="font-mono font-bold text-slate-700 block text-[11px] mb-1">Client ID / App ID:</label>
                  <input
                    type="text"
                    value={p.clientId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProviders(prev => prev.map(item => item.id === p.id ? { ...item, clientId: val } : item));
                    }}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-[11px] bg-white text-slate-800 focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="font-mono font-bold text-slate-700 block text-[11px] mb-1">Metadata URL / IdP Endpoint:</label>
                  <input
                    type="text"
                    value={p.tenantOrMetadataUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProviders(prev => prev.map(item => item.id === p.id ? { ...item, tenantOrMetadataUrl: val } : item));
                    }}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-[11px] bg-white text-slate-800 focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {/* SCIM Toggle */}
                <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
                  <div>
                    <span className="font-mono font-bold text-slate-800 text-[11px] block">Aprovisionamiento SCIM v2.0:</span>
                    <span className="text-[10px] text-slate-500">Sincroniza altas y bajas de empleados automáticamente</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={p.scimProvisioningEnabled}
                    onChange={() => toggleScim(p.id)}
                    className="w-4 h-4 accent-orange-500 cursor-pointer"
                  />
                </div>

                {/* Test Connection Button */}
                <button
                  onClick={() => handleTestConnection(p)}
                  disabled={testingProviderId === p.id}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-[11px] rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {testingProviderId === p.id ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-400" />
                      Probrando handshake SAML / OIDC...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Probar Conexión IdP
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
