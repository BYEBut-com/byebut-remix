'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { authenticatedFetch } from '@/lib/api';
import {
  Package,
  ShieldCheck,
  CheckCircle,
  ShoppingCart,
  Sparkles,
  Info,
  Dices,
  Coins,
  CircleDot,
  TrendingUp as TrendingLine,
  Spade,
  Bomb,
  ArrowDownToLine,
} from 'lucide-react';

// Shape real de GET /api/v1/game-dev/casino/games (rust-game-dev-sidecar).
interface GameSummary {
  game_id: string;
  name: string;
  type: string;
  rtp_target: number;
  volatility: string;
  provably_fair: boolean;
  commit: string;
  source: string;
  pot?: number | null;
}

function GlassCard({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <div
      className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-6 relative overflow-hidden"
      style={{
        boxShadow: accent ? `0 0 0 1px ${accent}22,0 4px 32px ${accent}11` : undefined,
      }}
    >
      {accent && (
        <div
          className="absolute top-0 left-0 right-0 h-px"
          style={{ background: `linear-gradient(90deg,transparent,${accent}88,transparent)` }}
        />
      )}
      {children}
    </div>
  );
}

const TYPE_ICONS: Record<string, typeof Dices> = {
  slots: Sparkles,
  roulette: CircleDot,
  crash: TrendingLine,
  dice: Dices,
  baccarat: Spade,
  mines: Bomb,
  plinko: ArrowDownToLine,
};

// Fallbacks para tipos no mapeados — el icono nunca debe romper el render.
function GameTypeIcon({ type }: { type: string }) {
  const Icon = TYPE_ICONS[type] ?? Dices;
  return <Icon className="w-4 h-4" />;
}

export default function EcoTimingMarketplacePage() {
  const { user } = useAuth();
  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCatalog() {
      try {
        // Proxy Express autenticado → rust-game-dev-sidecar (el browser no
        // puede pegarle al sidecar directo: exige x-sidecar-key server-side).
        const res = await authenticatedFetch('/api/v1/game-dev/casino/games');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setGames(Array.isArray(data?.games) ? data.games : []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error al cargar catálogo');
      } finally {
        setLoading(false);
      }
    }
    fetchCatalog();
  }, []);

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-slate-400" />
          <p className="text-slate-300">Autenticación requerida</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <Sparkles className="w-8 h-8 mx-auto mb-4 text-slate-400 animate-pulse" />
          <p className="text-slate-300">Cargando catálogo...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <Info className="w-16 h-16 mx-auto mb-4 text-amber-400" />
          <p className="text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-12">
          <div className="mb-4 flex items-center gap-3">
            <Package className="w-10 h-10 text-emerald-400" />
            <h1 className="text-4xl font-bold text-white">Marketplace de Juegos Provably-Fair</h1>
            <span className="self-center text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-purple-300 border border-purple-500/30">
              Sector: Casino
            </span>
          </div>
          <p className="text-slate-400 text-lg">
            Motor de juegos play-money/B2B con RNG verificable (commit-reveal) y matemática
            calibrada. Sin apuestas con dinero real.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {games.map((game) => (
            <GlassCard key={game.game_id} accent="#10b981">
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-slate-400 uppercase flex items-center gap-1.5">
                    <GameTypeIcon type={game.type} />
                    {game.type}
                  </span>
                  <div className="flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs">
                      {Math.round((game.rtp_target || 0) * 1000) / 10}% RTP objetivo
                    </span>
                  </div>
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">{game.name}</h3>
                <p className="text-xs text-slate-500 font-mono truncate" title={game.game_id}>
                  {game.game_id}
                </p>
              </div>

              <div className="space-y-3 mb-6">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <p className="text-slate-400 text-xs">Volatilidad</p>
                    <p className="text-white capitalize">{game.volatility || '—'}</p>
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <p className="text-slate-400 text-xs">Pozo progresivo</p>
                    <p className="text-white flex items-center gap-1">
                      <Coins className="w-3 h-3" />
                      {game.pot != null ? game.pot.toLocaleString('es-UY') : '—'}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Provably-Fair
                  </h4>
                  <div className="text-sm text-slate-300 space-y-1">
                    <p className="flex items-center gap-1.5">
                      {game.provably_fair ? (
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Info className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      {game.provably_fair
                        ? 'Commit-reveal verificable'
                        : 'Sin garantía provably-fair'}
                    </p>
                    {game.commit && (
                      <p className="text-xs text-slate-500 font-mono truncate" title={game.commit}>
                        commit: {game.commit.slice(0, 16)}…
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <Link
                href="/contact"
                className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <ShoppingCart className="w-4 h-4" />
                Solicitar licencia
              </Link>
            </GlassCard>
          ))}
        </div>

        {games.length === 0 && (
          <div className="text-center py-20">
            <Package className="w-16 h-16 mx-auto mb-4 text-slate-600" />
            <p className="text-slate-400">No hay juegos disponibles en el catálogo</p>
          </div>
        )}
      </div>
    </div>
  );
}
