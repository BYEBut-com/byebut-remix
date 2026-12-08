'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Activity, Coins, Gamepad2, Users } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface CasinoFloorGame {
  game_id: string;
  name: string;
  type: string;
  source: string;
  provably_fair: boolean;
  pot: number | null;
  plays: number;
  wins: number;
  volume: number;
  returned: number;
}

interface CasinoFloorStatus {
  source: string;
  updated_at: string | null;
  games_available: number;
  games: CasinoFloorGame[];
  players: { active: number | null; instrumented: boolean };
  totals: {
    plays: number;
    wins: number;
    volume: number;
    returned: number;
    house_net: number;
    unit: string;
  };
}

const REFRESH_INTERVAL_MS = 15_000;
const numberFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

export default function CasinoFloor() {
  const [status, setStatus] = useState<CasinoFloorStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    const controller = new AbortController();

    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await authenticatedFetch('/api/casino/floor/status', {
          signal: controller.signal,
          cache: 'no-store',
        });
        const result = (await response.json()) as CasinoFloorStatus & { message?: string };
        if (!response.ok) {
          throw new Error(result.message || `El floor respondió HTTP ${response.status}`);
        }
        if (active) {
          setStatus(result);
          setError(null);
        }
      } catch (requestError) {
        if (active && !controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'No se pudo cargar el estado del casino floor.'
          );
        }
      } finally {
        inFlight = false;
        if (active) {
          setLoading(false);
          timeout = setTimeout(refresh, REFRESH_INTERVAL_MS);
        }
      }
    };

    void refresh();
    return () => {
      active = false;
      controller.abort();
      if (timeout) clearTimeout(timeout);
    };
  }, []);

  const metricCard = (label: string, value: string, icon: React.ReactNode) => (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm text-white/55">
        {icon}
        {label}
      </div>
      <div className="text-xl font-semibold text-white">{value}</div>
    </div>
  );

  return (
    <section
      aria-labelledby="casino-floor-heading"
      className="mb-8 rounded-2xl border border-white/10 bg-slate-950/70 p-5 text-white"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="casino-floor-heading" className="text-lg font-semibold">
            Casino floor
          </h2>
          <p className="mt-1 text-sm text-white/50">
            Catálogo y métricas agregadas reales del motor de juegos play-money.
          </p>
        </div>
        {status?.updated_at && (
          <time className="text-xs text-white/40" dateTime={status.updated_at}>
            Actualizado {new Date(status.updated_at).toLocaleTimeString('es-AR')}
          </time>
        )}
      </div>

      {error && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-200"
        >
          <AlertTriangle size={16} aria-hidden="true" />
          {error}
        </div>
      )}

      {status ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metricCard(
              'Juegos disponibles',
              String(status.games_available),
              <Gamepad2 size={16} aria-hidden="true" />
            )}
            {metricCard(
              'Rondas registradas',
              numberFormat.format(status.totals.plays),
              <Activity size={16} aria-hidden="true" />
            )}
            {metricCard(
              'Jugadores activos',
              status.players.instrumented && status.players.active !== null
                ? numberFormat.format(status.players.active)
                : 'No instrumentado',
              <Users size={16} aria-hidden="true" />
            )}
            {metricCard(
              'Neto de la casa',
              `${status.totals.house_net > 0 ? '+' : ''}${numberFormat.format(status.totals.house_net)} créditos`,
              <Coins size={16} aria-hidden="true" />
            )}
          </div>

          <div className="mt-5 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-white/5 text-xs uppercase text-white/45">
                <tr>
                  <th className="px-4 py-3 font-medium">Juego</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 text-right font-medium">Rondas</th>
                  <th className="px-4 py-3 text-right font-medium">Apostado</th>
                  <th className="px-4 py-3 text-right font-medium">Pozo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {status.games.map((game) => (
                  <tr key={game.game_id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{game.name}</div>
                      <div className="text-xs text-white/40">
                        {game.provably_fair ? 'Provably fair' : 'Fairness no declarada'} ·{' '}
                        {game.source}
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize text-white/65">{game.type}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {numberFormat.format(game.plays)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {numberFormat.format(game.volume)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {game.pot === null ? '—' : numberFormat.format(game.pot)}
                    </td>
                  </tr>
                ))}
                {status.games.length === 0 && (
                  <tr>
                    <td className="px-4 py-5 text-center text-white/45" colSpan={5}>
                      El sidecar no tiene juegos en el catálogo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-white/40">
            Apuestas, retornos y neto son agregados de créditos virtuales; no representan
            dinero real ni saldos de jugadores.
          </p>
        </>
      ) : (
        !loading && <p className="text-sm text-white/50">No hay métricas disponibles.</p>
      )}
    </section>
  );
}
