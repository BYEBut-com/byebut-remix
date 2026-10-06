'use client';

import { useState } from 'react';
import { Button, Input, Label } from '@/components/ui';

type WizardStep = 'organization' | 'import' | 'sso' | 'branding' | 'complete';

interface OrganizationData {
  name: string;
  industry: string;
  size: number;
  country: string;
  timezone: string;
}

interface ImportData {
  csvContent: string;
  defaultRole: 'owner' | 'admin' | 'member' | 'viewer';
  sendInvitations: boolean;
  skipExisting: boolean;
}

interface SSOData {
  provider: 'azure' | 'okta' | 'keycloak' | 'google' | 'github' | 'gitlab' | null;
  enabled: boolean;
  config: {
    entryPoint?: string;
    issuer?: string;
    cert?: string;
    clientId?: string;
    clientSecret?: string;
    domain?: string;
    tenantId?: string;
  };
}

interface BrandingData {
  logo?: string;
  primaryColor: string;
  secondaryColor: string;
  customDomain?: string;
}

export default function EnterpriseOnboardingWizard() {
  const [step, setStep] = useState<WizardStep>('organization');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [organizationData, setOrganizationData] = useState<OrganizationData>({
    name: '',
    industry: '',
    size: 0,
    country: '',
    timezone: 'America/Montevideo',
  });

  const [importData, setImportData] = useState<ImportData>({
    csvContent: '',
    defaultRole: 'member',
    sendInvitations: true,
    skipExisting: true,
  });

  const [ssoData, setSSOData] = useState<SSOData>({
    provider: null,
    enabled: false,
    config: {},
  });

  const [brandingData, setBrandingData] = useState<BrandingData>({
    primaryColor: '#3b82f6',
    secondaryColor: '#6366f1',
  });

  const [importResult, setImportResult] = useState<any>(null);

  const handleOrganizationSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/organizations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          name: organizationData.name,
          segment: organizationData.industry,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create organization');
      }

      const data = await response.json();
      console.log('Organization created:', data);
      setStep('import');
    } catch (err: any) {
      setError(err.message || 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const response = await fetch('/api/v1/organizations/demo/bulk-import/template', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to download template');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'byebut-bulk-import-template.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || 'Failed to download template');
    }
  };

  const handleBulkImport = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/organizations/demo/bulk-import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify(importData),
      });

      if (!response.ok) {
        throw new Error('Failed to import users');
      }

      const data = await response.json();
      setImportResult(data.result);
      setStep('sso');
    } catch (err: any) {
      setError(err.message || 'Failed to import users');
    } finally {
      setLoading(false);
    }
  };

  const handleSSOConfig = async () => {
    if (!ssoData.enabled || !ssoData.provider) {
      setStep('branding');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/organizations/demo/sso/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify(ssoData),
      });

      if (!response.ok) {
        throw new Error('Failed to configure SSO');
      }

      setStep('branding');
    } catch (err: any) {
      setError(err.message || 'Failed to configure SSO');
    } finally {
      setLoading(false);
    }
  };

  const handleBrandingSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/organizations/demo', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          settings: {
            branding: brandingData,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update branding');
      }

      setStep('complete');
    } catch (err: any) {
      setError(err.message || 'Failed to update branding');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full bg-white rounded-2xl shadow-2xl p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Enterprise Onboarding</h1>
          <p className="text-gray-600">Configure your organization in 4 simple steps</p>
        </div>

        {/* Progress Steps */}
        <div className="flex justify-between mb-8">
          {['organization', 'import', 'sso', 'branding', 'complete'].map((s, index) => (
            <div
              key={s}
              className={`flex-1 h-2 rounded-full mx-1 ${
                index <= ['organization', 'import', 'sso', 'branding', 'complete'].indexOf(step)
                  ? 'bg-blue-600'
                  : 'bg-gray-200'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        {step === 'organization' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold mb-4">Organization Details</h2>

            <div>
              <Label htmlFor="orgName">Organization Name</Label>
              <Input
                id="orgName"
                value={organizationData.name}
                onChange={(e) => setOrganizationData({ ...organizationData, name: e.target.value })}
                placeholder="E.g., Tech Solutions Inc."
              />
            </div>

            <div>
              <Label htmlFor="industry">Industry</Label>
              <select
                id="industry"
                value={organizationData.industry}
                onChange={(e) =>
                  setOrganizationData({ ...organizationData, industry: e.target.value })
                }
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Select industry</option>
                <option value="technology">Technology</option>
                <option value="finance">Finance</option>
                <option value="healthcare">Healthcare</option>
                <option value="education">Education</option>
                <option value="manufacturing">Manufacturing</option>
                <option value="retail">Retail</option>
                <option value="government">Government</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <Label htmlFor="size">Number of Employees</Label>
              <Input
                id="size"
                type="number"
                value={organizationData.size}
                onChange={(e) =>
                  setOrganizationData({ ...organizationData, size: parseInt(e.target.value) || 0 })
                }
                placeholder="E.g., 50"
                min="1"
              />
            </div>

            <div>
              <Label htmlFor="country">Country</Label>
              <Input
                id="country"
                value={organizationData.country}
                onChange={(e) =>
                  setOrganizationData({ ...organizationData, country: e.target.value })
                }
                placeholder="E.g., Argentina"
              />
            </div>

            <Button
              onClick={handleOrganizationSubmit}
              disabled={!organizationData.name || !organizationData.industry || loading}
              className="w-full"
            >
              {loading ? 'Creating...' : 'Continue to Import'}
            </Button>
          </div>
        )}

        {step === 'import' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold mb-4">Bulk User Import</h2>

            <div className="flex gap-2">
              <Button onClick={handleDownloadTemplate} variant="outline">
                Download CSV Template
              </Button>
            </div>

            <div>
              <Label htmlFor="csvContent">CSV Content</Label>
              <textarea
                id="csvContent"
                value={importData.csvContent}
                onChange={(e) => setImportData({ ...importData, csvContent: e.target.value })}
                placeholder="Paste CSV content here..."
                rows={10}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm"
              />
              <p className="text-sm text-gray-600 mt-1">
                Format: email,firstName,lastName,role,department
              </p>
            </div>

            <div>
              <Label htmlFor="defaultRole">Default Role</Label>
              <select
                id="defaultRole"
                value={importData.defaultRole}
                onChange={(e) =>
                  setImportData({ ...importData, defaultRole: e.target.value as any })
                }
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="sendInvitations"
                checked={importData.sendInvitations}
                onChange={(e) =>
                  setImportData({ ...importData, sendInvitations: e.target.checked })
                }
              />
              <Label htmlFor="sendInvitations">Send invitation emails</Label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="skipExisting"
                checked={importData.skipExisting}
                onChange={(e) => setImportData({ ...importData, skipExisting: e.target.checked })}
              />
              <Label htmlFor="skipExisting">Skip existing users</Label>
            </div>

            {importResult && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                <p className="font-semibold text-green-800">Import Summary:</p>
                <p className="text-green-700">Total: {importResult.totalRows}</p>
                <p className="text-green-700">Imported: {importResult.imported}</p>
                <p className="text-green-700">Skipped: {importResult.skipped}</p>
                <p className="text-green-700">Failed: {importResult.failed}</p>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={() => setStep('organization')} variant="outline">
                Back
              </Button>
              <Button
                onClick={handleBulkImport}
                disabled={!importData.csvContent || loading}
                className="flex-1"
              >
                {loading ? 'Importing...' : 'Import Users'}
              </Button>
            </div>
          </div>
        )}

        {step === 'sso' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold mb-4">SSO Configuration (Optional)</h2>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="enableSSO"
                checked={ssoData.enabled}
                onChange={(e) => setSSOData({ ...ssoData, enabled: e.target.checked })}
              />
              <Label htmlFor="enableSSO">Enable Single Sign-On</Label>
            </div>

            {ssoData.enabled && (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="provider">SSO Provider</Label>
                  <select
                    id="provider"
                    value={ssoData.provider || ''}
                    onChange={(e) => setSSOData({ ...ssoData, provider: e.target.value as any })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Select provider</option>
                    <option value="azure">Microsoft Entra ID (Azure AD)</option>
                    <option value="okta">Okta</option>
                    <option value="keycloak">Keycloak</option>
                    <option value="google">Google Workspace</option>
                    <option value="github">GitHub Enterprise</option>
                    <option value="gitlab">GitLab Enterprise</option>
                  </select>
                </div>

                {ssoData.provider && ['azure', 'okta', 'keycloak'].includes(ssoData.provider) && (
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="entryPoint">SAML Entry Point URL</Label>
                      <Input
                        id="entryPoint"
                        value={ssoData.config.entryPoint || ''}
                        onChange={(e) =>
                          setSSOData({
                            ...ssoData,
                            config: { ...ssoData.config, entryPoint: e.target.value },
                          })
                        }
                        placeholder="https://..."
                      />
                    </div>
                    <div>
                      <Label htmlFor="issuer">Issuer / Entity ID</Label>
                      <Input
                        id="issuer"
                        value={ssoData.config.issuer || ''}
                        onChange={(e) =>
                          setSSOData({
                            ...ssoData,
                            config: { ...ssoData.config, issuer: e.target.value },
                          })
                        }
                        placeholder="https://..."
                      />
                    </div>
                    <div>
                      <Label htmlFor="cert">SAML Certificate</Label>
                      <textarea
                        id="cert"
                        value={ssoData.config.cert || ''}
                        onChange={(e) =>
                          setSSOData({
                            ...ssoData,
                            config: { ...ssoData.config, cert: e.target.value },
                          })
                        }
                        placeholder="Paste certificate here..."
                        rows={5}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <Label htmlFor="clientId">Client ID</Label>
                  <Input
                    id="clientId"
                    value={ssoData.config.clientId || ''}
                    onChange={(e) =>
                      setSSOData({
                        ...ssoData,
                        config: { ...ssoData.config, clientId: e.target.value },
                      })
                    }
                    placeholder="Client ID from provider"
                  />
                </div>

                <div>
                  <Label htmlFor="clientSecret">Client Secret</Label>
                  <Input
                    id="clientSecret"
                    type="password"
                    value={ssoData.config.clientSecret || ''}
                    onChange={(e) =>
                      setSSOData({
                        ...ssoData,
                        config: { ...ssoData.config, clientSecret: e.target.value },
                      })
                    }
                    placeholder="Client secret from provider"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={() => setStep('import')} variant="outline">
                Back
              </Button>
              <Button onClick={handleSSOConfig} disabled={loading} className="flex-1">
                {loading ? 'Configuring...' : 'Continue to Branding'}
              </Button>
            </div>
          </div>
        )}

        {step === 'branding' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold mb-4">Branding (Optional)</h2>

            <div>
              <Label htmlFor="primaryColor">Primary Color</Label>
              <div className="flex gap-2">
                <Input
                  id="primaryColor"
                  type="color"
                  value={brandingData.primaryColor}
                  onChange={(e) =>
                    setBrandingData({ ...brandingData, primaryColor: e.target.value })
                  }
                  className="w-20 h-10"
                />
                <Input
                  value={brandingData.primaryColor}
                  onChange={(e) =>
                    setBrandingData({ ...brandingData, primaryColor: e.target.value })
                  }
                  placeholder="#3b82f6"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="secondaryColor">Secondary Color</Label>
              <div className="flex gap-2">
                <Input
                  id="secondaryColor"
                  type="color"
                  value={brandingData.secondaryColor}
                  onChange={(e) =>
                    setBrandingData({ ...brandingData, secondaryColor: e.target.value })
                  }
                  className="w-20 h-10"
                />
                <Input
                  value={brandingData.secondaryColor}
                  onChange={(e) =>
                    setBrandingData({ ...brandingData, secondaryColor: e.target.value })
                  }
                  placeholder="#6366f1"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="customDomain">Custom Domain (Optional)</Label>
              <Input
                id="customDomain"
                value={brandingData.customDomain || ''}
                onChange={(e) => setBrandingData({ ...brandingData, customDomain: e.target.value })}
                placeholder="yourcompany.byebut.com"
              />
            </div>

            <div className="flex gap-2">
              <Button onClick={() => setStep('sso')} variant="outline">
                Back
              </Button>
              <Button onClick={handleBrandingSubmit} disabled={loading} className="flex-1">
                {loading ? 'Saving...' : 'Complete Setup'}
              </Button>
            </div>
          </div>
        )}

        {step === 'complete' && (
          <div className="text-center space-y-4">
            <div className="text-6xl mb-4">🎉</div>
            <h2 className="text-2xl font-semibold text-green-600">Setup Complete!</h2>
            <p className="text-gray-600">Your organization is ready to use ByeBut.</p>
            <Button onClick={() => (window.location.href = '/dashboard')} className="w-full">
              Go to Dashboard
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
