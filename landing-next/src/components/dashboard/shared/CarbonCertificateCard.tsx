'use client';

import { Award, Download, Share2 } from 'lucide-react';
import { CarbonCertificate } from '@/types/sector-shared';

interface CarbonCertificateCardProps {
  data: CarbonCertificate;
  title?: string;
  showActions?: boolean;
  onDownload?: () => void;
  onShare?: () => void;
  className?: string;
}

export function CarbonCertificateCard({
  data,
  title = 'Certificado de Carbono',
  showActions = true,
  onDownload,
  onShare,
  className = '',
}: CarbonCertificateCardProps) {
  if (data.eligible) {
    return (
      <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
          <Award className="w-5 h-5 mr-2" />
          {title}
        </h2>
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-green-700 mb-1">Certificado ID</div>
              <div className="text-lg font-semibold text-green-900">
                {data.certificateId || 'Generando...'}
              </div>
            </div>
            {showActions && (
              <div className="flex gap-2">
                <button
                  onClick={onDownload}
                  className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download PDF
                </button>
                <button
                  onClick={onShare}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 flex items-center gap-2"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
        <Award className="w-5 h-5 mr-2" />
        {title}
      </h2>
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
        <div className="text-sm text-gray-600">
          Aún no eres elegible para certificado. Necesitas 30 días de tracking continuo.
        </div>
      </div>
    </div>
  );
}
