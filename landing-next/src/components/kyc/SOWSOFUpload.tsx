'use client';

import { useState } from 'react';
import { Upload, FileText, AlertCircle, Check, DollarSign, TrendingUp, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KYCData } from './KYCFlow';

interface SOWSOFUploadProps {
  data: KYCData;
  onUpdate: (updates: Partial<KYCData>) => void;
}

export default function SOWSOFUpload({ data, onUpdate }: SOWSOFUploadProps) {
  const [uploadingSOF, setUploadingSOF] = useState(false);
  const [uploadingSOW, setUploadingSOW] = useState(false);
  const [showSOW, setShowSOW] = useState(false);

  const sofDocumentTypes = [
    { value: 'salary', label: 'Recibo de Sueldo' },
    { value: 'bank_statement', label: 'Estado de Cuenta Bancario' },
    { value: 'investment_account', label: 'Cuenta de Inversión' },
    { value: 'inheritance', label: 'Documentación de Herencia' },
    { value: 'gift', label: 'Carta de Regalo' },
    { value: 'sale_proceeds', label: 'Comprobante de Venta' },
    { value: 'other', label: 'Otro' },
  ];

  const sowDocumentTypes = [
    { value: 'tax_returns', label: 'Declaraciones de Impuestos' },
    { value: 'employment_contract', label: 'Contrato de Trabajo' },
    { value: 'business_financials', label: 'Estados Financieros de Negocio' },
    { value: 'investment_portfolio', label: 'Portafolio de Inversiones' },
    { value: 'property_deeds', label: 'Escrituras de Propiedad' },
    { value: 'other', label: 'Otro' },
  ];

  const handleFileUpload = async (
    type: 'sof' | 'sow',
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (type === 'sof') {
      setUploadingSOF(true);
    } else {
      setUploadingSOW(true);
    }

    try {
      // Simulate upload
      await new Promise((resolve) => setTimeout(resolve, 1500));

      if (type === 'sof') {
        onUpdate({
          sourceOfFunds: {
            documentType: data.sourceOfFunds?.documentType || 'salary',
            url: 'mock-url',
          },
        });
      } else {
        onUpdate({
          sourceOfWealth: {
            documentType: data.sourceOfWealth?.documentType || 'tax_returns',
            url: 'mock-url',
          },
        });
      }
    } catch (error) {
      console.error('Error uploading file:', error);
    } finally {
      setUploadingSOF(false);
      setUploadingSOW(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold mb-2">Origen de Fondos y Riqueza</h3>
        <p className="text-zinc-600 mb-4">
          Para cumplir con las regulaciones AML/CTF, necesitamos documentar el origen de tus fondos
          y riqueza. Esto ayuda a prevenir el lavado de dinero y financiamiento del terrorismo.
        </p>
      </div>

      {/* Source of Funds (SOF) */}
      <div className="bg-zinc-950 rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <DollarSign className="w-6 h-6 text-emerald-400" />
          <h4 className="text-lg font-semibold text-zinc-100">Origen de Fondos (SOF)</h4>
        </div>

        <p className="text-sm text-zinc-600 mb-4">
          Documenta el origen específico de los fondos que utilizarás para trading.
        </p>

        <div className="space-y-4">
          <div>
            <label
              className="block text-sm font-medium text-zinc-700 mb-2"
              htmlFor="fld-tipo-de-documento"
            >
              Tipo de Documento
            </label>
            <select
              id="fld-tipo-de-documento"
              value={data.sourceOfFunds?.documentType || 'salary'}
              onChange={(e) =>
                onUpdate({
                  sourceOfFunds: {
                    ...data.sourceOfFunds,
                    documentType: e.target.value,
                  },
                })
              }
              className="w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-emerald-500"
            >
              {sofDocumentTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="border-2 border-dashed border-zinc-300 rounded-lg p-6 text-center hover:border-emerald-500 transition-colors">
            {data.sourceOfFunds?.url ? (
              <div className="flex items-center justify-center gap-2 text-emerald-600">
                <Check className="w-5 h-5" />
                <span className="font-medium">Documento cargado</span>
              </div>
            ) : (
              <div className="space-y-3">
                <FileText className="w-12 h-12 text-zinc-400 mx-auto" />
                <p className="text-zinc-100 font-medium">
                  {uploadingSOF ? 'Subiendo documento...' : 'Sube tu documento SOF'}
                </p>
                <Button
                  variant="outline"
                  onClick={() => document.getElementById('sof-upload')?.click()}
                  disabled={uploadingSOF}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  {uploadingSOF ? 'Subiendo...' : 'Seleccionar Archivo'}
                </Button>
                <input
                  id="sof-upload"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleFileUpload('sof', e)}
                  className="hidden"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Source of Wealth (SOW) - Toggle */}
      <div className="bg-zinc-950 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-400" />
            <h4 className="text-lg font-semibold text-zinc-100">Origen de Riqueza (SOW)</h4>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowSOW(!showSOW)}>
            {showSOW ? 'Ocultar' : 'Mostrar'}
          </Button>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4 flex gap-3">
          <Info className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-900">¿Cuándo requerir SOW?</p>
            <p className="text-sm text-blue-700 mt-1">
              El origen de riqueza es obligatorio para transacciones mayores a $50,000 USD.
              Documenta la acumulación de riqueza a lo largo del tiempo.
            </p>
          </div>
        </div>

        {showSOW && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600">
              Documenta cómo acumulaste tu riqueza a lo largo del tiempo (historial financiero).
            </p>

            <div>
              <label
                className="block text-sm font-medium text-zinc-700 mb-2"
                htmlFor="fld-tipo-de-documento-2"
              >
                Tipo de Documento
              </label>
              <select
                id="fld-tipo-de-documento-2"
                value={data.sourceOfWealth?.documentType || 'tax_returns'}
                onChange={(e) =>
                  onUpdate({
                    sourceOfWealth: {
                      ...data.sourceOfWealth,
                      documentType: e.target.value,
                    },
                  })
                }
                className="w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-emerald-500"
              >
                {sowDocumentTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-2 border-dashed border-zinc-300 rounded-lg p-6 text-center hover:border-emerald-500 transition-colors">
              {data.sourceOfWealth?.url ? (
                <div className="flex items-center justify-center gap-2 text-emerald-600">
                  <Check className="w-5 h-5" />
                  <span className="font-medium">Documento cargado</span>
                </div>
              ) : (
                <div className="space-y-3">
                  <FileText className="w-12 h-12 text-zinc-400 mx-auto" />
                  <p className="text-zinc-100 font-medium">
                    {uploadingSOW ? 'Subiendo documento...' : 'Sube tu documento SOW'}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => document.getElementById('sow-upload')?.click()}
                    disabled={uploadingSOW}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    {uploadingSOW ? 'Subiendo...' : 'Seleccionar Archivo'}
                  </Button>
                  <input
                    id="sow-upload"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleFileUpload('sow', e)}
                    className="hidden"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Requirements */}
      <div className="bg-zinc-950 rounded-lg p-4">
        <h4 className="font-medium text-zinc-100 mb-3 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-zinc-600" />
          Requisitos de Documentación
        </h4>
        <ul className="text-sm text-zinc-600 space-y-2">
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Documentos recientes (máx. 6 meses de antigüedad)</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Nombre y datos visibles coincidentes con tu identidad</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Formato: JPG, PNG o PDF (máx. 10MB)</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Documentos oficiales o emitidos por instituciones reconocidas</span>
          </li>
        </ul>
      </div>

      {/* Privacy Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
        <AlertCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-900">Protección de Datos Financieros</p>
          <p className="text-sm text-blue-700 mt-1">
            Tu información financiera se trata con la máxima confidencialidad y seguridad. Solo se
            utiliza para fines de cumplimiento regulatorio AML/CTF y nunca se comparte con terceros
            sin tu consentimiento explícito.
          </p>
        </div>
      </div>
    </div>
  );
}
