'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import {
  Users,
  Copy,
  Check,
  Gift,
  Share2,
  TrendingUp,
  Coins,
  Leaf,
  ShieldCheck,
  ExternalLink,
  Loader2,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui';
import Link from 'next/link';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ReferralStats {
  totalReferrals: number;
  activeReferrals: number;
  tokensEarned: number;
  bonusDaysEarned: number;
  ecoSproutsEarned: number;
}

interface ReferralTier {
  name: string;
  referrals: number;
  reward: string;
  completed: boolean;
}

interface RecentReferral {
  id: string;
  label: string;
  status: string;
  tokensAwarded: number;
  bonusDays: number;
  ecoSprouts: number;
  createdAt: string;
}

interface ReferralData {
  referralCode: string;
  referralLink: string;
  stats: ReferralStats;
  recentReferrals: RecentReferral[];
  tiers: ReferralTier[];
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon: Icon,
  sub,
  color = 'emerald',
}: {
  label: string;
  value: string | number;
  icon: React.FC<{ className?: string }>;
  sub?: string;
  color?: 'emerald' | 'amber' | 'cyan';
}) {
  const palette = {
    emerald: 'text-emerald-400 bg-emerald-950/40 border-emerald-800/40',
    amber: 'text-amber-400 bg-amber-950/30 border-amber-800/40',
    cyan: 'text-cyan-400 bg-cyan-950/30 border-cyan-800/40',
  };
  return (
    <div className={`rounded-2xl border p-5 backdrop-blur-sm ${palette[color]}`}>
      <div className="flex items-center gap-2.5 mb-3">
        <Icon className="w-4 h-4" />
        <span className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</span>
      </div>
      <p className="text-3xl font-black text-white">{value}</p>
      {sub && <p className="text-xs opacity-60 mt-1">{sub}</p>}
    </div>
  );
}

function TierRow({ tier, current }: { tier: ReferralTier; current: number }) {
  const progress = Math.min(100, Math.round((current / tier.referrals) * 100));
  return (
    <div
      className={`relative overflow-hidden rounded-xl border p-4 transition-all ${
        tier.completed
          ? 'border-emerald-600/60 bg-emerald-950/30'
          : 'border-slate-700/60 bg-slate-900/40'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {tier.completed ? (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Zap className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <span
            className={`font-bold text-sm ${tier.completed ? 'text-emerald-300' : 'text-slate-300'}`}
          >
            {tier.name}
          </span>
          <span className="text-xs text-slate-500 font-medium">{tier.referrals} referidos</span>
        </div>
        <span
          className={`text-xs font-bold ${tier.completed ? 'text-emerald-400' : 'text-slate-400'}`}
        >
          {tier.reward}
        </span>
      </div>
      {!tier.completed && (
        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#238636] to-[#10B981] rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ReferralsPage() {
  const { isAuthenticated, session } = useAuthStore();
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReferralData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchReferralData = useCallback(async () => {
    const token =
      session?.access_token ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('auth_token') || localStorage.getItem('token')
        : null);

    if (!token) {
      setError('Sin sesión activa');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/referrals', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
      if (!res.ok) throw new Error((await res.json()).message || 'Error al cargar referidos');
      const json = await res.json();
      setData(json);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudieron cargar los datos de referidos';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (isAuthenticated) fetchReferralData();
    else setLoading(false);
  }, [isAuthenticated, fetchReferralData]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D1117]">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder a referidos</p>
          <Link href="/auth" className="text-emerald-400 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  const referralLink = data?.referralLink || 'https://byebut.com';
  const referralCode = data?.referralCode || '';
  const stats = data?.stats;
  const tiers = data?.tiers || [];
  const recentReferrals = data?.recentReferrals || [];

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const shareUrl = encodeURIComponent(referralLink);
  const shareText = encodeURIComponent(
    '¡Te invito a ByeBut – bienestar digital y control parental con IA! Regístrate y obtén 30 días VIP + 50 tokens $BYE de regalo 🌱'
  );

  return (
    <div className="min-h-screen bg-[#0D1117] py-8 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/50 border border-emerald-700/40 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-3">
            <Gift className="w-3.5 h-3.5" />
            Ganar-Ganar
          </div>
          <h1 className="text-3xl font-black text-white mb-2">Programa de Referidos</h1>
          <p className="text-slate-400">
            Invita amigos y <span className="text-emerald-400 font-semibold">ambos ganan</span>: 30
            días VIP, tokens $BYE y Brotes Ecológicos
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-800/40 bg-rose-950/20 p-6 text-rose-300 text-sm">
            {error}
          </div>
        ) : (
          <>
            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <StatCard
                label="Referidos"
                value={stats?.totalReferrals ?? 0}
                icon={Users}
                sub={`${stats?.activeReferrals ?? 0} activos`}
                color="emerald"
              />
              <StatCard
                label="Tokens $BYE"
                value={stats?.tokensEarned?.toFixed(0) ?? '0'}
                icon={Coins}
                sub="ganados por referidos"
                color="amber"
              />
              <StatCard
                label="Días VIP"
                value={stats?.bonusDaysEarned ?? 0}
                icon={ShieldCheck}
                sub={`${stats?.ecoSproutsEarned ?? 0} Brotes ECO`}
                color="cyan"
              />
            </div>

            {/* Referral Link Card */}
            <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 backdrop-blur p-6 mb-6">
              <div className="flex items-center gap-2.5 mb-4">
                <Share2 className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-bold text-white">Tu enlace de invitación</h2>
              </div>

              <div className="flex gap-2 mb-4">
                <div className="flex-1 flex items-center gap-2 px-4 py-2.5 bg-[#0D1117] border border-slate-700 rounded-xl text-sm text-slate-300 font-mono overflow-hidden">
                  <span className="truncate">{referralLink}</span>
                </div>
                <Button
                  onClick={handleCopyLink}
                  className="shrink-0 bg-gradient-to-r from-[#1A5F1A] to-[#10B981] hover:opacity-90 text-white font-bold text-sm px-4 py-2.5 rounded-xl flex items-center gap-2 transition-all"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" /> Copiar
                    </>
                  )}
                </Button>
              </div>

              {/* Share Shortcuts */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/?text=${shareText}%20${shareUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-green-950/40 border border-green-700/40 text-green-400 hover:bg-green-950/60 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" /> WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-800/60 border border-slate-700/40 text-slate-300 hover:bg-slate-800 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" /> X / Twitter
                </a>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-950/30 border border-blue-700/40 text-blue-400 hover:bg-blue-950/50 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" /> LinkedIn
                </a>
              </div>

              <p className="text-xs text-slate-500 mt-4">
                Código único:{' '}
                <span className="font-mono text-slate-300 font-semibold">{referralCode}</span> ·
                Cuando alguien se registre con tu enlace,{' '}
                <span className="text-emerald-400">ambos reciben recompensas automáticamente</span>.
              </p>
            </div>

            {/* How it works */}
            <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 backdrop-blur p-6 mb-6">
              <h2 className="text-base font-bold text-white mb-4">
                ¿Cómo funciona el Ganar-Ganar?
              </h2>
              <div className="space-y-4">
                {[
                  {
                    n: 1,
                    title: 'Compartes tu enlace único',
                    desc: 'Envía tu enlace a amigos, familia o en redes sociales. El código se preserva aunque naveguen antes de registrarse.',
                  },
                  {
                    n: 2,
                    title: 'Tu amigo se registra',
                    desc: 'Al registrarse recibe automáticamente 30 días VIP gratis (en lugar de 7) + 50 tokens $BYE + 25 Brotes Ecológicos.',
                  },
                  {
                    n: 3,
                    title: 'Tú también ganas',
                    desc: 'Obtienes +30 días de extensión VIP, +100 tokens $BYE y +25 Brotes Ecológicos. Sin límite de referidos.',
                  },
                ].map(({ n, title, desc }) => (
                  <div key={n} className="flex gap-4">
                    <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-[#238636] to-[#10B981] flex items-center justify-center text-white font-black text-sm">
                      {n}
                    </div>
                    <div>
                      <p className="font-bold text-slate-200 text-sm">{title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tier progress */}
            <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 backdrop-blur p-6 mb-6">
              <div className="flex items-center gap-2.5 mb-4">
                <TrendingUp className="w-4 h-4 text-amber-400" />
                <h2 className="text-base font-bold text-white">Niveles de Recompensa</h2>
              </div>
              <div className="space-y-3">
                {tiers.map((tier) => (
                  <TierRow key={tier.name} tier={tier} current={stats?.totalReferrals ?? 0} />
                ))}
              </div>
            </div>

            {/* Recent Referrals */}
            <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 backdrop-blur p-6">
              <h2 className="text-base font-bold text-white mb-4">Referidos Recientes</h2>
              {recentReferrals.length === 0 ? (
                <div className="text-center py-10">
                  <Users className="w-12 h-12 text-slate-700 mx-auto mb-4" />
                  <p className="text-slate-500 font-semibold">Aún no tienes referidos</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Comparte tu enlace y empieza a ganar recompensas
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentReferrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-800/50 border border-slate-700/40"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center">
                          <Users className="w-4 h-4 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-200">{ref.label}</p>
                          <p className="text-xs text-slate-500">
                            {new Date(ref.createdAt).toLocaleDateString('es-AR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="hidden sm:flex items-center gap-1 text-xs text-amber-400 font-semibold">
                          <Coins className="w-3.5 h-3.5" />+{ref.tokensAwarded} $BYE
                        </span>
                        <span className="hidden sm:flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                          <Leaf className="w-3.5 h-3.5" />+{ref.ecoSprouts}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            ref.status === 'active' || ref.status === 'rewarded'
                              ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-800/40'
                              : 'bg-slate-800 text-slate-500 border border-slate-700'
                          }`}
                        >
                          {ref.status === 'active'
                            ? 'Activo'
                            : ref.status === 'rewarded'
                              ? 'Recompensado'
                              : ref.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
