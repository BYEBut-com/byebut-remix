'use client';

import { useState, useRef } from 'react';
import { Upload, FileText, AlertCircle, Check, X, Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KYCData } from './KYCFlow';

interface DocumentUploadProps {
  data: KYCData;
  onUpdate: (updates: Partial<KYCData>) => void;
  documentType?: 'government_id' | 'proof_of_address';
}

export default function DocumentUpload({ data, onUpdate, documentType = 'government_id' }: DocumentUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isGovernmentId = documentType === 'government_id';

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);

    try {
      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewUrl(reader.result as string);
      };
      reader.readAsDataURL(file);

      // Simulate upload (in production, upload to backend/S3)
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Update data
      if (isGovernmentId) {
        onUpdate({
          governmentId: {
            ...data.governmentId,
            type: data.governmentId?.type || 'passport',
            frontUrl: previewUrl || 'mock-url',
          },
        });
      } else {
        onUpdate({
          proofOfAddress: {
            url: previewUrl || 'mock-url',
          },
        });
      }
    } catch (error) {
      console.error('Error uploading file:', error);
    } finally {
      setUploading(false);
    }
  };

  const handleCameraCapture = () => {
    // In production, this would open camera UI
    fileInputRef.current?.click();
  };

  const handleRemove = () => {
    setPreviewUrl('');
    if (isGovernmentId) {
      onUpdate({
        governmentId: {
          type: data.governmentId?.type || 'passport',
          frontUrl: undefined,
          backUrl: data.governmentId?.backUrl,
        },
      });
    } else {
      onUpdate({
        proofOfAddress: {
          url: undefined,
        },
      });
    }
  };

  const documentTypes = isGovernmentId
    ? [
        { value: 'passport', label: 'Pasaporte' },
        { value: 'national_id', label: 'Identificación Nacional' },
        { value: 'license', label: 'Licencia de Conducir' },
      ]
    : [
        { value: 'utility_bill', label: 'Factura de Servicios' },
        { value: 'bank_statement', label: 'Estado de Cuenta Bancario' },
        { value: 'government_letter', label: 'Carta Gobierno' },
      ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold mb-2">
          {isGovernmentId ? 'Identificación Gubernamental' : 'Comprobante de Domicilio'}
        </h3>
        <p className="text-slate-600 mb-4">
          {isGovernmentId
            ? 'Sube una foto clara de tu documento de identificación válido. Asegúrate que todos los datos sean legibles.'
            : 'Sube un comprobante de domicilio reciente (no más de 3 meses) con tu nombre y dirección completa.'}
        </p>
      </div>

      {/* Document Type Selector */}
      {isGovernmentId && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Tipo de Documento
          </label>
          <select
            value={data.governmentId?.type || 'passport'}
            onChange={(e) =>
              onUpdate({
                governmentId: {
                  ...data.governmentId,
                  type: e.target.value as 'passport' | 'national_id' | 'license',
                },
              })
            }
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {documentTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Upload Area */}
      <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-blue-400 transition-colors">
        {previewUrl ? (
          <div className="space-y-4">
            <div className="relative inline-block">
              <img
                src={previewUrl}
                alt="Preview"
                className="max-w-full h-auto max-h-64 rounded-lg"
              />
              <button
                onClick={handleRemove}
                className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 text-emerald-600">
              <Check className="w-5 h-5" />
              <span className="font-medium">Documento cargado</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-center">
              <FileText className="w-16 h-16 text-slate-400" />
            </div>
            <div>
              <p className="text-slate-900 font-medium mb-1">
                {uploading ? 'Subiendo documento...' : 'Arrastra tu documento aquí'}
              </p>
              <p className="text-sm text-slate-600">
                o haz clic para seleccionar un archivo
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <Upload className="w-4 h-4 mr-2" />
                {uploading ? 'Subiendo...' : 'Seleccionar Archivo'}
              </Button>
              <Button
                variant="outline"
                onClick={handleCameraCapture}
                disabled={uploading}
              >
                <Camera className="w-4 h-4 mr-2" />
                Tomar Foto
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
        )}
      </div>

      {/* Requirements */}
      <div className="bg-slate-50 rounded-lg p-4">
        <h4 className="font-medium text-slate-900 mb-3 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-slate-600" />
          Requisitos del Documento
        </h4>
        <ul className="text-sm text-slate-600 space-y-2">
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Formato: JPG, PNG o PDF (máx. 10MB)</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Documento sin cortes ni borrosidades</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Todos los datos deben ser legibles</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>
              {isGovernmentId
                ? 'Documento vigente (no vencido)'
                : 'Antigüedad máxima de 3 meses'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 mt-0.5">✓</span>
            <span>Buena iluminación y sin reflejos</span>
          </li>
        </ul>
      </div>

      {/* Privacy Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
        <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-blue-900">Privacidad y Seguridad</p>
          <p className="text-sm text-blue-700 mt-1">
            Tu documento se encripta y se almacena de forma segura. Solo utilizamos esta
            información para fines de verificación de identidad conforme a las regulaciones
            aplicables.
          </p>
        </div>
      </div>
    </div>
  );
}
