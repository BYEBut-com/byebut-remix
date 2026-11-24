'use client';

/**
 * ESGReportButton — Botón "Descargar Certificado ESG"
 *
 * Genera el PDF al vuelo con datos reales y lo descarga via PDFDownloadLink.
 * Usa un hash SHA-256 simple del contenido del reporte como firma.
 */

import { useState } from 'react';
import { PDFDownloadLink } from '@react-pdf/renderer';
import { FileDown, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ESGReportDocument } from './ESGReportDocument';
import type { ESGReportData, ESGMinerData } from './ESGReportDocument';

interface ESGReportButtonProps {
  /** Datos de la empresa/organización */
  companyName?: string;
  /** Miners del usuario para incluir en el reporte */
  miners?: ESGMinerData[];
  /** Métricas totales */
  totalCO2AvoidedKg?: number;
  totalEnergySavedKWh?: number;
  totalYieldEarnedUSD?: number;
  /** Clase CSS adicional */
  className?: string;
  /** Período del reporte */
  period?: 'monthly' | 'quarterly' | 'annual';
}

/** Genera un hash simple del contenido del reporte (no criptográfico, solo identificador) */
async function generateReportHash(data: Partial<ESGReportData>): Promise<string> {
  const content = JSON.stringify({
    company: data.companyName,
    period: data.reportPeriod,
    co2: data.totalCO2AvoidedKg,
    miners: data.totalMiners,
    generated: data.generatedAt,
  });

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback determinístico si crypto no está disponible
  return `byebut-${Date.now()}-${crypto.randomUUID().replace(/-/g, '')}`;
}

function getPeriodLabel(period: 'monthly' | 'quarterly' | 'annual'): string {
  const now = new Date();
  switch (period) {
    case 'monthly': {
      const monthName = now.toLocaleString('es-UY', { month: 'long', year: 'numeric' });
      return monthName.charAt(0).toUpperCase() + monthName.slice(1);
    }
    case 'quarterly': {
      const q = Math.ceil((now.getMonth() + 1) / 3);
      return `Q${q} ${now.getFullYear()}`;
    }
    case 'annual':
      return `Año ${now.getFullYear()}`;
  }
}

export function ESGReportButton({
  companyName = 'Mi Organización',
  miners = [],
  totalCO2AvoidedKg,
  totalEnergySavedKWh,
  totalYieldEarnedUSD,
  className = '',
  period = 'monthly',
}: ESGReportButtonProps) {
  const [reportData, setReportData] = useState<ESGReportData | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);

  const hasData = miners.length > 0 || typeof totalCO2AvoidedKg === 'number';

  const totalCO2 = totalCO2AvoidedKg ?? miners.reduce((sum, m) => sum + m.co2Kg, 0);
  const totalEnergy = totalEnergySavedKWh ?? null;
  const totalYield =
    totalYieldEarnedUSD ??
    (miners.some((m) => m.totalEarnedUSD !== null)
      ? miners.reduce((sum, m) => sum + (m.totalEarnedUSD ?? 0), 0)
      : null);

  const prepareReport = async () => {
    setIsPreparing(true);
    try {
      const now = new Date();
      const generatedAt = now.toLocaleString('es-UY', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const draft: Partial<ESGReportData> = {
        companyName,
        reportPeriod: getPeriodLabel(period),
        generatedAt,
        totalCO2AvoidedKg: totalCO2,
        totalMiners: miners.length,
      };

      const reportHash = await generateReportHash(draft);

      setReportData({
        companyName,
        reportPeriod: getPeriodLabel(period),
        generatedAt,
        totalCO2AvoidedKg: totalCO2,
        totalEnergySavedKWh: totalEnergy,
        equivalentTreesPlanted: null,
        totalMiners: miners.length > 0 ? miners.length : null,
        totalYieldEarnedUSD: totalYield,
        miners,
        reportHash: reportHash.slice(0, 64),
        verificationUrl: `https://byebut.com/verify/${reportHash.slice(0, 16)}`,
      });
    } finally {
      setIsPreparing(false);
    }
  };

  const fileName = `ByeBut-ESG-${companyName.replace(/\s+/g, '-')}-${getPeriodLabel(period).replace(/\s+/g, '-')}.pdf`;

  // Sin datos reales no se genera un certificado con ceros.
  if (!hasData) {
    return (
      <button
        className={`esg-btn esg-btn--default ${className}`}
        disabled
        id="esg-report-no-data-btn"
        title="No hay datos de impacto para reportar"
      >
        <FileDown size={16} />
        <span>Sin datos para reportar</span>
      </button>
    );
  }

  // Estado: listo para descargar
  if (reportData) {
    return (
      <PDFDownloadLink document={<ESGReportDocument data={reportData} />} fileName={fileName}>
        {({ loading, error }) => {
          if (error) {
            return (
              <button
                className={`esg-btn esg-btn--error ${className}`}
                onClick={() => setReportData(null)}
                id="esg-report-error-btn"
              >
                <AlertTriangle size={16} />
                <span>Error — Reintentar</span>
              </button>
            );
          }
          if (loading) {
            return (
              <button
                className={`esg-btn esg-btn--loading ${className}`}
                disabled
                id="esg-report-generating-btn"
              >
                <Loader2 size={16} className="esg-spin" />
                <span>Generando PDF...</span>
              </button>
            );
          }
          return (
            <button className={`esg-btn esg-btn--ready ${className}`} id="esg-report-download-btn">
              <FileDown size={16} />
              <span>Descargar Certificado ESG</span>
            </button>
          );
        }}
      </PDFDownloadLink>
    );
  }

  // Estado: preparando datos
  if (isPreparing) {
    return (
      <button
        className={`esg-btn esg-btn--loading ${className}`}
        disabled
        id="esg-report-preparing-btn"
      >
        <Loader2 size={16} className="esg-spin" />
        <span>Preparando reporte...</span>
      </button>
    );
  }

  // Estado inicial
  return (
    <button
      className={`esg-btn esg-btn--default ${className}`}
      onClick={prepareReport}
      id="esg-report-generate-btn"
    >
      <FileDown size={16} />
      <span>Generar Certificado ESG</span>
    </button>
  );
}
