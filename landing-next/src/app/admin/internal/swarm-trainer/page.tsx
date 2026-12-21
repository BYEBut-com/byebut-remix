import { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Trophy,
  Star,
  Award,
  TrendingUp,
  Coins,
  DollarSign,
  Gem,
  Activity,
  Clock,
  CheckCircle,
  XCircle,
  Radio,
} from 'lucide-react';
import SwarmTrainerLive from './SwarmTrainerLive';

export const metadata: Metadata = {
  title: 'Swarm Trainer | ByeBut',
  description: 'Gamificación del enjambre - Leaderboard, niveles y logros de agentes',
};

// Datos vivos del trainer: nunca prerender en build — el fetch a
// /api/swarm-trainer pega contra :3100 y durante `next build` el dev
// server puede estar caído/wedged → page-data timeout y build fallido.
export const dynamic = 'force-dynamic';

interface LeaderboardEntry {
  rank: number;
  agent_name: string;
  xp: number;
  level: number;
  success_rate: number;
  total_trainings: number;
  xp_value_usd?: number;
  xp_value_btc?: number;
  xp_value_eth?: number;
  xp_value_sol?: number;
  xp_value_gold?: number;
}

interface AgentLevel {
  agent_name: string;
  xp: number;
  level: number;
  xp_to_next_level: number;
  total_trainings: number;
  successful_trainings: number;
  current_streak: number;
  longest_streak: number;
  xp_value_usd?: number;
  xp_value_btc?: number;
  xp_value_eth?: number;
  xp_value_sol?: number;
  xp_value_gold?: number;
}

interface Achievement {
  id: string;
  name: string;
  description: string;
  xp_reward: number;
  unlocked_at: string;
  agent_name: string;
}

interface PriceRates {
  btc_usd: number;
  eth_usd: number;
  sol_usd: number;
  gold_usd_per_gram: number;
  usd_per_xp: number;
  fetched_at: string;
  source: string;
}

interface TrainingSession {
  session_id: string;
  task: { task_type: string; difficulty: number; xp_reward: number };
  proposer_agent: string;
  verifier_agents: string[];
  final_verdict: string | null;
  xp_awarded: Record<string, number>;
  completed_at: string | null;
  duration_ms: number | null;
}

interface SwarmOverview {
  agents_registered: number;
  executions_observed: number;
  agents_with_telemetry: number;
  contracts_count: number;
  duo_pairs_count: number;
  timestamp: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3100';

async function getGamificationData() {
  try {
    const response = await fetch(`${BASE_URL}/api/swarm-trainer?endpoint=gamification`, {
      next: { revalidate: 30 },
    });
    if (!response.ok) throw new Error('Failed to fetch');
    return await response.json();
  } catch (error) {
    console.error('Error fetching gamification data:', error);
    return { leaderboard: [], agent_levels: [], achievements: [], rates: null };
  }
}

async function getTrainerStatus() {
  try {
    const response = await fetch(`${BASE_URL}/api/swarm-trainer?endpoint=status`, {
      next: { revalidate: 30 },
    });
    if (!response.ok) throw new Error('Failed to fetch');
    return await response.json();
  } catch (error) {
    console.error('Error fetching trainer status:', error);
    return { is_running: false, total_sessions: 0 };
  }
}

async function getHistory() {
  try {
    const response = await fetch(`${BASE_URL}/api/swarm-trainer?endpoint=history`, {
      next: { revalidate: 30 },
    });
    if (!response.ok) throw new Error('Failed to fetch');
    return await response.json();
  } catch (error) {
    console.error('Error fetching history:', error);
    return { count: 0, sessions: [] };
  }
}

async function getOverview() {
  try {
    const response = await fetch(`${BASE_URL}/api/swarm-trainer?endpoint=overview`, {
      next: { revalidate: 30 },
    });
    if (!response.ok) throw new Error('Failed to fetch');
    return await response.json();
  } catch (error) {
    console.error('Error fetching overview:', error);
    return null;
  }
}

// Valores monetarios: prefiere los calculados por el sidecar (precios live),
// fallback a tasa fija si el campo no viene.
function xpValues(entry: {
  xp: number;
  xp_value_usd?: number;
  xp_value_btc?: number;
  xp_value_eth?: number;
  xp_value_sol?: number;
  xp_value_gold?: number;
}) {
  if (entry.xp_value_usd !== undefined) {
    return {
      usd: entry.xp_value_usd,
      btc: entry.xp_value_btc ?? 0,
      eth: entry.xp_value_eth ?? 0,
      sol: entry.xp_value_sol ?? 0,
      gold: entry.xp_value_gold ?? 0,
    };
  }
  const usd = entry.xp * 0.01;
  return { usd, btc: usd / 100000, eth: usd / 3500, sol: usd / 200, gold: usd / 80 };
}

export default async function SwarmTrainerPage() {
  const [gamification, status, history, overview] = await Promise.all([
    getGamificationData(),
    getTrainerStatus(),
    getHistory(),
    getOverview(),
  ]);

  const leaderboard: LeaderboardEntry[] = gamification.leaderboard || [];
  const agentLevels: AgentLevel[] = gamification.agent_levels || [];
  const achievements: Achievement[] = gamification.achievements || [];
  const rates: PriceRates | null = gamification.rates || null;
  const sessions: TrainingSession[] = (history.sessions || []).slice(-8).reverse();
  const lastSession = status.last_session || null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      {/* Background: imagen sutil + gradiente + patrón */}
      <div
        className="absolute inset-0 opacity-[0.07] bg-cover bg-center"
        style={{ backgroundImage: "url('/images/brand/quantum-hand-atom.jpg')" }}
      />
      <div className="absolute inset-0 opacity-10">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4xIj48cGF0aCBkPSJNMzYgMzRjMC0xLjEtLjktMi0yLTJzLTIgLjktMiAycCAxLjkgMiAyIDItLjkgMi0yeiIvPjwvZz48L2c+PC9zdmc+')] bg-repeat"></div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-slate-900/60 pointer-events-none" />

      <div className="container mx-auto py-8 space-y-8 relative z-10">
        {/* Header with Gradient */}
        <div className="flex items-center justify-between bg-gradient-to-r from-purple-600/20 to-blue-600/20 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
          <div>
            <h1 className="text-4xl font-bold flex items-center gap-3 bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">
              <Trophy className="h-10 w-10 text-yellow-500" />
              Swarm Trainer
            </h1>
            <p className="text-muted-foreground mt-2">
              Sistema de auto-entrenamiento continuo con gamificación
            </p>
          </div>
          <Badge
            variant={status.is_running ? 'default' : 'secondary'}
            className={`text-lg px-4 py-2 ${status.is_running ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-gray-500/20 text-gray-400 border-gray-500/30'}`}
          >
            {status.is_running ? '🟢 Activo' : '⚪ Inactivo'}
          </Badge>
        </div>

        {/* Stats Overview with Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 2xl:grid-cols-6 gap-4">
          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">Sesiones Totales</CardTitle>
              <TrendingUp className="h-4 w-4 text-purple-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{status.total_sessions || 0}</div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">
                Agentes en Telemetría
              </CardTitle>
              <Activity className="h-4 w-4 text-cyan-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">
                {overview?.agents_with_telemetry ?? agentLevels.length}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">
                Agentes Registrados
              </CardTitle>
              <Radio className="h-4 w-4 text-green-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">
                {overview?.agents_registered ?? 'N/A'}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">Ejecuciones</CardTitle>
              <Activity className="h-4 w-4 text-blue-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">
                {overview?.executions_observed ?? 'N/A'}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">Top Nivel</CardTitle>
              <Award className="h-4 w-4 text-orange-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">
                {leaderboard.length > 0 ? `Nivel ${leaderboard[0].level}` : 'N/A'}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-white/80">Intervalo</CardTitle>
              <Clock className="h-4 w-4 text-blue-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">
                {status.training_interval_secs
                  ? `${Math.round(status.training_interval_secs / 60)}min`
                  : 'N/A'}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Gráficas en tiempo real + controles interactivos */}
        <SwarmTrainerLive />

        {/* Última sesión + Tasas de mercado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="bg-white/5 backdrop-blur-sm border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white">
                <Clock className="h-5 w-5 text-cyan-400" />
                Última Sesión de Entrenamiento
              </CardTitle>
            </CardHeader>
            <CardContent>
              {lastSession ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-white/60">Sesión</span>
                    <span className="text-white font-mono text-xs">{lastSession.session_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/60">Tipo</span>
                    <Badge
                      variant="secondary"
                      className="bg-purple-500/20 text-purple-300 border-purple-500/30"
                    >
                      {lastSession.task_type}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/60">Proposer</span>
                    <span className="text-white">{lastSession.proposer}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/60">Veredicto</span>
                    <span
                      className={`flex items-center gap-1 ${lastSession.verdict === 'approve' ? 'text-green-400' : 'text-red-400'}`}
                    >
                      {lastSession.verdict === 'approve' ? (
                        <CheckCircle className="h-4 w-4" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                      {lastSession.verdict || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/60">Completada</span>
                    <span className="text-white/80">
                      {lastSession.completed_at
                        ? new Date(lastSession.completed_at).toLocaleString('es-UY')
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-white/60 text-sm">Sin sesiones registradas todavía.</p>
              )}
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white">
                <Coins className="h-5 w-5 text-yellow-400" />
                Tasación de XP — Precios de Mercado
              </CardTitle>
              <CardDescription className="text-white/60">
                {rates
                  ? `Fuente: ${rates.source === 'live' ? 'Binance + gold-api (live)' : 'fallback simulado'} · 1 XP = ${rates.usd_per_xp} USD`
                  : 'Cargando tasas...'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {rates ? (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-white/5 rounded-lg p-3">
                    <div className="text-white/60 text-xs">BTC/USD</div>
                    <div className="text-white font-bold">
                      ${rates.btc_usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3">
                    <div className="text-white/60 text-xs">ETH/USD</div>
                    <div className="text-white font-bold">
                      ${rates.eth_usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3">
                    <div className="text-white/60 text-xs">SOL/USD</div>
                    <div className="text-white font-bold">
                      ${rates.sol_usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-lg p-3">
                    <div className="text-white/60 text-xs">Oro/g</div>
                    <div className="text-white font-bold">
                      ${rates.gold_usd_per_gram.toFixed(2)}
                    </div>
                  </div>
                  <div className="col-span-2 text-white/50 text-xs">
                    Actualizado: {new Date(rates.fetched_at).toLocaleString('es-UY')}
                  </div>
                </div>
              ) : (
                <p className="text-white/60 text-sm">Sin datos de tasas todavía.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Leaderboard */}
        <Card className="bg-white/5 backdrop-blur-sm border-white/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-white">
              <Trophy className="h-5 w-5 text-yellow-500" />
              Leaderboard
            </CardTitle>
            <CardDescription className="text-white/60">
              Ranking de agentes por XP y rendimiento
            </CardDescription>
          </CardHeader>
          <CardContent>
            {leaderboard.length === 0 ? (
              <div className="text-center py-8">
                <Trophy className="h-16 w-16 text-white/20 mx-auto mb-4" />
                <p className="text-white/60">
                  No hay datos de entrenamiento aún. El trainer comenzará pronto.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {leaderboard.map((entry, index) => {
                  const values = xpValues(entry);
                  return (
                    <div
                      key={entry.agent_name}
                      className="flex items-center justify-between p-4 bg-white/5 backdrop-blur-sm border border-white/10 rounded-lg hover:bg-white/10 transition-all duration-300 hover:scale-[1.02]"
                      style={{ animationDelay: `${index * 100}ms` }}
                    >
                      <div className="flex items-center gap-4">
                        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 text-white font-bold text-lg shadow-lg">
                          #{entry.rank}
                        </div>
                        <div>
                          <div className="font-semibold text-white">{entry.agent_name}</div>
                          <div className="text-sm text-white/60">
                            {entry.total_trainings} entrenamientos
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <div className="font-bold text-lg text-white">{entry.xp} XP</div>
                          <div className="text-sm text-white/60">Nivel {entry.level}</div>
                          {/* Valores monetarios (tasas live del sidecar) */}
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                            <span className="text-green-400 flex items-center gap-1">
                              <DollarSign className="h-3 w-3" />${values.usd.toFixed(2)}
                            </span>
                            <span className="text-orange-400 flex items-center gap-1">
                              <Coins className="h-3 w-3" />
                              {values.btc.toFixed(8)} BTC
                            </span>
                            <span className="text-blue-400 flex items-center gap-1">
                              <Coins className="h-3 w-3" />
                              {values.eth.toFixed(6)} ETH
                            </span>
                            <span className="text-purple-400 flex items-center gap-1">
                              <Coins className="h-3 w-3" />
                              {values.sol.toFixed(4)} SOL
                            </span>
                            <span className="text-yellow-400 flex items-center gap-1">
                              <Gem className="h-3 w-3" />
                              {values.gold.toFixed(4)}g
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-white">
                            {(entry.success_rate * 100).toFixed(1)}%
                          </div>
                          <div className="text-sm text-white/60">Éxito</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Agent Levels */}
        <Card className="bg-white/5 backdrop-blur-sm border-white/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-white">
              <Star className="h-5 w-5 text-yellow-500" />
              Niveles de Agentes
            </CardTitle>
            <CardDescription className="text-white/60">
              Progreso y estadísticas de cada agente
            </CardDescription>
          </CardHeader>
          <CardContent>
            {agentLevels.length === 0 ? (
              <div className="text-center py-8">
                <Star className="h-16 w-16 text-white/20 mx-auto mb-4" />
                <p className="text-white/60">No hay datos de agentes aún.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {agentLevels.map((agent, index) => {
                  const values = xpValues(agent);
                  return (
                    <Card
                      key={agent.agent_name}
                      className="p-4 bg-white/5 backdrop-blur-sm border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105"
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-semibold text-white">{agent.agent_name}</h3>
                          <Badge
                            variant="secondary"
                            className="bg-purple-500/20 text-purple-300 border-purple-500/30"
                          >
                            Nivel {agent.level}
                          </Badge>
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm text-white/80">
                            <span>XP: {agent.xp}</span>
                            <span>Próximo: {agent.xp_to_next_level}</span>
                          </div>
                          <Progress
                            value={(agent.xp / agent.xp_to_next_level) * 100}
                            className="bg-white/10"
                          />
                        </div>
                        {/* Valores monetarios (tasas live del sidecar) */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-green-400 flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />${values.usd.toFixed(2)}
                          </span>
                          <span className="text-orange-400 flex items-center gap-1">
                            <Coins className="h-3 w-3" />
                            {values.btc.toFixed(8)} BTC
                          </span>
                          <span className="text-blue-400 flex items-center gap-1">
                            <Coins className="h-3 w-3" />
                            {values.eth.toFixed(6)} ETH
                          </span>
                          <span className="text-purple-400 flex items-center gap-1">
                            <Coins className="h-3 w-3" />
                            {values.sol.toFixed(4)} SOL
                          </span>
                          <span className="text-yellow-400 flex items-center gap-1">
                            <Gem className="h-3 w-3" />
                            {values.gold.toFixed(4)}g
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm text-white/80">
                          <div>
                            <span className="text-white/60">Total:</span> {agent.total_trainings}
                          </div>
                          <div>
                            <span className="text-white/60">Éxitos:</span>{' '}
                            {agent.successful_trainings}
                          </div>
                          <div>
                            <span className="text-white/60">Racha:</span> {agent.current_streak}
                          </div>
                          <div>
                            <span className="text-white/60">Mejor:</span> {agent.longest_streak}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sesiones recientes + Logros */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="bg-white/5 backdrop-blur-sm border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white">
                <Activity className="h-5 w-5 text-green-400" />
                Sesiones Recientes
              </CardTitle>
              <CardDescription className="text-white/60">
                Últimas {sessions.length} sesiones del trainer
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="text-white/60 text-sm">Sin sesiones registradas todavía.</p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.session_id}
                      className="flex items-center justify-between p-3 bg-white/5 border border-white/10 rounded-lg text-sm hover:bg-white/10 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {s.final_verdict === 'approve' ? (
                          <CheckCircle className="h-4 w-4 text-green-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-400" />
                        )}
                        <div>
                          <div className="text-white font-medium">{s.task.task_type}</div>
                          <div className="text-white/50 text-xs">{s.proposer_agent}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-white/80 text-xs">
                          {s.completed_at
                            ? new Date(s.completed_at).toLocaleTimeString('es-UY')
                            : '—'}
                        </div>
                        <div className="text-white/50 text-xs">
                          {s.duration_ms ? `${(s.duration_ms / 1000).toFixed(1)}s` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-white/5 backdrop-blur-sm border-white/10">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white">
                <Award className="h-5 w-5 text-yellow-400" />
                Logros del Enjambre
              </CardTitle>
              <CardDescription className="text-white/60">
                {achievements.length} logro(s) desbloqueado(s)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {achievements.length === 0 ? (
                <p className="text-white/60 text-sm">Ningún logro desbloqueado todavía.</p>
              ) : (
                <div className="space-y-2">
                  {achievements
                    .slice(-8)
                    .reverse()
                    .map((a) => (
                      <div
                        key={`${a.id}-${a.agent_name}`}
                        className="flex items-center justify-between p-3 bg-white/5 border border-white/10 rounded-lg text-sm hover:bg-white/10 transition-colors"
                      >
                        <div>
                          <div className="text-white font-medium">{a.name}</div>
                          <div className="text-white/50 text-xs">{a.description}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-yellow-400 text-xs font-bold">+{a.xp_reward} XP</div>
                          <div className="text-white/50 text-xs">{a.agent_name}</div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
