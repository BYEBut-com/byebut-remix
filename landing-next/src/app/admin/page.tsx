/**
 * Admin Dashboard - Main Page
 *
 * Dashboard administrativo premium para gestión completa de ByeBut
 * Solo accesible para roles admin/super_admin
 * Separado completamente del dashboard del cliente
 */

'use client';

import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  CreditCard,
  Users,
  DollarSign,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Settings,
  LogOut,
  Shield,
  Database,
  Activity,
  FileText,
  Bell,
  ChevronRight,
} from 'lucide-react';
import { OverviewModule } from '@/components/admin/OverviewModule';
import { PaymentsModule } from '@/components/admin/PaymentsModule';

export default function AdminDashboard() {
  const [activeModule, setActiveModule] = useState<
    'overview' | 'finance' | 'payments' | 'reports' | 'operations'
  >('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    // Verificar si el usuario es admin
    checkAdminAccess();
  }, []);

  const checkAdminAccess = async () => {
    try {
      const response = await fetch('/api/admin/access', { credentials: 'include' });
      setIsAdmin(response.ok);
      setIsLoading(false);
    } catch (error) {
      console.error('[Admin] Error checking admin access:', error);
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-4" />
          <p className="text-slate-400">Cargando dashboard administrativo...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-center max-w-md">
          <Shield className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">Acceso Denegado</h1>
          <p className="text-slate-400 mb-6">
            No tienes permisos para acceder al dashboard administrativo.
          </p>
          <button
            onClick={() => (window.location.href = '/dashboard')}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
          >
            Ir al Dashboard de Cliente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="flex">
        {/* Sidebar */}
        <aside className="w-64 bg-slate-800 border-r border-slate-700 min-h-screen">
          <div className="p-6">
            <div className="flex items-center gap-3 mb-8">
              <LayoutDashboard className="w-8 h-8 text-blue-500" />
              <div>
                <h1 className="font-bold text-lg">ByeBut Admin</h1>
                <p className="text-xs text-slate-400">Dashboard Premium</p>
              </div>
            </div>

            <nav className="space-y-2">
              <button
                onClick={() => setActiveModule('overview')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeModule === 'overview'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <BarChart3 className="w-5 h-5" />
                <span>Visión General</span>
              </button>

              <button
                onClick={() => setActiveModule('finance')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeModule === 'finance'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <DollarSign className="w-5 h-5" />
                <span>Finanzas</span>
              </button>

              <button
                onClick={() => setActiveModule('payments')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeModule === 'payments'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <CreditCard className="w-5 h-5" />
                <span>Pagos</span>
              </button>

              <button
                onClick={() => setActiveModule('reports')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeModule === 'reports'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <FileText className="w-5 h-5" />
                <span>Reportes</span>
              </button>

              <button
                onClick={() => setActiveModule('operations')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeModule === 'operations'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Activity className="w-5 h-5" />
                <span>Operaciones</span>
              </button>
            </nav>
          </div>

          <div className="absolute bottom-0 left-0 w-64 p-6 border-t border-slate-700">
            <button className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-slate-300 hover:bg-slate-700 transition-colors">
              <Settings className="w-5 h-5" />
              <span>Configuración</span>
            </button>
            <button className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-slate-300 hover:bg-slate-700 transition-colors">
              <LogOut className="w-5 h-5" />
              <span>Cerrar Sesión</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-h-screen">
          {/* Header */}
          <header className="bg-slate-800 border-b border-slate-700 px-8 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {activeModule === 'overview' && 'Visión General'}
                  {activeModule === 'finance' && 'Dashboard Financiero'}
                  {activeModule === 'payments' && 'Gestión de Pagos'}
                  {activeModule === 'reports' && 'Reportes Financieros'}
                  {activeModule === 'operations' && 'Operaciones y Alertas'}
                </h2>
                <p className="text-sm text-slate-400">Panel administrativo premium</p>
              </div>
              <div className="flex items-center gap-4">
                <button className="relative p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors">
                  <Bell className="w-5 h-5 text-slate-300" />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"></span>
                </button>
                <button className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors">
                  <RefreshCw className="w-5 h-5 text-slate-300" />
                </button>
              </div>
            </div>
          </header>

          {/* Content */}
          <div className="p-8">
            {activeModule === 'overview' && <OverviewModule />}
            {activeModule === 'finance' && <FinanceModule />}
            {activeModule === 'payments' && <PaymentsModule />}
            {activeModule === 'reports' && <ReportsModule />}
            {activeModule === 'operations' && <OperationsModule />}
          </div>
        </main>
      </div>
    </div>
  );
}

// Sub-component: Finance Module
function FinanceModule() {
  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white">Dashboard Financiero</h3>
        <p className="text-slate-400">
          Módulo de finanzas completo con métricas MRR, ARR, cash flow...
        </p>
      </div>
    </div>
  );
}

// Sub-component: Reports Module
function ReportsModule() {
  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white">Reportes Financieros</h3>
        <p className="text-slate-400">
          Reportes consolidados, reconciliación automática, exportación a CSV...
        </p>
      </div>
    </div>
  );
}

// Sub-component: Operations Module
function OperationsModule() {
  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white">Operaciones y Alertas</h3>
        <p className="text-slate-400">Sistema, seguridad, compliance, audit logs...</p>
      </div>
    </div>
  );
}

// Helper Components
function KPICard({ title, value, change, trend, icon: Icon }: any) {
  const isPositive = trend === 'up';
  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
      <div className="flex items-center justify-between mb-4">
        <Icon className={`w-5 h-5 ${isPositive ? 'text-green-500' : 'text-red-500'}`} />
        <span className={`text-sm ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
          {change}
        </span>
      </div>
      <div className="text-2xl font-bold mb-1">{value}</div>
      <div className="text-sm text-slate-400">{title}</div>
    </div>
  );
}

function QuickAction({ title, description, icon: Icon, color }: any) {
  const colorClasses: Record<string, string> = {
    blue: 'bg-blue-600 hover:bg-blue-700',
    red: 'bg-red-600 hover:bg-red-700',
    green: 'bg-green-600 hover:bg-green-700',
  };

  return (
    <button
      className={`${colorClasses[color as keyof typeof colorClasses]} p-4 rounded-xl text-left transition-colors`}
    >
      <Icon className="w-6 h-6 mb-2" />
      <div className="font-semibold mb-1">{title}</div>
      <div className="text-sm opacity-90">{description}</div>
    </button>
  );
}

function ActivityItem({ title, time, type }: any) {
  const typeColors: Record<string, string> = {
    success: 'text-green-500',
    warning: 'text-yellow-500',
    info: 'text-blue-500',
  };

  return (
    <div className="flex items-center justify-between p-3 bg-slate-700 rounded-lg">
      <div className="flex items-center gap-3">
        <div className={`w-2 h-2 rounded-full ${typeColors[type as keyof typeof typeColors]}`} />
        <span className="text-sm">{title}</span>
      </div>
      <span className="text-xs text-slate-400">{time}</span>
    </div>
  );
}
