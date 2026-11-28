/**
 * Asset Tracker Dashboard
 * Sistema unificado de tracking de activos con gamificación
 */

'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { authenticatedFetch } from '@/lib/api';
import {
  BarChart3,
  TrendingUp,
  Activity,
  Shield,
  Zap,
  Target,
  ListTodo,
  Award,
  RefreshCw,
} from 'lucide-react';

export const metadata = {
  title: 'Asset Tracker | ByeBut Admin',
};

interface Asset {
  id: string;
  asset_type: string;
  asset_key: string;
  name: string;
  description?: string;
  category?: string;
  dev_completeness_pct: number;
  prod_completeness_pct: number;
  agent_maturity_pct: number;
  monetization_pct: number;
  overall_score_pct: number;
  status: string;
  stage?: string;
  revenue_verified?: boolean;
  xp_points: number;
  level: number;
  badges: string[];
}

interface Gap {
  id: string;
  asset_id: string;
  category?: string;
  gap_description: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  estimated_effort_hours?: number;
  estimated_cost_usd?: number;
  status: 'open' | 'in_progress' | 'resolved' | 'deferred';
  resolution_notes?: string;
  created_at: string;
  resolved_at?: string;
}

interface Milestone {
  id: string;
  asset_id: string;
  title: string;
  description?: string;
  category?: string;
  target_date?: string;
  completed_at?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';
  evidence_url?: string;
  created_at: string;
}

interface Scorecard {
  category: string;
  count: number;
  avg_dev: number;
  avg_prod: number;
  avg_agents: number;
  avg_monetization: number;
  avg_overall: number;
  ga_count: number;
  revenue_verified_count: number;
}

type Tab = 'scorecard' | 'assets' | 'gaps' | 'roadmap' | 'gamification';

export default function AssetTrackerPage() {
  const { isAuthenticated, user } = useAuthStore();
  const [tab, setTab] = useState<Tab>('scorecard');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [scorecard, setScorecard] = useState<Scorecard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isAuthenticated) {
      loadAssets();
      loadScorecard();
      loadGaps();
      loadMilestones();
    }
  }, [isAuthenticated]);

  const loadAssets = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/assets');
      if (response.ok) {
        const data = await response.json();
        setAssets(data.assets || []);
      }
    } catch (error) {
      console.error('Error loading assets:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadScorecard = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/assets/scorecard');
      if (response.ok) {
        const data = await response.json();
        setScorecard(data.scorecard || []);
      }
    } catch (error) {
      console.error('Error loading scorecard:', error);
    }
  };

  const loadGaps = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/assets/gaps');
      if (response.ok) {
        const data = await response.json();
        setGaps(data.gaps || []);
      }
    } catch (error) {
      console.error('Error loading gaps:', error);
    }
  };

  const loadMilestones = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/assets/milestones');
      if (response.ok) {
        const data = await response.json();
        setMilestones(data.milestones || []);
      }
    } catch (error) {
      console.error('Error loading milestones:', error);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4 text-white">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder al Asset Tracker</p>
        </div>
      </div>
    );
  }

  const TABS = [
    { id: 'scorecard' as Tab, label: 'Scorecard', icon: BarChart3 },
    { id: 'assets' as Tab, label: 'Activos', icon: ListTodo },
    { id: 'gaps' as Tab, label: 'Gaps', icon: Target },
    { id: 'roadmap' as Tab, label: 'Roadmap', icon: TrendingUp },
    { id: 'gamification' as Tab, label: 'Gamificación', icon: Award },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white">Asset Tracker</h1>
          <p className="mt-2 text-slate-400">
            Sistema unificado de tracking de activos con gamificación
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-800 mb-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm rounded-t-lg border-b-2 -mb-px transition-colors ${
                tab === t.id
                  ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="w-8 h-8 animate-spin text-slate-500" />
          </div>
        ) : (
          <>
            {tab === 'scorecard' && <ScorecardView scorecard={scorecard} assets={assets} />}
            {tab === 'assets' && <AssetsView assets={assets} />}
            {tab === 'gaps' && <GapsView gaps={gaps} assets={assets} />}
            {tab === 'roadmap' && <RoadmapView milestones={milestones} assets={assets} />}
            {tab === 'gamification' && <GamificationView assets={assets} />}
          </>
        )}
      </div>
    </div>
  );
}

function ScorecardView({ scorecard, assets }: { scorecard: Scorecard[]; assets: Asset[] }) {
  const totalAssets = assets.length;
  const gaReady = assets.filter((a) => a.status === 'ga').length;
  const avgScore = Math.round(
    assets.reduce((sum, a) => sum + a.overall_score_pct, 0) / (totalAssets || 1)
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KPICard label="Total Activos" value={totalAssets} icon={ListTodo} tone="blue" />
        <KPICard label="GA Ready" value={gaReady} icon={Shield} tone="green" />
        <KPICard label="Score Promedio" value={`${avgScore}%`} icon={Activity} tone="amber" />
        <KPICard label="Revenue Verified" value={assets.filter((a) => a.revenue_verified).length} icon={Zap} tone="purple" />
      </div>

      {/* Scorecard by Category */}
      <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
        <h2 className="text-xl font-semibold text-white mb-4">Scorecard por Categoría</h2>
        <div className="space-y-4">
          {scorecard.map((cat) => (
            <div key={cat.category} className="flex items-center gap-4">
              <div className="w-32 text-sm text-slate-400">{cat.category}</div>
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${cat.avg_overall}%` }}
                />
              </div>
              <div className="w-16 text-right text-sm font-medium text-white">{cat.avg_overall}%</div>
              <div className="text-xs text-slate-500">({cat.count})</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AssetsView({ assets }: { assets: Asset[] }) {
  return (
    <div className="bg-[#151B2E] rounded-xl border border-white/[0.08] overflow-hidden">
      <table className="w-full">
        <thead className="bg-slate-800/50">
          <tr>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Nombre</th>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Tipo</th>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Categoría</th>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Score</th>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Status</th>
            <th className="px-4 py-3 text-left text-sm font-medium text-slate-400">Level</th>
          </tr>
        </thead>
        <tbody>
          {assets.map((asset) => (
            <tr key={asset.id} className="border-t border-white/[0.05] hover:bg-white/[0.02]">
              <td className="px-4 py-3 text-sm text-white">{asset.name}</td>
              <td className="px-4 py-3 text-sm text-slate-400">{asset.asset_type}</td>
              <td className="px-4 py-3 text-sm text-slate-400">{asset.category || '-'}</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="w-16 h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${asset.overall_score_pct}%` }}
                    />
                  </div>
                  <span className="text-sm text-white">{asset.overall_score_pct}%</span>
                </div>
              </td>
              <td className="px-4 py-3">
                <span
                  className={`px-2 py-1 rounded-full text-xs ${
                    asset.status === 'ga'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : asset.status === 'beta'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-slate-500/15 text-slate-300'
                  }`}
                >
                  {asset.status}
                </span>
              </td>
              <td className="px-4 py-3 text-sm text-slate-400">{asset.level}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GapsView({ gaps, assets }: { gaps: Gap[]; assets: Asset[] }) {
  const criticalGaps = gaps.filter((g) => g.severity === 'critical');
  const highGaps = gaps.filter((g) => g.severity === 'high');
  const openGaps = gaps.filter((g) => g.status === 'open' || g.status === 'in_progress');

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'border-red-500 bg-red-500/10';
      case 'high': return 'border-orange-500 bg-orange-500/10';
      case 'medium': return 'border-yellow-500 bg-yellow-500/10';
      case 'low': return 'border-blue-500 bg-blue-500/10';
      default: return 'border-slate-500 bg-slate-500/10';
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KPICard label="Gaps Críticos" value={criticalGaps.length} icon={Target} tone="red" />
        <KPICard label="Gaps High" value={highGaps.length} icon={Target} tone="amber" />
        <KPICard label="Gaps Abiertos" value={openGaps.length} icon={ListTodo} tone="blue" />
        <KPICard label="Total Gaps" value={gaps.length} icon={Activity} tone="purple" />
      </div>

      {/* Gaps List */}
      <div className="bg-[#151B2E] rounded-xl border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08]">
          <h2 className="text-lg font-semibold text-white">Gaps Detectados</h2>
        </div>
        <div className="divide-y divide-white/[0.05]">
          {gaps.slice(0, 50).map((gap) => (
            <div key={gap.id} className={`p-4 border-l-4 ${getSeverityColor(gap.severity)}`}>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-1 rounded text-xs font-medium bg-white/10 text-slate-300">
                      {gap.severity}
                    </span>
                    <span className="text-xs text-slate-500">{gap.category || 'general'}</span>
                  </div>
                  <p className="text-sm text-white mb-2">{gap.gap_description}</p>
                  <div className="flex items-center gap-4 text-xs text-slate-400">
                    {gap.estimated_effort_hours && <span>Effort: {gap.estimated_effort_hours}h</span>}
                    {gap.estimated_cost_usd && <span>Cost: ${gap.estimated_cost_usd}</span>}
                    <span>Status: {gap.status}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RoadmapView({ milestones, assets }: { milestones: Milestone[]; assets: Asset[] }) {
  const pending = milestones.filter((m) => m.status === 'pending');
  const inProgress = milestones.filter((m) => m.status === 'in_progress');
  const completed = milestones.filter((m) => m.status === 'completed');

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-500';
      case 'in_progress': return 'bg-blue-500';
      case 'pending': return 'bg-slate-500';
      case 'blocked': return 'bg-red-500';
      default: return 'bg-slate-500';
    }
  };

  const getCategoryColor = (category?: string) => {
    switch (category) {
      case 'dev': return 'text-blue-400';
      case 'prod': return 'text-green-400';
      case 'agents': return 'text-purple-400';
      case 'monetization': return 'text-amber-400';
      default: return 'text-slate-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KPICard label="Pending" value={pending.length} icon={ListTodo} tone="blue" />
        <KPICard label="In Progress" value={inProgress.length} icon={Activity} tone="amber" />
        <KPICard label="Completed" value={completed.length} icon={Shield} tone="green" />
        <KPICard label="Total" value={milestones.length} icon={Target} tone="purple" />
      </div>

      {/* Milestones by Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MilestoneColumn title="Pending" milestones={pending} getStatusColor={getStatusColor} getCategoryColor={getCategoryColor} />
        <MilestoneColumn title="In Progress" milestones={inProgress} getStatusColor={getStatusColor} getCategoryColor={getCategoryColor} />
        <MilestoneColumn title="Completed" milestones={completed} getStatusColor={getStatusColor} getCategoryColor={getCategoryColor} />
      </div>
    </div>
  );
}

function MilestoneColumn({
  title,
  milestones,
  getStatusColor,
  getCategoryColor,
}: {
  title: string;
  milestones: Milestone[];
  getStatusColor: (status: string) => string;
  getCategoryColor: (category?: string) => string;
}) {
  return (
    <div className="bg-[#151B2E] rounded-xl border border-white/[0.08] overflow-hidden">
      <div className="px-4 py-3 border-b border-white/[0.08]">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="text-xs text-slate-500">{milestones.length} items</p>
      </div>
      <div className="divide-y divide-white/[0.05]">
        {milestones.slice(0, 20).map((milestone) => (
          <div key={milestone.id} className="p-3">
            <div className="flex items-start gap-2">
              <div className={`w-2 h-2 rounded-full mt-1 ${getStatusColor(milestone.status)}`} />
              <div className="flex-1">
                <p className="text-sm text-white mb-1">{milestone.title}</p>
                {milestone.description && (
                  <p className="text-xs text-slate-400 mb-2">{milestone.description}</p>
                )}
                <div className="flex items-center gap-2 text-xs">
                  {milestone.category && (
                    <span className={getCategoryColor(milestone.category)}>{milestone.category}</span>
                  )}
                  {milestone.target_date && (
                    <span className="text-slate-500">
                      Target: {new Date(milestone.target_date).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GamificationView({ assets }: { assets: Asset[] }) {
  const leaderboard = [...assets].sort((a, b) => b.xp_points - a.xp_points).slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
        <h2 className="text-xl font-semibold text-white mb-4">Leaderboard</h2>
        <div className="space-y-2">
          {leaderboard.map((asset, index) => (
            <div key={asset.id} className="flex items-center gap-4 p-3 bg-white/[0.02] rounded-lg">
              <div className="w-8 text-center font-bold text-slate-400">#{index + 1}</div>
              <div className="flex-1">
                <div className="text-sm text-white">{asset.name}</div>
                <div className="text-xs text-slate-500">Level {asset.level}</div>
              </div>
              <div className="text-sm font-medium text-emerald-400">{asset.xp_points} XP</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function KPICard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  icon: any;
  tone: 'blue' | 'green' | 'amber' | 'purple' | 'red';
}) {
  const toneClasses = {
    blue: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    green: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    amber: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    purple: 'border-purple-500/25 bg-purple-500/10 text-purple-300',
    red: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
  };

  return (
    <div className={`rounded-xl border p-4 ${toneClasses[tone]}`}>
      <p className="text-xs uppercase tracking-wide opacity-80">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}
