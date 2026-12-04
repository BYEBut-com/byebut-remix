'use client';

import React, { useMemo } from 'react';
import { FileText, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

interface LegalTableProps {
  searchQuery?: string;
}

interface LegalCase {
  id: string;
  title: string;
  type: string;
  status: 'activo' | 'en_revision' | 'cerrado' | 'archivado';
  factCheckScore: number;
  updatedAt: string;
}

const SAMPLE_CASES: LegalCase[] = [
  {
    id: 'CAS-1042',
    title: 'Contrato de licencia SaaS - TechCorp',
    type: 'Comercial',
    status: 'en_revision',
    factCheckScore: 96,
    updatedAt: 'Hace 2 horas',
  },
  {
    id: 'CAS-1041',
    title: 'Demanda laboral - Rodríguez c/ Industrias SA',
    type: 'Laboral',
    status: 'activo',
    factCheckScore: 88,
    updatedAt: 'Hace 5 horas',
  },
  {
    id: 'CAS-1040',
    title: 'Fusión y adquisición - Grupo Andino',
    type: 'Corporativo',
    status: 'cerrado',
    factCheckScore: 99,
    updatedAt: 'Ayer',
  },
  {
    id: 'CAS-1039',
    title: 'Compliance GDPR - Plataforma de datos',
    type: 'Privacidad',
    status: 'activo',
    factCheckScore: 91,
    updatedAt: 'Ayer',
  },
  {
    id: 'CAS-1038',
    title: 'Arbitraje comercial - Logística Sur',
    type: 'Arbitraje',
    status: 'archivado',
    factCheckScore: 85,
    updatedAt: 'Hace 3 días',
  },
];

function statusBadge(status: LegalCase['status']) {
  switch (status) {
    case 'activo':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <Clock className="w-3 h-3" /> Activo
        </span>
      );
    case 'en_revision':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <AlertTriangle className="w-3 h-3" /> En revisión
        </span>
      );
    case 'cerrado':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3 h-3" /> Cerrado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-700/50 text-zinc-400 border border-zinc-600/50">
          Archivado
        </span>
      );
  }
}

export function LegalTable({ searchQuery = '' }: LegalTableProps) {
  const items = useMemo(() => {
    if (!searchQuery) return SAMPLE_CASES;
    const q = searchQuery.toLowerCase();
    return SAMPLE_CASES.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs font-medium uppercase tracking-wider">
            <th className="py-3 px-4">Caso</th>
            <th className="py-3 px-4">Tipo</th>
            <th className="py-3 px-4">Estado</th>
            <th className="py-3 px-4">FactCheck</th>
            <th className="py-3 px-4 text-right">Actualización</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60 text-sm">
          {items.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-zinc-500">
                No se encontraron casos
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="py-4 px-4">
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                    <div>
                      <div className="font-medium text-zinc-200">{item.title}</div>
                      <div className="text-xs text-zinc-500 font-mono">{item.id}</div>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-4 text-zinc-300">{item.type}</td>
                <td className="py-4 px-4">{statusBadge(item.status)}</td>
                <td className="py-4 px-4">
                  <span
                    className={`text-sm font-medium ${item.factCheckScore >= 95 ? 'text-emerald-400' : item.factCheckScore >= 85 ? 'text-emerald-400' : 'text-rose-400'}`}
                  >
                    {item.factCheckScore}%
                  </span>
                </td>
                <td className="py-4 px-4 text-right text-zinc-400 text-xs">{item.updatedAt}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
