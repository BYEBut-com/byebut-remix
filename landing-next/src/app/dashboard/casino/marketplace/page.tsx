'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  Package,
  ShieldCheck,
  TrendingUp,
  DollarSign,
  CheckCircle,
  ShoppingCart,
  Sparkles,
  Info,
} from 'lucide-react';

interface GameCatalog {
  id: string;
  name: string;
  type: 'slots' | 'roulette' | 'crash' | 'dice' | 'baccarat' | 'mines' | 'plinko';
  rtp: number;
  features: string[];
  pricing: {
    license: string;
    setup: string;
    support: string;
  };
  provably_fair: {
    method: string;
    verification: string;
  };
}

const RUST_SIDECAR_BASE = (process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || '').replace(/\/+$/, '');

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

export default function CasinoMarketplacePage() {
  const { user } = useAuth();
  const [games, setGames] = useState<GameCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchCatalog() {
      try {
        const res = await fetch(`${RUST_SIDECAR_BASE}/api/v1/game-dev/casino/catalog`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setGames(data.games || []);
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
          <h1 className="text-4xl font-bold text-white mb-4 flex items-center gap-3">
            <Package className="w-10 h-10 text-emerald-400" />
            Marketplace de Juegos Provably-Fair
          </h1>
          <p className="text-slate-400 text-lg">
            Licencia B2B de juegos con RNG verificable, matemática calibrada y código fuente
            disponible.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {games.map((game) => (
            <GlassCard key={game.id} accent="#10b981">
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-slate-400 uppercase">{game.type}</span>
                  <div className="flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs">{game.rtp}% RTP</span>
                  </div>
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">{game.name}</h3>
              </div>

              <div className="space-y-3 mb-6">
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Features
                  </h4>
                  <ul className="text-sm text-slate-300 space-y-1">
                    {game.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle className="w-3 h-3 mt-0.5 text-emerald-400 flex-shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Provably-Fair
                  </h4>
                  <div className="text-sm text-slate-300">
                    <p className="mb-1">
                      <span className="text-slate-400">Método:</span> {game.provably_fair.method}
                    </p>
                    <p>
                      <span className="text-slate-400">Verificación:</span>{' '}
                      {game.provably_fair.verification}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-2 flex items-center gap-1">
                    <DollarSign className="w-3 h-3" />
                    Pricing
                  </h4>
                  <div className="text-sm text-slate-300 space-y-1">
                    <p>
                      <span className="text-slate-400">Licencia:</span> {game.pricing.license}
                    </p>
                    <p>
                      <span className="text-slate-400">Setup:</span> {game.pricing.setup}
                    </p>
                    <p>
                      <span className="text-slate-400">Soporte:</span> {game.pricing.support}
                    </p>
                  </div>
                </div>
              </div>

              <button className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2">
                <ShoppingCart className="w-4 h-4" />
                Solicitar Licencia
              </button>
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
