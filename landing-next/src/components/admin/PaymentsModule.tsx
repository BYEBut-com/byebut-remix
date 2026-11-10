/**
 * Admin Dashboard - Payments Module
 *
 * Módulo de gestión de pagos de todos los usuarios
 * Conectado con backend de Mercado Pago existente
 */

'use client';

import { useState, useEffect } from 'react';
import {
  CreditCard,
  Search,
  Filter,
  RefreshCw,
  Download,
  Check,
  X,
  Clock,
  AlertTriangle,
  DollarSign,
  Calendar,
  User,
  ChevronRight,
} from 'lucide-react';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { supabase } from '@/lib/supabase';

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface Payment {
  id: string;
  date_created: string;
  date_approved: string;
  transaction_amount: number;
  currency_id: string;
  status: 'approved' | 'rejected' | 'pending' | 'in_process' | 'refunded';
  payment_method_id: string;
  payer_email: string;
  external_reference: string;
}

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'green' | 'red' | 'emerald';
}

interface StatusIconProps {
  status: 'approved' | 'rejected' | 'pending' | 'in_process' | 'refunded';
  className?: string;
}

export function PaymentsModule() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<Payment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const backendUrl = getBackendBaseUrl();

  useEffect(() => {
    loadPayments();
  }, [dateRange]);

  useEffect(() => {
    filterPayments();
  }, [payments, searchTerm, statusFilter]);

  const loadPayments = async () => {
    try {
      setIsLoading(true);

      const endDate = new Date();
      const startDate = new Date();

      if (dateRange === '7d') {
        startDate.setDate(endDate.getDate() - 7);
      } else if (dateRange === '30d') {
        startDate.setDate(endDate.getDate() - 30);
      } else if (dateRange === '90d') {
        startDate.setDate(endDate.getDate() - 90);
      }

      const response = await fetch(
        `${backendUrl}/api/payments/search?beginDate=${startDate.toISOString().split('T')[0]}&endDate=${endDate.toISOString().split('T')[0]}&limit=100`,
        { headers: await authHeaders() }
      );

      const data = await response.json();

      if (data.success && data.payments?.results) {
        setPayments(data.payments.results);
      }

      setIsLoading(false);
    } catch (error) {
      console.error('[Payments] Error loading payments:', error);
      setIsLoading(false);
    }
  };

  const filterPayments = () => {
    let filtered = payments;

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (payment) =>
          payment.payer_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          payment.external_reference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          payment.id?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter((payment) => payment.status === statusFilter);
    }

    setFilteredPayments(filtered);
  };

  const handleExport = async () => {
    try {
      const response = await fetch(
        `${backendUrl}/api/reports/financial/export/account-money?beginDate=${new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}&endDate=${new Date().toISOString().split('T')[0]}`,
        { headers: await authHeaders() }
      );

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `payments_export_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('[Payments] Error exporting payments:', error);
    }
  };

  const getStatusColor = (status: string) => {
    const colors = {
      approved: 'bg-green-500/20 text-green-400 border-green-700',
      rejected: 'bg-red-500/20 text-red-400 border-red-700',
      pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-700',
      in_process: 'bg-blue-500/20 text-blue-400 border-blue-700',
      refunded: 'bg-purple-500/20 text-purple-400 border-purple-700',
    };
    return colors[status as keyof typeof colors] || colors.pending;
  };

  const getStatusIcon = (status: string) => {
    const icons = {
      approved: Check,
      rejected: X,
      pending: Clock,
      in_process: Clock,
      refunded: AlertTriangle,
    };
    return icons[status as keyof typeof icons] || Clock;
  };

  const metrics = {
    total: filteredPayments.length,
    approved: filteredPayments.filter((p) => p.status === 'approved').length,
    rejected: filteredPayments.filter((p) => p.status === 'rejected').length,
    pending: filteredPayments.filter((p) => p.status === 'pending').length,
    totalAmount: filteredPayments.reduce((sum, p) => sum + (p.transaction_amount || 0), 0),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-bold text-white">Gestión de Pagos</h3>
          <p className="text-sm text-slate-400">Todos los pagos de todos los usuarios</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadPayments}
            className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
          >
            <RefreshCw className="w-5 h-5 text-slate-300" />
          </button>
          <button
            onClick={handleExport}
            className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
          >
            <Download className="w-5 h-5 text-slate-300" />
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard title="Total Pagos" value={metrics.total} icon={CreditCard} color="blue" />
        <MetricCard title="Aprobados" value={metrics.approved} icon={Check} color="green" />
        <MetricCard title="Rechazados" value={metrics.rejected} icon={X} color="red" />
        <MetricCard
          title="Monto Total"
          value={`$${metrics.totalAmount.toFixed(2)}`}
          icon={DollarSign}
          color="emerald"
        />
      </div>

      {/* Filters */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por email, referencia o ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
          >
            <option value="all">Todos los estados</option>
            <option value="approved">Aprobados</option>
            <option value="rejected">Rechazados</option>
            <option value="pending">Pendientes</option>
            <option value="in_process">En proceso</option>
            <option value="refunded">Reembolsados</option>
          </select>

          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
          >
            <option value="7d">Últimos 7 días</option>
            <option value="30d">Últimos 30 días</option>
            <option value="90d">Últimos 90 días</option>
            <option value="all">Todo el tiempo</option>
          </select>
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Fecha
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Monto
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Estado
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Referencia
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                    Cargando pagos...
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    No se encontraron pagos
                  </td>
                </tr>
              ) : (
                filteredPayments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="border-b border-slate-700 hover:bg-slate-700/50 transition-colors"
                  >
                    <td className="px-6 py-4 text-sm text-slate-300">
                      {new Date(payment.date_created).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300 font-mono">
                      {payment.id.slice(0, 12)}...
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300">{payment.payer_email}</td>
                    <td className="px-6 py-4 text-sm text-slate-300 font-semibold">
                      ${payment.transaction_amount.toFixed(2)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(payment.status)}`}
                      >
                        <StatusIcon status={payment.status} className="w-3 h-3 inline mr-1" />
                        {payment.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300 font-mono">
                      {payment.external_reference}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => setSelectedPayment(payment)}
                        className="text-blue-400 hover:text-blue-300 text-sm font-medium"
                      >
                        Ver detalles
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Details Modal */}
      {selectedPayment && (
        <PaymentDetailsModal payment={selectedPayment} onClose={() => setSelectedPayment(null)} />
      )}
    </div>
  );
}

// Helper Components
function MetricCard({ title, value, icon: Icon, color }: MetricCardProps) {
  const colorClasses = {
    blue: 'text-blue-500',
    green: 'text-green-500',
    red: 'text-red-500',
    emerald: 'text-emerald-500',
  };

  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <div className="flex items-center justify-between mb-2">
        <Icon
          className={`w-5 h-5 ${colorClasses[color as keyof typeof colorClasses] || 'text-slate-400'}`}
        />
        <span className="text-xs text-slate-400">{title}</span>
      </div>
      <div className="text-xl font-bold text-white">{value}</div>
    </div>
  );
}

function StatusIcon({ status, className }: StatusIconProps) {
  const icons = {
    approved: Check,
    rejected: X,
    pending: Clock,
    in_process: Clock,
    refunded: AlertTriangle,
  };
  const Icon = icons[status as keyof typeof icons] || Clock;
  return <Icon className="w-3 h-3" />;
}

function PaymentDetailsModal({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 rounded-xl border border-slate-700 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-white">Detalles del Pago</h3>
            <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="space-y-4">
            <DetailRow label="ID del Pago" value={payment.id} />
            <DetailRow
              label="Fecha de Creación"
              value={new Date(payment.date_created).toLocaleString()}
            />
            <DetailRow
              label="Fecha de Aprobación"
              value={
                payment.date_approved ? new Date(payment.date_approved).toLocaleString() : 'N/A'
              }
            />
            <DetailRow
              label="Monto"
              value={`$${payment.transaction_amount.toFixed(2)} ${payment.currency_id}`}
            />
            <DetailRow label="Estado" value={payment.status} />
            <DetailRow label="Email del Pagador" value={payment.payer_email} />
            <DetailRow label="Referencia Externa" value={payment.external_reference} />
            <DetailRow label="Método de Pago" value={payment.payment_method_id} />
          </div>

          <div className="mt-6 pt-6 border-t border-slate-700">
            <button
              onClick={onClose}
              className="w-full px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-700">
      <span className="text-sm text-slate-400">{label}</span>
      <span className="text-sm text-white font-medium">{value}</span>
    </div>
  );
}
