'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { authenticatedFetch } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { Download, CheckCircle, Loader2 } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import { ESGReportDocument } from '@/components/esg/ESGReportDocument';
import type { ESGReportData } from '@/components/esg/ESGReportDocument';
import { DuoAuditBadge } from '@/components/duo/DuoAuditBadge';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

interface EsgCertificate {
  id: string;
  co2_claimed_g: number;
  co2_claimed_kg: number;
  region: string;
  period: string;
  merkle_proof: string;
  issued_date: string;
  valid_until: string;
  data_sources?: Record<string, unknown>;
  records_sampled?: number;
}

export default function EsgCertificatesPage() {
  const { session, isAuthenticated } = useAuthStore();
  const { toast } = useToast();

  const [isMounted, setIsMounted] = useState(false);
  const [certificates, setCertificates] = useState<EsgCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingPeriod, setClaimingPeriod] = useState<string | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);

  const handleDownloadPdf = async (cert: EsgCertificate) => {
    try {
      setDownloadingCertId(cert.id);
      toast({
        title: 'Generando PDF',
        description: `Preparando certificado ${cert.period}...`,
      });

      // Solo datos que el certificado realmente contiene. Las equivalencias
      // (kWh, árboles, USD) NO se miden en el certificado → null = "—" en el PDF.
      const reportData: ESGReportData = {
        companyName: session?.user?.email?.split('@')[0] || 'ByeBut Verified Organization',
        reportPeriod: cert.period,
        generatedAt: cert.issued_date,
        totalCO2AvoidedKg: cert.co2_claimed_kg,
        totalEnergySavedKWh: null,
        equivalentTreesPlanted: null,
        totalMiners: cert.records_sampled ?? null,
        totalYieldEarnedUSD: null,
        miners: [
          {
            tokenId: cert.id.slice(0, 8),
            name: `Carbon Ledger - ${cert.period}`,
            rarity: null,
            co2Kg: cert.co2_claimed_kg,
            dailyYieldUSD: null,
            totalEarnedUSD: null,
            certificationLevel: null,
            status: 'certified',
          },
        ],
        reportHash: cert.merkle_proof ? cert.merkle_proof.slice(0, 64) : null,
        merkleProof: cert.merkle_proof || undefined,
        certificateId: cert.id,
        verificationUrl: `/api/v1/esg/certificates/${cert.id}/audit`,
      };

      const doc = <ESGReportDocument data={reportData} />;
      const blob = await pdf(doc).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ByeBut-ESG-Certificate-${cert.period}-${cert.id.slice(0, 8)}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: 'Descarga completa',
        description: `Certificado ${cert.period} descargado con éxito`,
      });
    } catch (err) {
      console.error('Error generating PDF:', err);
      toast({
        title: 'Error al exportar PDF',
        description: 'No se pudo compilar el documento del certificado',
        variant: 'destructive',
      });
    } finally {
      setDownloadingCertId(null);
    }
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted && isAuthenticated && session?.access_token) {
      fetchCertificates();
    }
  }, [isMounted, isAuthenticated, session?.access_token]);

  const fetchCertificates = async () => {
    if (!session?.access_token) return;

    try {
      const response = await authenticatedFetch('/api/v1/esg/certificates');

      if (response.ok) {
        const data = await response.json();
        setCertificates(data.certificates || []);
      } else {
        console.error('Failed to fetch certificates:', response.statusText);
      }
    } catch (error) {
      console.error('Error fetching certificates:', error);
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los certificados ESG',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleClaimCertificate = async (period: string, region: string = 'global') => {
    if (!session?.access_token) return;

    setClaimingPeriod(period);

    try {
      const response = await authenticatedFetch('/api/v1/esg/certificate-claim', {
        method: 'POST',
        body: JSON.stringify({
          period,
          region,
        }),
      });

      if (response.ok) {
        const cert = await response.json();
        toast({
          title: 'Certificado generado',
          description: `Certificado ESG emitido: ${cert.co2_claimed_kg.toFixed(2)}kg CO2 ahorrados`,
        });
        fetchCertificates(); // Refresh list
      } else {
        const error = await response.json();
        toast({
          title: 'Error',
          description: error.message || 'No se pudo generar el certificado',
          variant: 'destructive',
        });
      }
    } catch (error) {
      console.error('Error claiming certificate:', error);
      toast({
        title: 'Error',
        description: 'Error al generar certificado ESG',
        variant: 'destructive',
      });
    } finally {
      setClaimingPeriod(null);
    }
  };

  if (!isMounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-slate-400 mt-4">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para ver certificados ESG</p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-white">Certificados ESG</h1>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
            Sector: ESG
          </span>
        </div>
        <p className="text-slate-400 mt-2">
          Tus certificados de ahorros de carbono verificados con Merkle proof
        </p>
      </div>

      {/* Quick claim section */}
      <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
        <h2 className="text-lg font-semibold mb-4">Generar nuevo certificado</h2>
        <div className="flex gap-4 flex-wrap">
          <button
            onClick={() => handleClaimCertificate('2024-Q3')}
            disabled={claimingPeriod === '2024-Q3'}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 text-white disabled:text-slate-400 rounded-lg transition-colors"
          >
            {claimingPeriod === '2024-Q3' ? 'Generando...' : 'Q3 2024'}
          </button>
          <button
            onClick={() => handleClaimCertificate('2024-09')}
            disabled={claimingPeriod === '2024-09'}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 text-white disabled:text-slate-400 rounded-lg transition-colors"
          >
            {claimingPeriod === '2024-09' ? 'Generando...' : 'Septiembre 2024'}
          </button>
          <button
            onClick={() => handleClaimCertificate('2024')}
            disabled={claimingPeriod === '2024'}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 text-white disabled:text-slate-400 rounded-lg transition-colors"
          >
            {claimingPeriod === '2024' ? 'Generando...' : 'Año 2024'}
          </button>
        </div>
      </div>

      {/* Certificates list */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Mis certificados ({certificates.length})</h2>

        {loading ? (
          <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-8 text-center text-slate-400">
            Cargando certificados...
          </div>
        ) : certificates.length === 0 ? (
          <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-8 text-center text-slate-400">
            No hay certificados ESG aún. Genera uno para comenzar.
          </div>
        ) : (
          certificates.map((cert) => (
            <div
              key={cert.id}
              className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-lg font-semibold">Período: {cert.period}</h3>
                  </div>
                  <p className="text-slate-400">
                    Región: <span className="font-medium">{cert.region}</span>
                  </p>
                </div>
                <button
                  onClick={() => handleDownloadPdf(cert)}
                  aria-label={`Descargar certificado PDF del período ${cert.period}`}
                  disabled={downloadingCertId === cert.id}
                  className="flex items-center gap-2 px-3 py-2 text-sm bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/30 rounded transition-colors disabled:opacity-50"
                >
                  {downloadingCertId === cert.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {downloadingCertId === cert.id ? 'Generando...' : 'Descargar PDF'}
                </button>
              </div>

              {/* CO2 metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div className="bg-emerald-500/10 rounded p-3">
                  <p className="text-sm text-slate-400">CO2 Ahorrado</p>
                  <p className="text-2xl font-bold text-emerald-400">
                    {cert.co2_claimed_kg.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-500">kilogramos</p>
                </div>
                <div className="bg-blue-500/10 rounded p-3">
                  <p className="text-sm text-slate-400">Registros incluidos</p>
                  <p className="text-2xl font-bold text-blue-400">{cert.records_sampled || 0}</p>
                  <p className="text-xs text-slate-500">eventos</p>
                </div>
              </div>

              {/* Merkle proof section */}
              <div className="bg-[#0B0F19] rounded p-3 mb-3">
                <p className="text-xs font-medium text-slate-400 mb-1">
                  Merkle Proof (verificable)
                </p>
                <p className="text-xs font-mono text-slate-300 break-all">{cert.merkle_proof}</p>
              </div>

              {/* Dates and sources */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-slate-400">Emitido:</p>
                  <p className="font-medium">
                    {new Date(cert.issued_date).toLocaleDateString('es-UY')}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Válido hasta:</p>
                  <p className="font-medium">
                    {new Date(cert.valid_until).toLocaleDateString('es-UY')}
                  </p>
                </div>
              </div>

              {/* Data sources if available */}
              {cert.data_sources &&
                typeof cert.data_sources === 'object' &&
                Object.keys(cert.data_sources).length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/[0.08] text-xs text-slate-400">
                    <p className="font-medium mb-1">Fuentes de datos:</p>
                    <p className="text-slate-400">
                      {Object.entries(cert.data_sources)
                        .map(([key, val]) => `${key}: ${val}`)
                        .join(' • ')}
                    </p>
                  </div>
                )}
            </div>
          ))
        )}
      </div>

      {/* Info section */}
      <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-6">
        <h3 className="font-semibold text-blue-300 mb-2">Acerca de certificados ESG</h3>
        <ul className="text-sm text-blue-200/80 space-y-1">
          <li>✓ Certificados basados en IPCC 2023 AR6 Synthesis Report</li>
          <li>✓ Incluye intensidad de carbono regional (grid eléctrico)</li>
          <li>✓ Merkle proof para verificación de auditoría</li>
          <li>✓ Exportables en PDF para reportes corporativos</li>
          <li>✓ Válidos por 1 año desde emisión</li>
        </ul>
        <div className="mt-4">
          <DuoAuditBadge
            taskId="esg-certificates-audit"
            taskType="duo_facts"
            label="Auditar certificados con Dúo"
          />
        </div>
      </div>

      <div className="px-6 pb-6">
        <ComplianceDisclaimer
          vertical="Certificados ESG"
          note="Los certificados son documentos de la plataforma basados en datos declarados; no equivalen a una certificación de un organismo acreditado."
        />
      </div>
    </div>
  );
}
