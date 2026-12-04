'use client';

import React from 'react';
import { Leaf, Award, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface NonprofitItem {
  id: string;
  name: string;
  data: {
    category: string;
    impactScore: number;
    carbonOffsetTons: number;
    status: 'activo' | 'pendiente' | 'auditado';
  };
}

interface NonprofitTableProps {
  items?: NonprofitItem[];
  isLoading?: boolean;
}

function statusBadge(status: NonprofitItem['data']['status']) {
  switch (status) {
    case 'activo':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3 h-3" /> Activo
        </span>
      );
    case 'auditado':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <Award className="w-3 h-3" /> Auditado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <AlertTriangle className="w-3 h-3" /> Pendiente
        </span>
      );
  }
}

export function NonprofitTable({ items = [], isLoading = false }: NonprofitTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs font-medium uppercase tracking-wider">
            <th className="py-3 px-4">Programa</th>
            <th className="py-3 px-4">Categoría</th>
            <th className="py-3 px-4">Impacto</th>
            <th className="py-3 px-4">CO₂</th>
            <th className="py-3 px-4">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60 text-sm">
          {isLoading ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-zinc-500">
                Cargando programas...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-zinc-500">
                No hay programas disponibles
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="py-4 px-4 font-medium text-zinc-200">{item.name}</td>
                <td className="py-4 px-4 text-zinc-300">{item.data.category}</td>
                <td className="py-4 px-4">
                  <span className="text-emerald-400 font-medium">{item.data.impactScore}</span>
                  <span className="text-zinc-500 text-xs">/100</span>
                </td>
                <td className="py-4 px-4">
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <Leaf className="w-3.5 h-3.5 text-emerald-400" />
                    {item.data.carbonOffsetTons} t
                  </span>
                </td>
                <td className="py-4 px-4">{statusBadge(item.data.status)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
