'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Tv,
  Smartphone,
  Leaf,
  Gem,
  Brain,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Coins,
  Zap,
  Lock,
  Unlock,
  Layers,
  ChevronRight,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { useContextTheme } from '@/contexts/context-theme';
import { authenticatedFetch } from '@/lib/api';
import { useAuthStore } from '@/contexts/auth-store';

interface EcosystemGatewayProps {
  userName?: string;
  tenantId?: string;
  onNavigateToPanel?: (panel: string) => void;
}

export default function ByeButEcosystemGateway({
  userName = 'Usuario',
  tenantId,
  onNavigateToPanel,
}: EcosystemGatewayProps) {
  const { config, setContext } = useContextTheme();
  const { user } = useAuthStore();
  const role = user?.app_metadata?.role as string | undefined;
  const isInternalAdmin = role === 'admin' || role === 'super_admin';
  // Estado honesto: arranca en cero y se llena solo con datos reales del backend.
  const [stats, setStats] = useState({
    activeScreens: 0,
    hoursOffToday: 0,
    co2AvoidedKg: 0,
    energySavedWh: 0,
    dailyYieldUSD: 0,
    treesEquivalent: 0,
    swarmDecisionsCount: 0,
    topMinerLabel: 'Sin miners',
  });
  const [activeStep, setActiveStep] = useState<number>(1);

  // Fetch telemetría real: dashboard stats (user-scoped) + nft stats.
  useEffect(() => {
    async function loadTelemetry() {
      try {
        const [dashRes, nftRes] = await Promise.all([
          authenticatedFetch('/api/v1/dashboard/stats').catch(() => null),
          authenticatedFetch('/api/v1/nft/stats').catch(() => null),
        ]);
        if (dashRes?.ok) {
          const d = await dashRes.json();
          setStats((prev) => ({
            ...prev,
            activeScreens: d?.devices?.online ?? prev.activeScreens,
            co2AvoidedKg: d?.carbon?.weekKg ?? prev.co2AvoidedKg,
          }));
        }
        if (nftRes?.ok) {
          const d = await nftRes.json();
          const s = d?.stats ?? d?.data?.stats ?? d?.data ?? {};
          setStats((prev) => ({
            ...prev,
            dailyYieldUSD: s.totalYieldUSD ? s.totalYieldUSD / 30 : prev.dailyYieldUSD,
            treesEquivalent: s.equivalentTreesPlanted ?? prev.treesEquivalent,
            co2AvoidedKg: s.totalCO2AvoidedKg ?? prev.co2AvoidedKg,
          }));
        }
      } catch {
        // Backend no disponible: quedan los zeros honestos.
      }
    }
    loadTelemetry();
  }, []);

  const chainSteps = [
    {
      step: 1,
      id: 'devices',
      title: '1. Bienestar & Pantallas',
      badge: 'El Núcleo',
      desc: 'Gestión inteligente de celulares, tablets y Smart TVs familiares o corporativas.',
      icon: Smartphone,
      color: 'from-blue-600 to-cyan-600',
      borderColor: 'border-blue-500/40',
      badgeColor: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      highlight: `${stats.activeScreens} Pantallas Activas`,
      subHighlight: `${stats.hoursOffToday}h desconexión hoy`,
      actionLabel: 'Controlar Pantallas',
      panel: 'smart-tv',
    },
    {
      step: 2,
      id: 'co2',
      title: '2. Telemetría & CO₂',
      badge: 'Prueba Real IEA',
      desc: 'Cada minuto desconectado ahorra energía real (Wh) y reduce emisiones auditables.',
      icon: Leaf,
      color: 'from-emerald-600 to-teal-600',
      borderColor: 'border-emerald-500/40',
      badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      highlight: `+${stats.co2AvoidedKg} kg CO₂ Auditado`,
      subHighlight: `≈ ${stats.treesEquivalent} Árboles equivalentes 🌲`,
      actionLabel: 'Ver Huella & Certificados',
      panel: 'co2',
    },
    {
      step: 3,
      id: 'nft',
      title: '3. Proof of Disconnect (PoD)',
      badge: 'Sin Humo • On-Chain',
      desc: 'Tus sesiones se certifican y generan yield respaldado por reducción energética.',
      icon: Gem,
      color: 'from-amber-600 to-yellow-600',
      borderColor: 'border-amber-500/40',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      highlight: `+$${stats.dailyYieldUSD} USD / día`,
      subHighlight: stats.topMinerLabel,
      actionLabel: 'Marketplace & Yield',
      panel: 'nft',
    },
    {
      step: 4,
      id: 'agent',
      title: '4. Swarm AI & Automatización',
      badge: 'Serie A+++',
      desc: 'El agente orquesta límites, horarios de descanso y reportes ejecutivos sin fricción.',
      icon: Brain,
      color: 'from-purple-600 to-indigo-600',
      borderColor: 'border-purple-500/40',
      badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      highlight: `${stats.swarmDecisionsCount} Decisiones AI`,
      subHighlight: 'Enforcement autónomo',
      actionLabel: 'Dashboard Ejecutivo',
      panel: 'executive',
    },
  ];

  return (
    <section className="relative rounded-3xl bg-[#0D1117]/95 border border-[#1A5F1A]/40 shadow-2xl p-6 sm:p-8 overflow-hidden text-slate-100 font-sans select-none">
      {/* Background ambient lighting */}
      <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#238636]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header bar of the gateway */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1A5F1A]/30 border border-[#10B981]/30 text-[#10B981] text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#C9A227]" />
            Flujo Unificado • Serie A+++
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2">
            El Eslabón de Valor ByeBut
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
            Desde la pausa de una pantalla hasta la reducción de huella de carbono y su
            certificación on-chain. Todo concatenado, automático y transparente.
          </p>
        </div>

        {/* Quick action: ir a gestionar dispositivos reales (interno) */}
        {isInternalAdmin && (
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/admin/internal/devices"
              className="px-4 py-2.5 bg-gradient-to-r from-[#1A5F1A] via-[#238636] to-[#10B981] hover:opacity-95 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-950/50 transition-all flex items-center gap-2 hover:scale-105 active:scale-95"
            >
              <Zap className="w-4 h-4 text-[#C9A227]" />
              <span>Gestionar Dispositivos</span>
            </Link>
          </div>
        )}
      </div>

      {/* 4 Connected Links Flow Cards */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
        {chainSteps.map((item, idx) => {
          const Icon = item.icon;
          const isCurrent = activeStep === item.step;

          return (
            <div
              key={item.id}
              onClick={() => setActiveStep(item.step)}
              className={`relative rounded-2xl p-5 border transition-all duration-300 flex flex-col justify-between cursor-pointer group ${
                isCurrent
                  ? `${item.borderColor} bg-[#161B22] shadow-xl scale-[1.02]`
                  : 'border-slate-800/80 bg-[#161B22]/60 hover:border-slate-700 hover:bg-[#161B22]'
              }`}
            >
              {/* Card Top */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${item.badgeColor}`}
                  >
                    {item.badge}
                  </span>
                  <div
                    className={`p-2 rounded-xl bg-gradient-to-br ${item.color} text-white shadow-md`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                <h3 className="text-base font-black text-white mb-1 group-hover:text-emerald-400 transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">{item.desc}</p>
              </div>

              {/* Card Bottom Stats & Navigation */}
              <div className="pt-3 border-t border-slate-800/60">
                <div className="mb-3">
                  <p className="text-sm font-black text-white font-mono">{item.highlight}</p>
                  <p className="text-[11px] text-emerald-400 font-semibold">{item.subHighlight}</p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onNavigateToPanel) {
                      onNavigateToPanel(item.panel);
                    } else if (item.panel === 'nft') {
                      window.location.href = '/dashboard/nft';
                    } else if (item.panel === 'smart-tv') {
                      window.location.href = '/tv';
                    }
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center justify-between group-hover:bg-[#1A5F1A] group-hover:text-white"
                >
                  <span>{item.actionLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Summary Bar */}
      <div className="relative z-10 mt-6 p-4 rounded-2xl bg-[#161B22]/80 border border-[#1A5F1A]/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#1A5F1A]/40 border border-[#10B981]/30 flex items-center justify-center text-[#10B981]">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="font-bold text-white">Garantía de Telemetría Real • Cero Humo</p>
            <p className="text-[11px] text-slate-400">
              Cada dato de CO₂ y yield proviene exclusivamente de sesiones auditadas en tus
              dispositivos y Smart TVs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/nft"
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition-all flex items-center gap-1.5"
          >
            <Gem className="w-3.5 h-3.5 text-[#C9A227]" />
            <span>Ver Miners</span>
          </Link>
          <Link
            href="/tv"
            target="_blank"
            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black transition-all flex items-center gap-1.5"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>App TV</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
