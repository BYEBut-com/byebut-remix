import { useState, useEffect } from 'react';
import { Trophy, Medal, Award, TrendingUp, RefreshCw, Crown, Users, Zap } from 'lucide-react';

interface LeaderboardEntry {
  rank: number;
  family_xp: number;
  kid_coins: number;
  updated_at: string;
  family_identifier: string;
}

interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  total: number;
}

export default function Leaderboard() {
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  const [activeTab, setActiveTab] = useState<'xp' | 'coins'>('xp');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeaderboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const endpoint = activeTab === 'xp' ? '/api/leaderboard' : '/api/leaderboard/coins';
      const res = await fetch(`${API_BASE_URL}${endpoint}?limit=10`);
      
      if (!res.ok) {
        throw new Error('Error al obtener leaderboard');
      }
      
      const data: LeaderboardResponse = await res.json();
      setLeaderboard(data.leaderboard);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con el servidor');
      setLeaderboard([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
  }, [activeTab]);

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown className="w-5 h-5 text-amber-400" />;
    if (rank === 2) return <Medal className="w-5 h-5 text-slate-300" />;
    if (rank === 3) return <Award className="w-5 h-5 text-amber-600" />;
    return <span className="w-5 h-5 flex items-center justify-center text-xs font-bold text-slate-500">#{rank}</span>;
  };

  const getRankBadge = (rank: number) => {
    if (rank === 1) return 'bg-gradient-to-r from-amber-500 to-amber-600 text-white border-amber-400';
    if (rank === 2) return 'bg-gradient-to-r from-slate-300 to-slate-400 text-slate-900 border-slate-200';
    if (rank === 3) return 'bg-gradient-to-r from-amber-600 to-amber-700 text-white border-amber-500';
    return 'bg-slate-800 text-slate-400 border-slate-700';
  };

  return (
    <div className="bg-slate-950 text-white p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left" id="leaderboard">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-gradient-to-br from-orange-500 to-amber-500 border border-orange-400/30 rounded-2xl text-white">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-white">
                Leaderboard Familiar Global
              </h3>
              <span className="text-[10px] font-mono font-extrabold bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2.5 py-0.5 rounded-full uppercase">
                Tiempo Real
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Ranking de las familias más saludables digitalmente en la plataforma ByeBut.
            </p>
          </div>
        </div>

        <button
          onClick={fetchLeaderboard}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('xp')}
          className={`px-4 py-2 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'xp'
              ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
          }`}
        >
          <TrendingUp className="w-4 h-4 inline mr-1" />
          Por XP Familiar
        </button>
        <button
          onClick={() => setActiveTab('coins')}
          className={`px-4 py-2 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'coins'
              ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
          }`}
        >
          <Zap className="w-4 h-4 inline mr-1" />
          Por Coins
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-red-900/30 border border-red-500/50 rounded-xl p-4 flex items-center gap-3">
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
          <RefreshCw className="w-8 h-8 mx-auto animate-spin text-orange-500" />
          <p className="text-sm font-medium">Cargando leaderboard...</p>
        </div>
      )}

      {/* Leaderboard Table */}
      {!loading && leaderboard.length === 0 && !error && (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
          <Users className="w-8 h-8 mx-auto text-slate-600" />
          <p className="text-sm font-medium">No hay familias registradas aún</p>
          <p className="text-xs text-slate-600">Sé el primero en aparecer en el leaderboard global.</p>
        </div>
      )}

      {!loading && leaderboard.length > 0 && (
        <div className="space-y-3 font-mono text-xs">
          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full text-left">
              <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase">
                <tr>
                  <th className="p-3 text-center">Rank</th>
                  <th className="p-3">Familia</th>
                  <th className="p-3 text-right">{activeTab === 'xp' ? 'XP Familiar' : 'Coins'}</th>
                  <th className="p-3 text-right">{activeTab === 'xp' ? 'Coins' : 'XP Familiar'}</th>
                  <th className="p-3 text-right">Última Actividad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-[11px]">
                {leaderboard.map((entry) => (
                  <tr key={entry.rank} className="hover:bg-slate-900/60 transition-all">
                    <td className="p-3 text-center">
                      <div className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border ${getRankBadge(entry.rank)}`}>
                        {getRankIcon(entry.rank)}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{entry.family_identifier}</span>
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <span className={`font-black ${activeTab === 'xp' ? 'text-orange-400' : 'text-amber-400'}`}>
                        {activeTab === 'xp' ? entry.family_xp.toLocaleString() : entry.kid_coins.toLocaleString()}
                      </span>
                    </td>
                    <td className="p-3 text-right text-slate-400">
                      {activeTab === 'xp' ? entry.kid_coins.toLocaleString() : entry.family_xp.toLocaleString()}
                    </td>
                    <td className="p-3 text-right text-slate-500 text-[10px]">
                      {new Date(entry.updated_at).toLocaleDateString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center text-[10px] text-slate-500 pt-2">
            <span>Mostrando top {leaderboard.length} familias</span>
            <span>Actualizado: {new Date().toLocaleTimeString('es-ES')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
