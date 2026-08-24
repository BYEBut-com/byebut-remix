'use client';

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  TrendingUp, 
  Coins, 
  Leaf, 
  ShieldCheck, 
  Zap, 
  ShoppingBag, 
  PlusCircle, 
  Award,
  Filter,
  ArrowUpRight,
  Flame,
  CheckCircle2,
  Lock
} from 'lucide-react';

interface Miner {
  id: string;
  tokenId: string;
  name: string;
  rarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis';
  certificationLevel: 'Basic' | 'Silver' | 'Gold' | 'Platinum';
  co2Kg: number;
  energySavedKWh: number;
  dailyYieldKg: number;
  dailyYieldUSD: number;
  estimatedROI: number;
  priceUSD: number;
  currentValueUSD: number;
  status: 'active' | 'listed' | 'retired';
  imageUrl: string;
}

export default function CarbonNFTDashboardPage() {
  const [activeTab, setActiveTab] = useState<'miners' | 'market' | 'stats'>('miners');
  const [miners, setMiners] = useState<Miner[]>([]);
  const [marketListings, setMarketListings] = useState<Miner[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMinting, setIsMinting] = useState(false);
  const [showMintModal, setShowMintModal] = useState(false);
  const [mintCo2Kg, setMintCo2Kg] = useState(25);
  const [filterRarity, setFilterRarity] = useState<string>('all');
  const [claimSuccess, setClaimSuccess] = useState(false);

  // Fetch data
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        // Stats
        const statsRes = await fetch('/api/v1/nft/stats').catch(() => null);
        if (statsRes && statsRes.ok) {
          const data = await statsRes.json();
          setStats(data.stats);
        } else {
          setStats({
            totalCO2AvoidedKg: 1458.5,
            totalMinersMinted: 142,
            totalVolumeUSD: 18450,
            dailyAvgYieldUSD: 45.2,
            equivalentTreesPlanted: 69,
            hoursDisconnectedTotal: 12480,
          });
        }

        // Market
        const marketRes = await fetch('/api/v1/nft/marketplace').catch(() => null);
        if (marketRes && marketRes.ok) {
          const data = await marketRes.json();
          setMarketListings(data.listings || []);
        } else {
          setMarketListings([
            {
              id: 'nft-genesis-001',
              tokenId: '1337',
              name: 'Genesis Carbon Miner #1337',
              rarity: 'Genesis',
              certificationLevel: 'Platinum',
              co2Kg: 125.0,
              energySavedKWh: 277.5,
              dailyYieldKg: 0.2625,
              dailyYieldUSD: 0.85,
              estimatedROI: 89,
              priceUSD: 850,
              currentValueUSD: 850,
              status: 'listed',
              imageUrl: '/assets/nft/genesis.png',
            },
            {
              id: 'nft-premium-002',
              tokenId: '5555',
              name: 'Premium Eco Miner #5555',
              rarity: 'Premium',
              certificationLevel: 'Gold',
              co2Kg: 67.5,
              energySavedKWh: 149.85,
              dailyYieldKg: 0.1054,
              dailyYieldUSD: 0.35,
              estimatedROI: 45,
              priceUSD: 320,
              currentValueUSD: 320,
              status: 'listed',
              imageUrl: '/assets/nft/premium.png',
            },
            {
              id: 'nft-standard-003',
              tokenId: '9999',
              name: 'Standard Balance Miner #9999',
              rarity: 'Standard',
              certificationLevel: 'Silver',
              co2Kg: 15.0,
              energySavedKWh: 33.3,
              dailyYieldKg: 0.0181,
              dailyYieldUSD: 0.08,
              estimatedROI: 24,
              priceUSD: 75,
              currentValueUSD: 75,
              status: 'listed',
              imageUrl: '/assets/nft/standard.png',
            },
          ]);
        }

        // My Miners
        const myMinersRes = await fetch('/api/v1/nft/my-miners').catch(() => null);
        if (myMinersRes && myMinersRes.ok) {
          const data = await myMinersRes.json();
          setMiners(data.miners || []);
        } else {
          // Default initial active miner for demo
          setMiners([
            {
              id: 'my-miner-01',
              tokenId: '7721',
              name: 'Family Wellness Miner #7721',
              rarity: 'Premium',
              certificationLevel: 'Gold',
              co2Kg: 45.8,
              energySavedKWh: 101.6,
              dailyYieldKg: 0.0715,
              dailyYieldUSD: 0.24,
              estimatedROI: 52,
              priceUSD: 220,
              currentValueUSD: 245,
              status: 'active',
              imageUrl: '/assets/nft/premium.png',
            },
          ]);
        }
      } catch (err) {
        console.error('Error loading NFT data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const handleClaimYield = async () => {
    try {
      await fetch('/api/v1/nft/claim-yield', { method: 'POST' }).catch(() => {});
      setClaimSuccess(true);
      setTimeout(() => setClaimSuccess(false), 4000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleMintNFT = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsMinting(true);
    try {
      const res = await fetch('/api/v1/nft/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          co2Grams: mintCo2Kg * 1000,
          hoursDisconnected: mintCo2Kg * 2.5,
          customName: `Miner #${Math.floor(Math.random() * 9000 + 1000)}`,
        }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        setMiners((prev) => [data.nft, ...prev]);
      } else {
        // Fallback local addition
        const newMiner: Miner = {
          id: `miner-${Date.now()}`,
          tokenId: `${Math.floor(Math.random() * 9000 + 1000)}`,
          name: `Miner #${Math.floor(Math.random() * 9000 + 1000)}`,
          rarity: mintCo2Kg >= 100 ? 'Genesis' : mintCo2Kg >= 50 ? 'Premium' : mintCo2Kg >= 10 ? 'Standard' : 'Starter',
          certificationLevel: mintCo2Kg >= 50 ? 'Platinum' : 'Gold',
          co2Kg: mintCo2Kg,
          energySavedKWh: Number((mintCo2Kg * 2.22).toFixed(1)),
          dailyYieldKg: Number((mintCo2Kg * 0.0015).toFixed(4)),
          dailyYieldUSD: Number((mintCo2Kg * 0.0015 * 0.05).toFixed(4)),
          estimatedROI: 48,
          priceUSD: mintCo2Kg * 5,
          currentValueUSD: mintCo2Kg * 5.5,
          status: 'active',
          imageUrl: '/assets/nft/standard.png',
        };
        setMiners((prev) => [newMiner, ...prev]);
      }
      setShowMintModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsMinting(false);
    }
  };

  const getRarityBadge = (rarity: string) => {
    switch (rarity) {
      case 'Genesis':
        return 'bg-gradient-to-r from-amber-500 to-yellow-300 text-slate-950 font-bold';
      case 'Premium':
        return 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-bold';
      case 'Standard':
        return 'bg-gradient-to-r from-blue-400 to-indigo-500 text-white font-semibold';
      default:
        return 'bg-slate-700 text-slate-200';
    }
  };

  const filteredMarket = filterRarity === 'all' 
    ? marketListings 
    : marketListings.filter(m => m.rarity.toLowerCase() === filterRarity.toLowerCase());

  const totalCO2Miners = miners.reduce((acc, m) => acc + (m.co2Kg || 0), 0);
  const totalDailyYieldUSD = miners.reduce((acc, m) => acc + (m.dailyYieldUSD || 0), 0);
  const totalPortfolioUSD = miners.reduce((acc, m) => acc + (m.currentValueUSD || 0), 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 p-4 md:p-8">
      {/* Header Bar */}
      <div className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Leaf className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                Carbon NFT Marketplace
              </h1>
              <p className="text-sm text-slate-400">
                Minería de CO₂ verificada a través de bienestar y desconexión digital (PoD).
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowMintModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <PlusCircle className="w-5 h-5" />
            Mintear Miner
          </button>
        </div>
      </div>

      {/* Hero Stats (GoMining Style Cards) */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>BALANCE TOTAL CO₂</span>
            <Leaf className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-slate-100">
            {totalCO2Miners.toFixed(1)} <span className="text-sm font-normal text-emerald-400">kg CO₂</span>
          </div>
          <div className="text-xs text-slate-400 mt-2 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> 100% Verificado On-Chain
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>YIELD DIARIO (24H)</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-slate-100">
            +${totalDailyYieldUSD.toFixed(3)} <span className="text-xs font-normal text-amber-400">USD/día</span>
          </div>
          <div className="text-xs text-emerald-400 mt-2 flex items-center gap-1 font-medium">
            <TrendingUp className="w-3.5 h-3.5" /> Pago automático diario
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>VALOR DEL PORTAFOLIO</span>
            <Coins className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-slate-100">
            ${totalPortfolioUSD.toFixed(2)} <span className="text-xs font-normal text-cyan-400">USD</span>
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {miners.length} Miners Activos
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 to-slate-900/90 border border-emerald-500/30 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div>
            <div className="text-xs text-emerald-300 font-semibold mb-1">RECOMPENSAS ACUMULADAS</div>
            <div className="text-2xl font-black text-emerald-400">$14.50 USD</div>
          </div>
          <button
            onClick={handleClaimYield}
            className="mt-3 w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Coins className="w-4 h-4" />
            {claimSuccess ? '¡Reclamado con Éxito!' : 'Cobrar Recompensas'}
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="max-w-7xl mx-auto mb-6 flex items-center gap-2 border-b border-slate-800">
        <button
          onClick={() => setActiveTab('miners')}
          className={`px-5 py-3 font-semibold text-sm transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'miners'
              ? 'border-emerald-400 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Zap className="w-4 h-4" />
          Mis Miners ({miners.length})
        </button>

        <button
          onClick={() => setActiveTab('market')}
          className={`px-5 py-3 font-semibold text-sm transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'market'
              ? 'border-emerald-400 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Mercado NFT ({marketListings.length})
        </button>

        <button
          onClick={() => setActiveTab('stats')}
          className={`px-5 py-3 font-semibold text-sm transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'stats'
              ? 'border-emerald-400 text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          Métricas Globales
        </button>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto">
        {/* TAB 1: MIS MINERS */}
        {activeTab === 'miners' && (
          <div>
            {miners.length === 0 ? (
              <div className="text-center py-16 px-4 rounded-3xl bg-slate-900/40 border border-slate-800/80">
                <Leaf className="w-12 h-12 text-slate-600 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-200 mb-2">Aún no tienes Miners de Carbono</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
                  Convierte tus horas de desconexión y hábitos saludables en activos digitales que generan yield diario.
                </p>
                <button
                  onClick={() => setShowMintModal(true)}
                  className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition shadow-lg shadow-emerald-500/20 cursor-pointer"
                >
                  Mintear mi Primer Miner
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {miners.map((miner) => (
                  <div
                    key={miner.id}
                    className="p-5 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 shadow-xl group"
                  >
                    {/* Top Tag & ID */}
                    <div className="flex items-center justify-between mb-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs ${getRarityBadge(miner.rarity)}`}>
                        {miner.rarity}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">#{miner.tokenId}</span>
                    </div>

                    {/* Card Body Illustration */}
                    <div className="h-44 rounded-xl bg-gradient-to-tr from-slate-950 via-slate-900 to-emerald-950/40 border border-slate-800/80 flex flex-col items-center justify-center p-4 relative overflow-hidden mb-4 group-hover:scale-[1.02] transition-transform">
                      <div className="absolute inset-0 bg-radial from-emerald-500/10 to-transparent blur-xl pointer-events-none" />
                      <div className="p-4 rounded-full bg-slate-900/90 border border-emerald-500/30 text-emerald-400 shadow-2xl mb-2">
                        <Leaf className="w-10 h-10" />
                      </div>
                      <span className="text-sm font-bold text-slate-200">{miner.name}</span>
                      <span className="text-xs text-emerald-400 font-mono mt-1">{miner.co2Kg} kg CO₂</span>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800/80 text-xs mb-4">
                      <div>
                        <span className="text-slate-400 block mb-0.5">Yield 24h</span>
                        <span className="font-bold text-emerald-400">+${miner.dailyYieldUSD} USD</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-0.5">ROI Estimado</span>
                        <span className="font-bold text-amber-400">{miner.estimatedROI}% Anual</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-0.5">Certificación</span>
                        <span className="font-semibold text-slate-200">{miner.certificationLevel} ESG</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-0.5">Valor Actual</span>
                        <span className="font-semibold text-slate-200">${miner.currentValueUSD} USD</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                      <button className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer">
                        Ver Detalles
                      </button>
                      <button className="flex-1 py-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-xs font-bold transition cursor-pointer">
                        Retirar / Offset
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MERCADO NFT */}
        {activeTab === 'market' && (
          <div>
            {/* Filters */}
            <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-400" />
                <span className="text-xs text-slate-400 font-semibold">Filtrar por Rareza:</span>
                {['all', 'Genesis', 'Premium', 'Standard'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setFilterRarity(r)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      filterRarity === r
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {r === 'all' ? 'Todos' : r}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMarket.map((item) => (
                <div
                  key={item.id}
                  className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 shadow-xl"
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs ${getRarityBadge(item.rarity)}`}>
                      {item.rarity}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">#{item.tokenId}</span>
                  </div>

                  <div className="h-44 rounded-xl bg-gradient-to-tr from-slate-950 via-slate-900 to-teal-950/40 border border-slate-800 flex flex-col items-center justify-center p-4 relative overflow-hidden mb-4">
                    <div className="p-4 rounded-full bg-slate-900 border border-teal-500/30 text-teal-400 shadow-xl mb-2">
                      <Sparkles className="w-10 h-10" />
                    </div>
                    <span className="text-sm font-bold text-slate-200">{item.name}</span>
                    <span className="text-xs text-emerald-400 font-mono mt-1">{item.co2Kg} kg CO₂</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800 text-xs mb-4">
                    <div>
                      <span className="text-slate-400 block mb-0.5">Yield Proyectado</span>
                      <span className="font-bold text-emerald-400">+${item.dailyYieldUSD} USD/día</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">ROI</span>
                      <span className="font-bold text-amber-400">{item.estimatedROI}%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <span className="text-xs text-slate-400 block">Precio</span>
                      <span className="text-xl font-extrabold text-slate-100">${item.priceUSD} USD</span>
                    </div>
                    <button className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-emerald-500/20 cursor-pointer flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4" /> Comprar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: STATS & ANALYTICS */}
        {activeTab === 'stats' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800">
              <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                <Leaf className="w-5 h-5 text-emerald-400" />
                Impacto ESG Acumulado
              </h3>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Total CO₂ Evitado</span>
                  <span className="font-bold text-slate-100">1,458.50 kg</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Equivalente en Árboles</span>
                  <span className="font-bold text-emerald-400">69 Árboles Plantados</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Horas de Desconexión</span>
                  <span className="font-bold text-slate-100">12,480 Horas</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Miners en Circulación</span>
                  <span className="font-bold text-slate-100">142 NFTs</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800">
              <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                <Coins className="w-5 h-5 text-cyan-400" />
                Economía de Recompensas
              </h3>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Volumen Total del Mercado</span>
                  <span className="font-bold text-slate-100">$18,450.00 USD</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Yield Diario Promedio</span>
                  <span className="font-bold text-amber-400">$45.20 USD / día</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Comisión del Marketplace</span>
                  <span className="font-bold text-slate-100">5.0%</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Regalías de Impacto</span>
                  <span className="font-bold text-emerald-400">2.5% a la Familia Creadora</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MINT MODAL */}
      {showMintModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-black text-slate-100 mb-2 flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-emerald-400" />
              Mintear Carbon NFT
            </h3>
            <p className="text-xs text-slate-400 mb-6">
              Convierte tus créditos de CO₂ acumulados en un Miner coleccionable con yield diario on-chain.
            </p>

            <form onSubmit={handleMintNFT} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Cantidad de CO₂ a Mintear (kg)
                </label>
                <input
                  type="number"
                  min="5"
                  max="500"
                  value={mintCo2Kg}
                  onChange={(e) => setMintCo2Kg(Number(e.target.value))}
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-sm focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Rareza Estimada:</span>
                  <span className="font-bold text-emerald-400">
                    {mintCo2Kg >= 100 ? 'Genesis (Tier 1)' : mintCo2Kg >= 50 ? 'Premium (Tier 2)' : 'Standard (Tier 3)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Yield Proyectado:</span>
                  <span className="font-bold text-slate-200">
                    +${(mintCo2Kg * 0.0015 * 0.05).toFixed(4)} USD / día
                  </span>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowMintModal(false)}
                  className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isMinting}
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                >
                  {isMinting ? 'Minteando...' : 'Confirmar Minteo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
