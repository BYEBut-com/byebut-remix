'use client';

import React from 'react';
import { Trophy, Trash2 } from 'lucide-react';

interface SportItem {
  id: string;
  name: string;
  category: string;
  status: 'activo' | 'pausado' | 'finalizado';
  engagement: number;
  revenue: number;
  createdAt: string;
}

interface SportsTableProps {
  items?: SportItem[];
  onDelete?: (id: string) => void;
  isLoading?: boolean;
}

function statusBadge(status: SportItem['status']) {
  switch (status) {
    case 'activo':
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Activo
        </span>
      );
    case 'pausado':
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Pausado
        </span>
      );
    default:
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-700/50 text-zinc-400 border border-zinc-600/50">
          Finalizado
        </span>
      );
  }
}

export function SportsTable({ items = [], onDelete, isLoading = false }: SportsTableProps) {
  return (
    <div className="overflow-x-auto bg-zinc-900/40 border border-zinc-800 rounded-2xl">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs font-medium uppercase tracking-wider">
            <th className="py-3 px-4">Evento / Liga</th>
            <th className="py-3 px-4">Categoría</th>
            <th className="py-3 px-4">Estado</th>
            <th className="py-3 px-4">Engagement</th>
            <th className="py-3 px-4">Ingresos</th>
            <th className="py-3 px-4 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60 text-sm">
          {isLoading ? (
            <tr>
              <td colSpan={6} className="py-8 text-center text-zinc-500">
                Cargando eventos...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-8 text-center text-zinc-500">
                <Trophy className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
                No hay eventos registrados
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="py-4 px-4 font-medium text-zinc-200">{item.name}</td>
                <td className="py-4 px-4 text-zinc-300">{item.category}</td>
                <td className="py-4 px-4">{statusBadge(item.status)}</td>
                <td className="py-4 px-4 text-zinc-300">
                  {item.engagement.toLocaleString('es-AR')}
                </td>
                <td className="py-4 px-4 text-emerald-400 font-medium">
                  ${item.revenue.toLocaleString('es-AR')}
                </td>
                <td className="py-4 px-4 text-right">
                  {onDelete && (
                    <button
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
