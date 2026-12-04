'use client';

import React from 'react';

interface Column {
  key: string;
  label: string;
}
interface SalesTableProps {
  items?: any[];
  columns?: Column[];
  loading?: boolean;
}

const DEFAULT_COLUMNS: Column[] = [
  { key: 'name', label: 'Oportunidad' },
  { key: 'stage', label: 'Etapa' },
  { key: 'owner', label: 'Vendedor' },
  { key: 'amount', label: 'Monto' },
  { key: 'probability', label: 'Prob.' },
  { key: 'closeDate', label: 'Cierre' },
];

export function SalesTable({
  items = [],
  columns = DEFAULT_COLUMNS,
  loading = false,
}: SalesTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-400 text-xs font-medium uppercase tracking-wider">
            {columns.map((col) => (
              <th key={col.key} className="py-3 px-4">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60 text-sm">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-zinc-500">
                Cargando datos...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-zinc-500">
                No hay datos disponibles
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id || idx} className="hover:bg-zinc-800/30 transition-colors">
                {columns.map((col) => (
                  <td key={col.key} className="py-4 px-4 text-zinc-300">
                    {item[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
