'use client';

import React from 'react';

interface Column {
  key: string;
  label: string;
}

interface MarketingTableProps {
  items?: any[];
  columns?: Column[];
  loading?: boolean;
}

const DEFAULT_COLUMNS: Column[] = [
  { key: 'name', label: 'Campaña' },
  { key: 'channel', label: 'Canal' },
  { key: 'status', label: 'Estado' },
  { key: 'reach', label: 'Alcance' },
  { key: 'ctr', label: 'CTR' },
  { key: 'date', label: 'Fecha' },
];

export function MarketingTable({
  items = [],
  columns = DEFAULT_COLUMNS,
  loading = false,
}: MarketingTableProps) {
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
                Cargando campañas...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-zinc-500">
                No hay campañas disponibles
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
