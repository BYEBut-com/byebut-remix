'use client';

import React from 'react';
import { DollarSign, RefreshCw } from 'lucide-react';

interface RevenueItem {
  id: string;
  name: string;
  plan: string;
  amount: number;
  status: 'active' | 'past_due' | 'canceled' | 'trialing';
  billingCycle: string;
}

interface RevenueTableProps {
  items?: RevenueItem[];
  limit?: number;
  isLoading?: boolean;
}

const SAMPLE_ITEMS: RevenueItem[] = [
  {
    id: 'sub-001',
    name: 'Acme Corp',
    plan: 'Enterprise',
    amount: 29900,
    status: 'active',
    billingCycle: 'Mensual',
  },
  {
    id: 'sub-002',
    name: 'StartupXYZ',
    plan: 'Pro',
    amount: 9900,
    status: 'active',
    billingCycle: 'Anual',
  },
  {
    id: 'sub-003',
    name: 'RetailMax',
    plan: 'Starter',
    amount: 2900,
    status: 'active',
    billingCycle: 'Mensual',
  },
  {
    id: 'sub-004',
    name: 'HealthFirst',
    plan: 'Enterprise',
    amount: 29900,
    status: 'active',
    billingCycle: 'Anual',
  },
  {
    id: 'sub-005',
    name: 'EduPlatform',
    plan: 'Pro',
    amount: 9900,
    status: 'trialing',
    billingCycle: 'Mensual',
  },
  {
    id: 'sub-006',
    name: 'LogiTrans',
    plan: 'Starter',
    amount: 2900,
    status: 'past_due',
    billingCycle: 'Mensual',
  },
];

function statusBadge(status: RevenueItem['status']) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Activo
        </span>
      );
    case 'trialing':
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
          Trial
        </span>
      );
    case 'past_due':
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
          Pago pendiente
        </span>
      );
    default:
      return (
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-slate-700/50 text-slate-400 border border-slate-600/50">
          Cancelado
        </span>
      );
  }
}

export function RevenueTable({ items, limit, isLoading = false }: RevenueTableProps) {
  const data = items ?? SAMPLE_ITEMS;
  const shown = limit ? data.slice(0, limit) : data;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider">
            <th className="py-3 px-4">Suscripción</th>
            <th className="py-3 px-4">Plan</th>
            <th className="py-3 px-4">Monto</th>
            <th className="py-3 px-4">Ciclo</th>
            <th className="py-3 px-4">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60 text-sm">
          {isLoading ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-slate-500">
                <RefreshCw className="w-5 h-5 animate-spin inline mr-2" /> Cargando suscripciones...
              </td>
            </tr>
          ) : shown.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-slate-500">
                No hay suscripciones
              </td>
            </tr>
          ) : (
            shown.map((item) => (
              <tr key={item.id} className="hover:bg-slate-800/30 transition-colors">
                <td className="py-4 px-4 font-medium text-slate-200">{item.name}</td>
                <td className="py-4 px-4">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs font-medium">
                    {item.plan}
                  </span>
                </td>
                <td className="py-4 px-4">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <DollarSign className="w-3.5 h-3.5" />
                    {(item.amount / 100).toLocaleString('es-AR')}
                  </span>
                </td>
                <td className="py-4 px-4 text-slate-300">{item.billingCycle}</td>
                <td className="py-4 px-4">{statusBadge(item.status)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
