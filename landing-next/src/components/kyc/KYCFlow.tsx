'use client';

import { useState } from 'react';
import { Check, AlertCircle, Upload, Camera, FileText, Shield, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TierSelector from './TierSelector';
import DocumentUpload from './DocumentUpload';
import SelfieCapture from './SelfieCapture';
import SOWSOFUpload from './SOWSOFUpload';

export type KYCStatus = 'pending' | 'approved' | 'rejected' | 'in_review';
export type KYCTier = 1 | 2 | 3 | 4;

export interface KYCData {
  tier: KYCTier;
  status: KYCStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  governmentId?: {
    type: 'passport' | 'national_id' | 'license';
    frontUrl?: string;
    backUrl?: string;
  };
  selfie?: {
    url?: string;
    livenessVerified: boolean;
  };
  proofOfAddress?: {
    url?: string;
  };
  sourceOfFunds?: {
    documentType: string;
    url?: string;
  };
  sourceOfWealth?: {
    documentType: string;
    url?: string;
  };
  pepDeclaration?: boolean;
  businessDocuments?: {
    registrationUrl?: string;
    uboDocuments?: string[];
    legalOpinionUrl?: string;
  };
}

interface KYCFlowProps {
  currentTier?: KYCTier;
  onComplete?: (data: KYCData) => void;
}

export default function KYCFlow({ currentTier = 1, onComplete }: KYCFlowProps) {
  const [selectedTier, setSelectedTier] = useState<KYCTier>(currentTier);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [kycData, setKycData] = useState<KYCData>({
    tier: currentTier,
    status: 'pending',
    emailVerified: false,
    phoneVerified: false,
  });
  const [loading, setLoading] = useState(false);

  const steps = getStepsForTier(selectedTier);

  const handleTierSelect = (tier: KYCTier) => {
    setSelectedTier(tier);
    setCurrentStep(0);
    setKycData({
      ...kycData,
      tier,
    });
  };

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleSubmit();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      // Submit to backend
      const apiUrl = process.env.NODE_ENV === 'production'
        ? `${process.env.NEXT_PUBLIC_API_URL || ''}/api/v1/kyc/tier${selectedTier}-submit`
        : 'http://localhost:3002/api/v1/kyc/tier' + selectedTier + '-submit';

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(kycData),
      });

      if (response.ok) {
        const result = await response.json();
        setKycData({
          ...kycData,
          status: result.status || 'in_review',
        });
        onComplete?.(kycData);
      }
    } catch (error) {
      console.error('Error submitting KYC:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateKYCData = (updates: Partial<KYCData>) => {
    setKycData({ ...kycData, ...updates });
  };

  const renderStep = () => {
    const step = steps[currentStep];

    switch (step.type) {
      case 'email_phone':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-semibold mb-4">Verificación de Contacto</h3>
              <p className="text-slate-600 mb-6">
                Necesitamos verificar tu email y teléfono para asegurar tu cuenta.
              </p>
            </div>

            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium">Email</span>
                  {kycData.emailVerified ? (
                    <Check className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-600" />
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  {kycData.emailVerified
                    ? 'Email verificado'
                    : 'Te enviaremos un código de verificación'}
                </p>
                {!kycData.emailVerified && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => updateKYCData({ emailVerified: true })}
                  >
                    Verificar Email
                  </Button>
                )}
              </div>

              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium">Teléfono</span>
                  {kycData.phoneVerified ? (
                    <Check className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-600" />
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  {kycData.phoneVerified
                    ? 'Teléfono verificado'
                    : 'Te enviaremos un SMS con código de verificación'}
                </p>
                {!kycData.phoneVerified && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => updateKYCData({ phoneVerified: true })}
                  >
                    Verificar Teléfono
                  </Button>
                )}
              </div>
            </div>
          </div>
        );

      case 'document_upload':
        return (
          <DocumentUpload
            data={kycData}
            onUpdate={updateKYCData}
          />
        );

      case 'selfie':
        return (
          <SelfieCapture
            data={kycData}
            onUpdate={updateKYCData}
          />
        );

      case 'proof_of_address':
        return (
          <DocumentUpload
            data={kycData}
            onUpdate={updateKYCData}
            documentType="proof_of_address"
          />
        );

      case 'sow_sof':
        return (
          <SOWSOFUpload
            data={kycData}
            onUpdate={updateKYCData}
          />
        );

      case 'pep_declaration':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-semibold mb-4">Declaración PEP</h3>
              <p className="text-slate-600 mb-6">
                Las Personas Expuestas Políticamente (PEP) son individuos que ocupan
                cargos públicos importantes o tienen influencia política significativa.
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-900">¿Eres una PEP?</p>
                  <p className="text-sm text-amber-700 mt-1">
                    Esto incluye funcionarios gubernamentales, políticos, miembros de
                    familias de políticos, o asociados cercanos.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="pep"
                  value="no"
                  checked={!kycData.pepDeclaration}
                  onChange={(e) => updateKYCData({ pepDeclaration: e.target.value === 'yes' })}
                  className="w-4 h-4"
                />
                <span>No, no soy una Persona Expuesta Políticamente</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="pep"
                  value="yes"
                  checked={kycData.pepDeclaration === true}
                  onChange={(e) => updateKYCData({ pepDeclaration: e.target.value === 'yes' })}
                  className="w-4 h-4"
                />
                <span>Sí, soy una Persona Expuesta Políticamente</span>
              </label>
            </div>
          </div>
        );

      case 'business_documents':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-semibold mb-4">Documentos Corporativos</h3>
              <p className="text-slate-600 mb-6">
                Para cuentas institucionales, necesitamos documentación adicional de la empresa.
              </p>
            </div>

            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-5 h-5 text-slate-600" />
                  <span className="font-medium">Registro de Empresa</span>
                </div>
                <p className="text-sm text-slate-600 mb-3">
                  Certificado de incorporación o registro comercial
                </p>
                <Button variant="outline" size="sm">
                  <Upload className="w-4 h-4 mr-2" />
                  Subir Documento
                </Button>
              </div>

              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-5 h-5 text-slate-600" />
                  <span className="font-medium">Identificación UBO</span>
                </div>
                <p className="text-sm text-slate-600 mb-3">
                  Documentos de identificación de los beneficiarios finales (25%+)
                </p>
                <Button variant="outline" size="sm">
                  <Upload className="w-4 h-4 mr-2" />
                  Subir Documentos
                </Button>
              </div>

              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-5 h-5 text-slate-600" />
                  <span className="font-medium">Opinión Legal</span>
                </div>
                <p className="text-sm text-slate-600 mb-3">
                  Carta de opinión legal de un abogado autorizado
                </p>
                <Button variant="outline" size="sm">
                  <Upload className="w-4 h-4 mr-2" />
                  Subir Documento
                </Button>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const canProceed = () => {
    const step = steps[currentStep];

    switch (step.type) {
      case 'email_phone':
        return kycData.emailVerified && kycData.phoneVerified;
      case 'document_upload':
        return !!kycData.governmentId?.frontUrl;
      case 'selfie':
        return !!kycData.selfie?.url && kycData.selfie.livenessVerified;
      case 'proof_of_address':
        return !!kycData.proofOfAddress?.url;
      case 'sow_sof':
        return !!kycData.sourceOfFunds?.url;
      case 'pep_declaration':
        return kycData.pepDeclaration !== undefined;
      case 'business_documents':
        return true; // Placeholder
      default:
        return true;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Verificación KYC</h1>
          <p className="text-slate-600">
            Completa el proceso de verificación para desbloquear todas las funciones
          </p>
        </div>

        {/* Tier Selector */}
        <div className="mb-8">
          <TierSelector
            currentTier={selectedTier}
            onSelect={handleTierSelect}
          />
        </div>

        {/* Progress Tracker */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            {steps.map((step, index) => (
              <div
                key={index}
                className={`flex-1 flex items-center ${
                  index < steps.length - 1 ? 'relative' : ''
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    index < currentStep
                      ? 'bg-emerald-600 text-white'
                      : index === currentStep
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {index < currentStep ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`flex-1 h-1 mx-2 ${
                      index < currentStep ? 'bg-emerald-600' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-between text-sm text-slate-600">
            {steps.map((step, index) => (
              <span
                key={index}
                className={`flex-1 text-center ${
                  index === currentStep ? 'font-semibold text-blue-600' : ''
                }`}
              >
                {step.title}
              </span>
            ))}
          </div>
        </div>

        {/* Current Step */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          {renderStep()}
        </div>

        {/* Navigation */}
        <div className="flex justify-between">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={currentStep === 0}
          >
            Atrás
          </Button>
          <Button
            onClick={handleNext}
            disabled={!canProceed() || loading}
          >
            {loading ? 'Procesando...' : currentStep === steps.length - 1 ? 'Enviar Verificación' : 'Siguiente'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function getStepsForTier(tier: KYCTier) {
  const baseSteps = [
    { type: 'email_phone', title: 'Contacto' },
  ];

  const tier2Steps = [
    { type: 'document_upload', title: 'Identificación' },
    { type: 'selfie', title: 'Selfie' },
    { type: 'proof_of_address', title: 'Domicilio' },
  ];

  const tier3Steps = [
    { type: 'sow_sof', title: 'Origen de Fondos' },
    { type: 'pep_declaration', title: 'Declaración PEP' },
  ];

  const tier4Steps = [
    { type: 'business_documents', title: 'Documentos Corporativos' },
  ];

  switch (tier) {
    case 1:
      return baseSteps;
    case 2:
      return [...baseSteps, ...tier2Steps];
    case 3:
      return [...baseSteps, ...tier2Steps, ...tier3Steps];
    case 4:
      return [...baseSteps, ...tier2Steps, ...tier3Steps, ...tier4Steps];
    default:
      return baseSteps;
  }
}
