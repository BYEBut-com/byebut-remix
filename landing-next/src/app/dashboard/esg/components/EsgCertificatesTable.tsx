'use client';

import { FileCheck2, Clock, Globe, Hash } from 'lucide-react';
import type { EsgCertificate } from '../hooks/useEsgData';

interface EsgCertificatesTableProps {
  certificates: EsgCertificate[];
}

function CertificateRow({ cert }: { cert: EsgCertificate }) {
  const issued = new Date(cert.issued_date).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const co2Kg = cert.co2_claimed_g ? (cert.co2_claimed_g / 1000).toFixed(2) : cert.co2_claimed_kg;

  return (
    <tr className="border-b border-white/[0.08] hover:bg-white/[0.04] transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          <code className="text-xs font-mono text-slate-400 truncate max-w-[140px]">
            {cert.id.slice(0, 20)}…
          </code>
        </div>
      </td>
      <td className="py-3 px-4">
        <span className="font-semibold text-emerald-700 text-sm">{co2Kg} kg</span>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Globe className="w-3.5 h-3.5" />
          {cert.region} · {cert.period}
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="w-3.5 h-3.5" />
          {issued}
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Hash className="w-3.5 h-3.5" />
          <code className="font-mono">{cert.merkle_proof.slice(0, 12)}…</code>
        </div>
      </td>
    </tr>
  );
}

export default function EsgCertificatesTable({ certificates }: EsgCertificatesTableProps) {
  if (certificates.length === 0) {
    return (
      <div
        className="rounded-2xl p-8 text-center"
        style={{
          background: 'rgba(255,255,255,0.85)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.7)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
        }}
      >
        <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-500">Sin certificados generados aún</p>
        <p className="text-xs text-slate-400 mt-1">
          Generá tu primer certificado ESG desde la sección de CO₂.
        </p>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.7)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}
    >
      <div className="px-6 py-4 border-b border-white/[0.08]">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-700">Mis Certificados ESG</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Con Merkle proof auditable (IPCC 2023 AR6)
            </p>
          </div>
          <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-full">
            {certificates.length} certificado{certificates.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs font-semibold uppercase tracking-wider text-slate-400 border-b border-white/[0.08]">
              <th className="py-3 px-4">Certificado ID</th>
              <th className="py-3 px-4">CO₂ Reclamado</th>
              <th className="py-3 px-4">Región · Período</th>
              <th className="py-3 px-4">Emitido</th>
              <th className="py-3 px-4">Merkle Proof</th>
            </tr>
          </thead>
          <tbody>
            {certificates.map((cert) => (
              <CertificateRow key={cert.id} cert={cert} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
