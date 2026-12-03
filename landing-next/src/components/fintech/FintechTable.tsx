'use client';

import React from 'react';

interface Column {
  key: string;
  label: string;
}

interface FintechTableProps {
  items?: any[];
  columns?: Column[];
  loading?: boolean;
}

const DEFAULT_COLUMNS: Column[] = [
  { key: 'id', label: 'ID' },
  { key: 'name', label: 'Nombre' },
  { key: 'category', label: 'Categoría' },
  { key: 'amount', label: 'Monto' },
  { key: 'status', label: 'Estado' },
  { key: 'date', label: 'Fecha' },
];

export function FintechTable({ items = [], columns = DEFAULT_COLUMNS, loading = false }: FintechTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider">
            {columns.map((col) => (
              <th key={col.key} className="py-3 px-4">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60 text-sm">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-slate-500">
                Cargando datos financieros...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-slate-500">
                No hay datos disponibles
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id || idx} className="hover:bg-slate-800/30 transition-colors">
                {columns.map((col) => {
                  const value = item[col.key];
                  const display =
                    col.key === 'amount' && typeof value === 'number'
                      ? `$${value.toLocaleString()}`
                      : value;
                  return (
                    <td key={col.key} className="py-4 px-4 text-slate-300">
                      {display}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
