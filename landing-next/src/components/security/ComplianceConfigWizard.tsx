'use client';

import React, { useState, useEffect } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  Lock,
  Shield,
  Database,
  Eye,
  EyeOff,
} from 'lucide-react';

/**
 * ComplianceConfigWizard Component
 *
 * Multi-step wizard for configuring:
 * - Compliance level selection (GDPR, LGPD, CCPA, HIPAA, SOC2, ISO27001)
 * - Audit settings (data collection, retention)
 * - API credentials for external services
 * - Review & confirmation
 */

interface WizardField {
  fieldName: string;
  fieldType: 'text' | 'password' | 'select' | 'checkbox' | 'textarea';
  label: string;
  required: boolean;
  placeholder?: string;
  options?: { value: string; label: string; description?: string }[];
  helpText?: string;
  sensitiveData?: boolean;
}

interface WizardStep {
  stepNumber: number;
  stepName: string;
  title: string;
  description: string;
  fields: WizardField[];
}

interface FormData {
  compliance_level: string;
  organization_id: string;
  collect_ip_address: boolean;
  collect_geolocation: boolean;
  data_retention_days: string;
  audit_log_retention: string;
  api_key: string;
  api_secret: string;
  service_provider: string;
  compliance_checkbox: boolean;
  accept_dpa: boolean;
}

const COMPLIANCE_LEVELS = [
  {
    value: 'basic',
    label: 'Basic',
    description: 'Standard audit configuration - No compliance framework',
    icon: '📋',
  },
  {
    value: 'gdpr',
    label: 'GDPR (EU)',
    description: 'General Data Protection Regulation compliance',
    icon: '🇪🇺',
  },
  {
    value: 'lgpd',
    label: 'LGPD (Brazil)',
    description: 'Lei Geral de Proteção de Dados compliance',
    icon: '🇧🇷',
  },
  {
    value: 'ccpa',
    label: 'CCPA (California)',
    description: 'California Consumer Privacy Act compliance',
    icon: '🇺🇸',
  },
  {
    value: 'hipaa',
    label: 'HIPAA (Healthcare)',
    description: 'Health Insurance Portability and Accountability Act',
    icon: '🏥',
  },
  {
    value: 'soc2',
    label: 'SOC 2',
    description: 'Service Organization Control 2 certification',
    icon: '✅',
  },
  {
    value: 'iso27001',
    label: 'ISO 27001',
    description: 'Information Security Management System',
    icon: '🔒',
  },
];

export const ComplianceConfigWizard: React.FC<{ organizationId?: string }> = ({
  organizationId: initialOrgId,
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    compliance_level: 'gdpr',
    organization_id: initialOrgId || '',
    collect_ip_address: true,
    collect_geolocation: true,
    data_retention_days: '90',
    audit_log_retention: '1_year',
    api_key: '',
    api_secret: '',
    service_provider: 'custom',
    compliance_checkbox: false,
    accept_dpa: false,
  });

  const steps: WizardStep[] = [
    {
      stepNumber: 1,
      stepName: 'select_compliance',
      title: 'Select Your Compliance Level',
      description:
        'Choose the compliance framework that applies to your organization',
      fields: [
        {
          fieldName: 'organization_id',
          fieldType: 'text',
          label: 'Organization ID',
          required: true,
          placeholder: 'org_123456',
          helpText: 'Unique identifier for your organization',
        },
      ],
    },
    {
      stepNumber: 2,
      stepName: 'configure_audit',
      title: 'Configure Audit Settings',
      description: 'Specify what data to collect and how to handle it',
      fields: [
        {
          fieldName: 'collect_ip_address',
          fieldType: 'checkbox',
          label: 'Collect IP Address for audit logs',
          required: false,
        },
        {
          fieldName: 'collect_geolocation',
          fieldType: 'checkbox',
          label: 'Collect Geolocation data',
          required: false,
          helpText: 'May be restricted by some compliance frameworks',
        },
        {
          fieldName: 'data_retention_days',
          fieldType: 'text',
          label: 'Data Retention Period (days)',
          required: true,
          placeholder: '90',
          helpText: 'How long to retain raw audit data',
        },
        {
          fieldName: 'audit_log_retention',
          fieldType: 'select',
          label: 'Audit Log Retention',
          required: true,
          options: [
            { value: '30_days', label: '30 Days' },
            { value: '90_days', label: '90 Days' },
            { value: '1_year', label: '1 Year' },
            { value: '7_years', label: '7 Years (HIPAA/SOC2)' },
          ],
        },
      ],
    },
    {
      stepNumber: 3,
      stepName: 'api_credentials',
      title: 'External Audit Service (Optional)',
      description: 'Provide API credentials for external compliance services',
      fields: [
        {
          fieldName: 'service_provider',
          fieldType: 'select',
          label: 'Service Provider',
          required: false,
          options: [
            { value: 'custom', label: 'Custom Provider' },
            { value: 'datadog', label: 'Datadog' },
            { value: 'splunk', label: 'Splunk' },
            { value: 'sumo_logic', label: 'Sumo Logic' },
            { value: 'elastic', label: 'Elastic' },
          ],
        },
        {
          fieldName: 'api_key',
          fieldType: 'password',
          label: 'API Key',
          required: false,
          placeholder: 'sk_live_...',
          sensitiveData: true,
          helpText: 'Your API key (never stored in logs)',
        },
        {
          fieldName: 'api_secret',
          fieldType: 'password',
          label: 'API Secret',
          required: false,
          sensitiveData: true,
          helpText: 'Your API secret (highly sensitive)',
        },
      ],
    },
    {
      stepNumber: 4,
      stepName: 'review_confirm',
      title: 'Review & Confirm',
      description: 'Review your compliance configuration and accept the terms',
      fields: [
        {
          fieldName: 'compliance_checkbox',
          fieldType: 'checkbox',
          label:
            'I confirm this configuration complies with our organizational policies',
          required: true,
        },
        {
          fieldName: 'accept_dpa',
          fieldType: 'checkbox',
          label: 'I accept the Data Processing Agreement (DPA)',
          required: true,
        },
      ],
    },
  ];

  const step = steps[currentStep - 1];

  const handleFieldChange = (fieldName: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  const handleNext = () => {
    // Validate current step
    const requiredFields = step.fields.filter((f) => f.required);
    const isValid = requiredFields.every((field) => {
      const value = formData[field.fieldName as keyof FormData];
      return value !== '' && value !== false;
    });

    if (!isValid) {
      setError('Please fill in all required fields');
      return;
    }

    setError(null);
    if (currentStep < steps.length) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    setError(null);
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/v1/compliance/wizard/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save configuration');
      }

      setSuccess(true);
      setTimeout(() => {
        window.location.href = `/dashboard?tab=compliance`;
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-green-50">
        <div className="rounded-xl border border-green-200 bg-white p-8 shadow-lg text-center max-w-md">
          <CheckCircle2 className="mx-auto h-16 w-16 text-green-600 mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Configuration Saved!
          </h2>
          <p className="text-gray-600">
            Your compliance configuration has been successfully applied.
            Redirecting to dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="mx-auto max-w-2xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Shield className="h-8 w-8 text-blue-600" />
            <h1 className="text-3xl font-bold text-gray-900">
              Compliance Configuration
            </h1>
          </div>
          <p className="text-gray-600">
            Step {currentStep} of {steps.length}: {step.title}
          </p>
        </div>

        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex justify-between mb-2">
            {steps.map((s, idx) => (
              <div
                key={s.stepNumber}
                className={`h-2 flex-1 mx-1 rounded-full ${
                  idx + 1 <= currentStep ? 'bg-blue-600' : 'bg-gray-200'
                }`}
              />
            ))}
          </div>
          <p className="text-center text-sm text-gray-600">
            {Math.round(((currentStep - 1) / steps.length) * 100)}% Complete
          </p>
        </div>

        {/* Card */}
        <div className="rounded-xl bg-white p-8 shadow-lg border border-gray-200">
          {/* Error Alert */}
          {error && (
            <div className="mb-6 rounded-lg bg-red-50 border border-red-200 p-4 flex gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {/* Step Content */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              {step.title}
            </h2>
            <p className="text-gray-600 mb-6">{step.description}</p>

            {/* Special rendering for step 1 - compliance level selection */}
            {currentStep === 1 && (
              <div className="space-y-4">
                {/* Organization ID Field */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-900 mb-2">
                    Organization ID *
                  </label>
                  <input
                    type="text"
                    value={formData.organization_id}
                    onChange={(e) =>
                      handleFieldChange('organization_id', e.target.value)
                    }
                    placeholder="org_123456"
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                  />
                  <p className="mt-1 text-sm text-gray-500">
                    Unique identifier for your organization
                  </p>
                </div>

                {/* Compliance Level Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-4">
                    Compliance Level *
                  </label>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {COMPLIANCE_LEVELS.map((level) => (
                      <button
                        key={level.value}
                        onClick={() =>
                          handleFieldChange('compliance_level', level.value)
                        }
                        className={`rounded-lg border-2 p-4 text-left transition ${
                          formData.compliance_level === level.value
                            ? 'border-blue-600 bg-blue-50'
                            : 'border-gray-200 bg-gray-50 hover:border-blue-300'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="font-medium text-gray-900">
                              {level.icon} {level.label}
                            </p>
                            <p className="mt-1 text-sm text-gray-600">
                              {level.description}
                            </p>
                          </div>
                          {formData.compliance_level === level.value && (
                            <CheckCircle2 className="h-5 w-5 text-blue-600 flex-shrink-0" />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Standard field rendering for other steps */}
            {currentStep !== 1 && (
              <div className="space-y-6">
                {step.fields.map((field) => (
                  <div key={field.fieldName}>
                    {field.fieldType === 'checkbox' && (
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            formData[field.fieldName as keyof FormData] === true
                          }
                          onChange={(e) =>
                            handleFieldChange(field.fieldName, e.target.checked)
                          }
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                        />
                        <div>
                          <p className="font-medium text-gray-900">
                            {field.label}
                            {field.required && (
                              <span className="text-red-500">*</span>
                            )}
                          </p>
                          {field.helpText && (
                            <p className="mt-1 text-sm text-gray-600">
                              {field.helpText}
                            </p>
                          )}
                        </div>
                      </label>
                    )}

                    {field.fieldType === 'select' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-900 mb-2">
                          {field.label}
                          {field.required && (
                            <span className="text-red-500">*</span>
                          )}
                        </label>
                        <select
                          value={
                            String(formData[field.fieldName as keyof FormData] || '')
                          }
                          onChange={(e) =>
                            handleFieldChange(field.fieldName, e.target.value)
                          }
                          className="w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                        >
                          <option value="">Select an option...</option>
                          {field.options?.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {field.helpText && (
                          <p className="mt-1 text-sm text-gray-600">
                            {field.helpText}
                          </p>
                        )}
                      </div>
                    )}

                    {(field.fieldType === 'text' ||
                      field.fieldType === 'password') && (
                      <div>
                        <label className="block text-sm font-medium text-gray-900 mb-2">
                          {field.label}
                          {field.required && (
                            <span className="text-red-500">*</span>
                          )}
                        </label>
                        <div className="relative">
                          <input
                            type={
                              field.fieldType === 'password' &&
                              !showPassword
                                ? 'password'
                                : 'text'
                            }
                            value={
                              String(formData[field.fieldName as keyof FormData] || '')
                            }
                            onChange={(e) =>
                              handleFieldChange(field.fieldName, e.target.value)
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-lg border border-gray-300 px-4 py-2 pr-10 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                          {field.fieldType === 'password' && (
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                        {field.helpText && (
                          <p className="mt-1 text-sm text-gray-600">
                            {field.helpText}
                          </p>
                        )}
                        {field.sensitiveData && (
                          <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                            <Lock className="h-3 w-3" />
                            This data will be encrypted and never logged
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="flex gap-3 justify-between">
            <button
              onClick={handlePrevious}
              disabled={currentStep === 1}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            {currentStep < steps.length ? (
              <button
                onClick={handleNext}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2 font-medium text-white hover:bg-blue-700"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-6 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                {loading ? 'Saving...' : 'Complete Setup'}
                <CheckCircle2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ComplianceConfigWizard;
