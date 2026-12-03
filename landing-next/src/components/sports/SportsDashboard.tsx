'use client';

import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Users,
  TrendingUp,
  DollarSign,
  Activity,
  Plus,
  Download,
  Gamepad2,
  ShieldCheck,
  Zap,
  ArrowUpRight,
  Flame,
  BarChart3,
  Filter,
  RefreshCw,
} from 'lucide-react';
import { SportsCard } from './SportsCard';
import { SportsTable } from './SportsTable';

interface SportItem {
  id: string;
  name: string;
  category: string;
  status: 'activo' | 'pausado' | 'finalizado';
  engagement: number;
  revenue: number;
  createdAt: string;
}

export function SportsDashboard() {
  const [items, setItems] = useState<SportItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filter, setFilter] = useState<string>('todos');

  useEffect(() => {
    // Simulación de carga inicial desde API /api/v1/sports/items
    const fetchSportsData = async () => {
      try {
        setIsLoading(true);
        // Datos de ejemplo realistas integrados con el Casino (fan engagement)
        const mockItems: SportItem[] = [
          {
            id: 'sp-001',
            name: 'Torneo Relámpago FanBet',
            category: 'Casino / Apuestas',
            status: 'activo',
            engagement: 9420,
            revenue: 12450.0,
            createdAt: '2026-03-01',
          },
          {
            id: 'sp-002',
            name: 'Trivia en Vivo - SuperClásico',
            category: 'Gamificación',
            status: 'activo',
            engagement: 15800,
            revenue: 8900.5,
            createdAt: '2026-03-02',
          },
          {
            id: 'sp-003',
            name: 'Sorteo Predictor Champions',
            category: 'Engagement',
            status: 'pausado',
            engagement: 4300,
            revenue: 3100.0,
            createdAt: '2026-02-28',
          },
          {
            id: 'sp-004',
            name: 'Ruleta de Premios Deportivos',
            category: 'Casino',
            status: 'activo',
            engagement: 22100,
            revenue: 29400.0,
            createdAt: '2026-02-25',
          },
        ];

        setTimeout(() => {
          setItems(mockItems);
          setIsLoading(false);
        }, 500);
      } catch (error) {
        console.error('Error al cargar datos del Sports Hub:', error);
        setIsLoading(false);
      }
    };

    fetchSportsData();
  }, []);

  const handleCreateNew = () => {
    const newItem: SportItem = {
      id: `sp-${Date.now().toString().slice(-3)}`,
      name: 'Nueva Experiencia Deportiva',
      category: 'Gamificación',
      status: 'activo',
      engagement: 1200,
      revenue: 1500.0,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setItems([newItem, ...items]);
  };

  const handleExportData = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['ID,Nombre,Categoría,Estado,Engagement,Ingresos,Creado'].join(',') +
      '\n' +
      items
        .map(
          (i) =>
            `${i.id},"${i.name}",${i.category},${i.status},${i.engagement},${i.revenue},${i.createdAt}`
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'sports_hub_reporte.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredItems = filter === 'todos' ? items : items.filter((i) => i.status === filter);

  return (
    <div className="space-y-8 text-slate-100">
      {/* Encabezado del Dashboard */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold mb-1">
            <Trophy className="w-4 h-4" />
            <span>Sports Hub & Fan Engagement</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Panel de Control Deportivo
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Monitoreá el engagement de los fans, torneos en vivo y conectá dinámicas con el Casino
            de ByeBut.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportData}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-xl border border-slate-700 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Exportar</span>
          </button>

          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-indigo-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Experiencia</span>
          </button>
        </div>
      </div>

      {/* Grid de KPIs principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <SportsCard
          title="Usuarios Activos (Fans)"
          value="51,620"
          change="+14.2%"
          isPositive={true}
          icon={<Users className="w-5 h-5 text-indigo-400" />}
        />
        <SportsCard
          title="Ingresos Totales (Casino/Hub)"
          value="$53,850.50"
          change="+22.8%"
          isPositive={true}
          icon={<DollarSign className="w-5 h-5 text-emerald-400" />}
        />
        <SportsCard
          title="Tasa de Conversión"
          value="18.4%"
          change="+3.1%"
          isPositive={true}
          icon={<TrendingUp className="w-5 h-5 text-cyan-400" />}
        />
        <SportsCard
          title="Torneos Activos"
          value="12"
          change="0.0%"
          isPositive={true}
          icon={<Gamepad2 className="w-5 h-5 text-amber-400" />}
        />
      </div>

      {/* Sección interactiva y tablas de datos */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <h2 className="text-xl font-bold text-white">Campañas y Torneos en Curso</h2>
          </div>

          {/* Filtros de estado */}
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setFilter('todos')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${filter === 'todos' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Todos
            </button>
            <button
              onClick={() => setFilter('activo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${filter === 'activo' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Activos
            </button>
            <button
              onClick={() => setFilter('pausado')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${filter === 'pausado' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Pausados
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-16 bg-slate-900/40 border border-slate-800 rounded-2xl">
            <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin mb-3" />
            <p className="text-slate-400 text-sm">Cargando experiencias del Sports Hub...</p>
          </div>
        ) : (
          <SportsTable
            items={filteredItems}
            onDelete={(id: string) => setItems(items.filter((i) => i.id !== id))}
          />
        )}
      </div>

      {/* Banner de integración con Casino */}
      <div className="bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-900 border border-indigo-900/50 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-400 text-xs font-semibold border border-indigo-500/20">
            <Zap className="w-3.5 h-3.5" />
            <span>Sinergia Activa</span>
          </div>
          <h3 className="text-lg font-bold text-white">Conexión con el Módulo de Casino</h3>
          <p className="text-slate-400 text-sm max-w-xl">
            Potenciá la retención de usuarios cruzando datos de apuestas deportivas con los juegos
            de azar y predicciones en tiempo real.
          </p>
        </div>
        <a
          href="/dashboard/casino"
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm rounded-xl shadow-lg transition-all shrink-0"
        >
          <span>Ver Panel de Casino</span>
          <ArrowUpRight className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}
