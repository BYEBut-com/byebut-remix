'use client';

import React, { useState, useEffect, useRef } from 'react';
import { buildApiUrl } from '@/lib/api';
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
  Lock,
  ExternalLink,
  Info,
  Layers,
  Clock,
  X,
} from 'lucide-react';
import { WalletConnectButton } from '@/components/web3/WalletConnectButton';
import { authenticatedFetch } from '@/lib/api';
import ByeButEcosystemGateway from '@/components/dashboard/dashboard/ByeButEcosystemGateway';
import NftSummaryPanel from '@/components/dashboard/dashboard/NftSummaryPanel';
import { useAccount } from 'wagmi';
import confetti from 'canvas-confetti';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

interface Miner {
  id: string;
  tokenId: string;
  name: string;
  rarity: 'Starter' | 'Standard' | 'Premium' | 'Genesis';
  certificationLevel: 'Basic' | 'Silver' | 'Gold' | 'Platinum';
  co2Kg: number;
  energySavedKWh: number;
  hoursDisconnected?: number;
  dailyYieldKg: number;
  dailyYieldUSD: number;
  accruedYieldUSD?: number;
  estimatedROI: number;
  priceUSD: number;
  currentValueUSD: number;
  status: 'active' | 'listed' | 'retired';
  imageUrl: string;
  /** PK de carbon_nft_listings cuando el NFT está publicado en el mercado
   *  (lo expone GET /api/v1/nft/marketplace). Requerido para /listings/:id/buy. */
  listingId?: string;
  verificationHash?: string;
  txHash?: string;
  explorerUrl?: string;
  tokenUri?: string;
  network?: string;
}

export const dynamic = 'force-dynamic';

export default function CarbonNFTDashboardPage() {
  const { address } = useAccount();
  // Default 'polygon': Solana cNFT no tiene backend (los endpoints
  // /api/v1/solana/* devuelven 503 honesto). No defaultear a una red rota.
  const [selectedNetwork, setSelectedNetwork] = useState<'solana' | 'polygon'>('polygon');
  const [activeTab, setActiveTab] = useState<'miners' | 'market' | 'stats'>('miners');
  const [miners, setMiners] = useState<Miner[]>([]);
  const [marketListings, setMarketListings] = useState<Miner[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMinting, setIsMinting] = useState(false);
  const [showMintModal, setShowMintModal] = useState(false);
  const [mintCo2Kg, setMintCo2Kg] = useState(25);
  const mintModalRef = useRef<HTMLDivElement>(null);
  const detailModalRef = useRef<HTMLDivElement>(null);
  const [selectedMinerDetail, setSelectedMinerDetail] = useState<Miner | null>(null);

  useEffect(() => {
    if (!showMintModal && !selectedMinerDetail) return;

    const activeModal = selectedMinerDetail ? detailModalRef.current : mintModalRef.current;
    if (!activeModal) return;

    const previousActiveElement = document.activeElement as HTMLElement | null;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusableElements = Array.from(
      activeModal.querySelectorAll<HTMLElement>(focusableSelector)
    ).filter((element) => !element.hasAttribute('hidden'));

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    firstElement?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (selectedMinerDetail) {
          setSelectedMinerDetail(null);
        } else if (showMintModal) {
          setShowMintModal(false);
        }
        return;
      }

      if (e.key !== 'Tab') return;

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement?.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previousActiveElement?.focus();
    };
  }, [showMintModal, selectedMinerDetail]);
  const [filterRarity, setFilterRarity] = useState<string>('all');
  const [claimSuccess, setClaimSuccess] = useState(false);
  const [claimedAmount, setClaimedAmount] = useState<number | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'info';
  } | null>(null);

  // Fetch data
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        const minersPath =
          selectedNetwork === 'solana' ? '/api/v1/solana/wallet-miners' : '/api/v1/nft/my-miners';
        const [statsRes, marketRes, minersRes] = await Promise.all([
          authenticatedFetch(buildApiUrl('/api/v1/nft/stats')).catch(() => null),
          authenticatedFetch(buildApiUrl('/api/v1/nft/marketplace')).catch(() => null),
          // /my-miners requiere auth (requireAuth) → Bearer de sesión Supabase.
          authenticatedFetch(minersPath).catch(() => null),
        ]);

        if (statsRes && statsRes.ok) {
          const data = await statsRes.json();
          setStats(data.stats);
        }

        if (marketRes && marketRes.ok) {
          const data = await marketRes.json();
          setMarketListings(data.listings || []);
        }

        if (minersRes && minersRes.ok) {
          const data = await minersRes.json();
          setMiners(data.miners || []);
        }
      } catch (err) {
        console.error('Error loading NFT data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [selectedNetwork]);

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleClaimYield = async () => {
    try {
      // Backend responde 501 honesto (YIELD_NOT_IMPLEMENTED): no hay ledger
      // de yield ni payout. Mostramos el mensaje real en vez de fingir éxito.
      const res = await authenticatedFetch('/api/v1/nft/claim-yield', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: address || null }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok) {
        setClaimSuccess(true);
        setClaimedAmount(data?.claimedUSD ?? null);

        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#10b981', '#34d399', '#06b6d4', '#fbbf24'],
        });

        showToast(
          `¡Has cobrado exitosamente $${data?.claimedUSD} USD! Recompensas acreditadas.`,
          'success'
        );
        setTimeout(() => setClaimSuccess(false), 5000);
      } else {
        showToast(
          data?.message || data?.error || 'El cobro de yield aún no está disponible.',
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Error de red al cobrar el yield', 'info');
    }
  };

  const handleMintNFT = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      showToast('Conectá tu wallet para mintear el NFT', 'info');
      return;
    }
    setIsMinting(true);
    try {
      const endpoint =
        selectedNetwork === 'solana' ? '/api/v1/solana/mint-cnft' : '/api/v1/nft/mint';
      // POST /api/v1/nft/mint espera co2Grams (gramos) — el input está en kg.
      // Antes se mandaba `co2Kg` y el backend respondía 400 siempre.
      const res = await authenticatedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          co2Grams: Math.round(mintCo2Kg * 1000),
          hoursDisconnected: Math.round(mintCo2Kg * 2.4),
          walletAddress: address,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const newMiner = data.nft || data.data;
        setMiners((prev) => [newMiner, ...prev]);
        setShowMintModal(false);

        confetti({
          particleCount: 100,
          spread: 80,
          origin: { y: 0.5 },
          colors:
            selectedNetwork === 'solana'
              ? ['#a855f7', '#fbbf24', '#10b981']
              : ['#10b981', '#06b6d4', '#f59e0b'],
        });

        showToast(`🎉 ¡Carbon NFT #${newMiner.tokenId} minteado con éxito!`, 'success');
      } else {
        const err = await res.json().catch(() => null);
        showToast(
          err?.message || err?.error || 'No se pudo mintear el NFT. Intentá de nuevo.',
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Error de red al mintear el NFT', 'info');
    } finally {
      setIsMinting(false);
    }
  };

  const handleBuyNFT = async (item: Miner) => {
    if (!address) {
      showToast('Conectá tu wallet para comprar el NFT', 'info');
      return;
    }
    // POST /api/v1/nft/listings/:id/buy crea una nft_orders pending y
    // devuelve checkout_url de Mercado Pago — el webhook cnft_ transfiere
    // el NFT al aprobarse el pago.
    if (!item.listingId) {
      showToast('Este NFT no tiene una orden de venta activa.', 'info');
      return;
    }
    setBuyingId(item.id);
    try {
      const res = await authenticatedFetch(`/api/v1/nft/listings/${item.listingId}/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyerAddress: address }),
      });
      const data = await res.json().catch(() => null);

      // Checkout Pro: redirigir al pago de Mercado Pago.
      if (res.ok && data?.checkout_url) {
        showToast('Redirigiendo al checkout de Mercado Pago…', 'info');
        window.location.href = data.checkout_url;
        return;
      }

      if (res.ok) {
        // Remove from market
        setMarketListings((prev) => prev.filter((i) => i.tokenId !== item.tokenId));
        // Add to user miners (defensivo: solo si el backend devuelve el item)
        if (data?.purchasedItem) {
          setMiners((prev) => [data.purchasedItem, ...prev]);
        }

        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.6 },
        });

        showToast(
          `🎉 ¡Compraste ${item.name} por $${item.priceUSD} USD! Ya está activo en tu portafolio.`,
          'success'
        );
      } else {
        // 501 PAYMENT_NOT_IMPLEMENTED u otro error real del backend.
        showToast(
          data?.message || data?.error || 'La compra de Carbon NFTs aún no está disponible.',
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Error de red al comprar el NFT', 'info');
    } finally {
      setBuyingId(null);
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

  // Solo se aceptan URLs de imagen que existan en /public/assets/nft
  // (genesis|premium|standard|starter.png). Cualquier otra cosa cae al
  // placeholder por rareza — evita <img> rotos con URLs viejas (-miner.png).
  const KNOWN_NFT_IMAGES = new Set([
    '/assets/nft/genesis.png',
    '/assets/nft/premium.png',
    '/assets/nft/standard.png',
    '/assets/nft/starter.png',
  ]);
  const getMinerImage = (rarity: string, fallbackUrl?: string) => {
    if (fallbackUrl && KNOWN_NFT_IMAGES.has(fallbackUrl)) return fallbackUrl;
    switch (rarity) {
      case 'Genesis':
        return '/assets/nft/genesis.png';
      case 'Premium':
        return '/assets/nft/premium.png';
      case 'Standard':
        return '/assets/nft/standard.png';
      default:
        return '/assets/nft/starter.png';
    }
  };

  const filteredMarket =
    filterRarity === 'all'
      ? marketListings
      : marketListings.filter((m) => m.rarity.toLowerCase() === filterRarity.toLowerCase());

  const totalCO2Miners = miners.reduce((acc, m) => acc + (m.co2Kg || 0), 0);
  const totalDailyYieldUSD = miners.reduce((acc, m) => acc + (m.dailyYieldUSD || 0), 0);
  const totalPortfolioUSD = miners.reduce((acc, m) => acc + (m.currentValueUSD || 0), 0);
  const totalAccruedYield = miners.reduce((acc, m) => acc + (m.accruedYieldUSD || 0), 0);

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-50 p-4 md:p-8 relative">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-6 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold shadow-2xl border border-emerald-400">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm">{notification.message}</span>
          </div>
        </div>
      )}

      {/* Header Bar */}
      <div className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Leaf className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                  Verdes NFT · Carbon Collectibles
                </h1>
                <span className="self-center text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
                  Sector: Web3
                </span>
              </div>
              <p className="text-sm text-slate-400">
                {process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'
                  ? 'Minería de CO₂ verificada on-chain mediante Proof of Disconnection (PoD) y bienestar digital.'
                  : 'Minería de CO₂ verificada mediante Proof of Disconnection (PoD) y bienestar digital. Blockchain on-chain próximamente.'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                ¿Buscás NFTs pagaderos con eco-points?{' '}
                <a
                  href="/dashboard/marketplace/nft"
                  className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
                >
                  Ir al Marketplace de eco-points
                </a>
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons & Network Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Network Switcher */}
          <div className="flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl">
            <button
              onClick={() => setSelectedNetwork('solana')}
              disabled
              title="cNFTs en Solana todavía no están disponibles"
              className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-not-allowed opacity-50"
            >
              <Coins className="w-3.5 h-3.5 text-amber-300" />
              <span>🟣 Solana · Próximamente</span>
            </button>
            <button
              onClick={() => setSelectedNetwork('polygon')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                selectedNetwork === 'polygon'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>🔷 Polygon Amoy</span>
            </button>
          </div>

          <WalletConnectButton compact={false} />
          <button
            onClick={() => setShowMintModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <PlusCircle className="w-5 h-5" />
            <span>{selectedNetwork === 'solana' ? 'Mintear cNFT Solana' : 'Mintear Miner'}</span>
          </button>
        </div>
      </div>

      {/* Hero Stats (GoMining Style Cards) */}
      {isLoading ? (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 animate-pulse"
            >
              <div className="h-3 w-24 bg-slate-800 rounded mb-3" />
              <div className="h-8 w-32 bg-slate-800 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl shadow-xl">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span>BALANCE TOTAL CO₂</span>
              <Leaf className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-slate-100">
              {totalCO2Miners.toFixed(1)}{' '}
              <span className="text-sm font-normal text-emerald-400">kg CO₂</span>
            </div>
            <div className="text-xs text-slate-400 mt-2 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />{' '}
              {miners.length > 0 && miners.every((m) => m.verificationHash || m.txHash)
                ? 'Miners con prueba de existencia verificable'
                : 'Pruebas de existencia por miner en cada tarjeta'}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl shadow-xl">
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
              <span>YIELD DIARIO (24H)</span>
              <Zap className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-slate-100">
              +${totalDailyYieldUSD.toFixed(3)}{' '}
              <span className="text-xs font-normal text-amber-400">USD/día</span>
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
              ${totalPortfolioUSD.toFixed(2)}{' '}
              <span className="text-xs font-normal text-cyan-400">USD</span>
            </div>
            <div className="text-xs text-slate-400 mt-2">
              {miners.length} {miners.length === 1 ? 'Miner Activo' : 'Miners Activos'}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 to-slate-900/90 border border-emerald-500/30 backdrop-blur-xl shadow-xl flex flex-col justify-between">
            <div>
              <div className="text-xs text-emerald-300 font-semibold mb-1">
                RECOMPENSAS ACUMULADAS
              </div>
              <div className="text-2xl font-black text-emerald-400">
                ${totalAccruedYield.toFixed(2)} USD
              </div>
            </div>
            <button
              onClick={handleClaimYield}
              className="mt-3 w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Coins className="w-4 h-4" />
              {claimSuccess ? '¡Reclamado con Éxito!' : 'Cobrar Recompensas'}
            </button>
          </div>
        </div>
      )}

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
                <h3 className="text-lg font-bold text-slate-200 mb-2">
                  Aún no tienes Miners de Carbono
                </h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
                  Convierte tus horas de desconexión y hábitos saludables en activos digitales que
                  generan yield diario.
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
                    className="p-5 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 shadow-xl group flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Tag & ID */}
                      <div className="flex items-center justify-between mb-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs ${getRarityBadge(miner.rarity)}`}
                        >
                          {miner.rarity}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">#{miner.tokenId}</span>
                      </div>

                      {/* Card Body 3D Illustration */}
                      <div className="h-52 rounded-xl relative overflow-hidden mb-4 group-hover:scale-[1.02] transition-all duration-300 border border-slate-800/80 group-hover:border-emerald-500/40 bg-slate-950">
                        <img
                          src={getMinerImage(miner.rarity, miner.imageUrl)}
                          alt={miner.name}
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                          <div>
                            <span className="text-xs font-bold text-slate-100 block drop-shadow-md">
                              {miner.name}
                            </span>
                            <span className="text-[11px] text-emerald-400 font-mono flex items-center gap-1 drop-shadow-md">
                              <Leaf className="w-3 h-3 inline" /> {miner.co2Kg} kg CO₂
                            </span>
                          </div>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-mono shadow-sm border ${
                              miner.verificationHash || miner.txHash
                                ? 'bg-slate-950/90 border-emerald-500/40 text-emerald-300'
                                : 'bg-slate-950/90 border-slate-600/40 text-slate-400'
                            }`}
                          >
                            {miner.verificationHash || miner.txHash
                              ? 'PoD Verified'
                              : 'Sin verificar'}
                          </span>
                        </div>
                      </div>

                      {/* Stats Grid */}
                      <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800/80 text-xs mb-4">
                        <div>
                          <span className="text-slate-400 block mb-0.5">Yield 24h</span>
                          <span className="font-bold text-emerald-400">
                            +${miner.dailyYieldUSD} USD
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">ROI Estimado</span>
                          <span className="font-bold text-amber-400">
                            {miner.estimatedROI}% Anual
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Certificación</span>
                          <span className="font-semibold text-slate-200">
                            {miner.certificationLevel} ESG
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Valor Actual</span>
                          <span className="font-semibold text-slate-200">
                            ${miner.currentValueUSD} USD
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-slate-400 flex items-center gap-1.5 font-mono">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" /> ZKP Monotonic
                      </span>
                      <button
                        onClick={() => setSelectedMinerDetail(miner)}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition cursor-pointer"
                      >
                        Ver Detalles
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
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <Filter className="w-4 h-4" />
                <span>Filtrar por Rareza:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {['all', 'Genesis', 'Premium', 'Standard'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setFilterRarity(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      filterRarity === r
                        ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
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
                  className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 shadow-xl flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs ${getRarityBadge(item.rarity)}`}
                      >
                        {item.rarity}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">#{item.tokenId}</span>
                    </div>

                    <div className="h-52 rounded-xl relative overflow-hidden mb-4 group-hover:scale-[1.02] transition-all duration-300 border border-slate-800/80 group-hover:border-emerald-500/40 bg-slate-950">
                      <img
                        src={getMinerImage(item.rarity, item.imageUrl)}
                        alt={item.name}
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-100 block drop-shadow-md">
                            {item.name}
                          </span>
                          <span className="text-[11px] text-emerald-400 font-mono flex items-center gap-1 drop-shadow-md">
                            <Leaf className="w-3 h-3 inline" /> {item.co2Kg} kg CO₂
                          </span>
                        </div>
                        <span className="text-[10px] bg-slate-950/90 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-full font-mono">
                          {item.certificationLevel} ESG
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800 text-xs mb-4">
                      <div>
                        <span className="text-slate-400 block mb-0.5">Yield Proyectado</span>
                        <span className="font-bold text-emerald-400">
                          +${item.dailyYieldUSD} USD/día
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-0.5">ROI</span>
                        <span className="font-bold text-amber-400">{item.estimatedROI}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <span className="text-xs text-slate-400 block">Precio</span>
                      <span className="text-xl font-extrabold text-slate-100">
                        ${item.priceUSD} USD
                      </span>
                    </div>
                    <button
                      onClick={() => handleBuyNFT(item)}
                      disabled={buyingId === item.id}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-emerald-500/20 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      {buyingId === item.id ? 'Comprando...' : 'Comprar'}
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
                  <span className="font-bold text-slate-100">
                    {stats ? `${stats.totalCO2AvoidedKg} kg` : 'No disponible'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Equivalente en Árboles</span>
                  <span className="font-bold text-emerald-400">
                    {stats ? `${stats.equivalentTreesPlanted} Árboles Plantados` : 'No disponible'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Horas de Desconexión</span>
                  <span className="font-bold text-slate-100">
                    {stats ? `${stats.hoursDisconnectedTotal} Horas` : 'No disponible'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Miners en Circulación</span>
                  <span className="font-bold text-slate-100">
                    {stats ? `${stats.totalMinersMinted} NFTs` : 'No disponible'}
                  </span>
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
                  <span className="font-bold text-slate-100">
                    {stats ? `$${stats.totalVolumeUSD} USD` : 'No disponible'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Rendimiento Promedio Diario</span>
                  <span className="font-bold text-cyan-400">
                    {stats ? `$${stats.dailyAvgYieldUSD} USD` : 'No disponible'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Comisión del Protocolo</span>
                  <span className="font-bold text-slate-500">A definir</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Regalías de Impacto</span>
                  <span className="font-bold text-slate-500">A definir</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Ecosystem value chain + yield summary */}
      <div className="max-w-7xl mx-auto mt-10 space-y-6">
        <ByeButEcosystemGateway />
        <NftSummaryPanel />
      </div>

      {/* MINT MODAL */}
      {showMintModal && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowMintModal(false)}
        >
          <div
            ref={mintModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mint-modal-title"
            className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="mint-modal-title"
              className="text-xl font-black text-slate-100 mb-2 flex items-center gap-2"
            >
              <Sparkles className="w-6 h-6 text-emerald-400" />
              Mintear Carbon NFT
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              {process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'
                ? 'Convierte tus horas de desconexión acumuladas en un Miner coleccionable con firma notarial EIP-712 y yield diario on-chain.'
                : 'Convierte tus horas de desconexión acumuladas en un Miner coleccionable con yield diario. Registro on-chain próximamente.'}
            </p>

            {/* Live Visual Preview */}
            <div className="h-44 rounded-2xl relative overflow-hidden mb-4 border border-emerald-500/30 bg-slate-950 shadow-inner flex items-center justify-center">
              <img
                src={getMinerImage(
                  mintCo2Kg >= 100
                    ? 'Genesis'
                    : mintCo2Kg >= 50
                      ? 'Premium'
                      : mintCo2Kg >= 10
                        ? 'Standard'
                        : 'Starter'
                )}
                alt="Preview"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
              <div className="absolute bottom-2 left-3 right-3 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-100">
                  {mintCo2Kg >= 100
                    ? 'Genesis Core'
                    : mintCo2Kg >= 50
                      ? 'Premium Gyro'
                      : mintCo2Kg >= 10
                        ? 'Standard Prism'
                        : 'Starter Monolith'}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full ${getRarityBadge(mintCo2Kg >= 100 ? 'Genesis' : mintCo2Kg >= 50 ? 'Premium' : mintCo2Kg >= 10 ? 'Standard' : 'Starter')}`}
                >
                  {mintCo2Kg >= 100
                    ? 'Genesis'
                    : mintCo2Kg >= 50
                      ? 'Premium'
                      : mintCo2Kg >= 10
                        ? 'Standard'
                        : 'Starter'}
                </span>
              </div>
            </div>

            <form onSubmit={handleMintNFT} className="space-y-4">
              <div>
                <label
                  htmlFor="mint-co2-amount"
                  className="block text-xs font-semibold text-slate-300 mb-2"
                >
                  Cantidad de CO₂ a Mintear (kg)
                </label>
                <input
                  id="mint-co2-amount"
                  name="mintCo2Kg"
                  type="number"
                  min="5"
                  max="500"
                  value={mintCo2Kg}
                  onChange={(e) => setMintCo2Kg(Number(e.target.value))}
                  aria-describedby="mint-co2-hint"
                  autoFocus
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-sm focus:border-emerald-500 outline-none font-mono"
                  autoComplete="off"
                />
                <p id="mint-co2-hint" className="sr-only">
                  Cantidad entre 5 y 500 kg de CO₂. La rareza del Miner depende del monto.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Rareza Obtenida:</span>
                  <span className="font-bold text-emerald-400">
                    {mintCo2Kg >= 100
                      ? 'Genesis (Tier 1)'
                      : mintCo2Kg >= 50
                        ? 'Premium (Tier 2)'
                        : mintCo2Kg >= 10
                          ? 'Standard (Tier 3)'
                          : 'Starter (Tier 4)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Yield Proyectado (est.):</span>
                  <span className="font-bold text-slate-200">
                    +${(mintCo2Kg * 0.0015 * 0.05 * 10).toFixed(4)} USD / día
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Energía Equivalente (est.):</span>
                  <span className="font-mono text-emerald-400">
                    {(mintCo2Kg * 2.22).toFixed(1)} kWh
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Firma Notarial:</span>
                  <span className="font-mono text-cyan-400">
                    {process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'
                      ? 'EIP-712 (Polygon Amoy)'
                      : 'No disponible (blockchain off)'}
                  </span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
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
                  {isMinting ? 'Minteando con EIP-712...' : 'Confirmar Minteo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL & AUDIT MODAL */}
      {selectedMinerDetail && (
        <div
          ref={detailModalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="nft-modal-title"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200 relative">
            <button
              onClick={() => setSelectedMinerDetail(null)}
              className="absolute top-6 right-6 text-slate-400 hover:text-slate-100 p-1.5 rounded-lg bg-slate-800/80 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 id="nft-modal-title" className="text-lg font-bold text-slate-100">
                  {selectedMinerDetail.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Auditoría Criptográfica y Telemetría Proof of Disconnection
                </p>
              </div>
            </div>

            <div className="h-44 rounded-2xl relative overflow-hidden mb-5 border border-slate-800 bg-slate-950">
              <img
                src={getMinerImage(selectedMinerDetail.rarity, selectedMinerDetail.imageUrl)}
                alt={selectedMinerDetail.name}
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex justify-between items-center">
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full ${getRarityBadge(selectedMinerDetail.rarity)}`}
                >
                  {selectedMinerDetail.rarity}
                </span>
                <span className="text-xs font-mono text-emerald-400">
                  {selectedMinerDetail.co2Kg} kg CO₂ Evitado
                </span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Red Blockchain</span>
                <span className="font-semibold text-slate-200">
                  {process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'
                    ? selectedMinerDetail.network || 'Polygon Amoy (80002)'
                    : 'Off-chain (Preview)'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Energía Ahorrada</span>
                <span className="font-semibold text-emerald-400">
                  {selectedMinerDetail.energySavedKWh} kWh
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Horas Fuera de Pantalla</span>
                <span className="font-semibold text-slate-200">
                  {selectedMinerDetail.hoursDisconnected != null
                    ? `${selectedMinerDetail.hoursDisconnected} horas`
                    : 'No disponible'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Hash de Verificación ZKP</span>
                <span
                  className="font-mono text-cyan-400 truncate max-w-[200px]"
                  title={selectedMinerDetail.verificationHash}
                >
                  {selectedMinerDetail.verificationHash || 'No disponible'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                <span className="text-slate-400">Dirección del Contrato</span>
                <span className="font-mono text-slate-500">
                  {process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'
                    ? 'No disponible'
                    : 'Off-chain (sin contrato)'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              {selectedMinerDetail.explorerUrl ? (
                <a
                  href={selectedMinerDetail.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20"
                >
                  <ExternalLink className="w-4 h-4" /> Ver en Explorador
                </a>
              ) : (
                <span className="flex-1 py-3 rounded-xl bg-slate-800 text-slate-500 font-semibold text-xs flex items-center justify-center">
                  Sin enlace de explorador
                </span>
              )}
              <button
                onClick={() => setSelectedMinerDetail(null)}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      <ComplianceDisclaimer
        vertical="NFT"
        note="Los mints y coleccionables están en fase beta; la compra no constituye asesoría de inversión ni promesa de rentabilidad."
      />
    </div>
  );
}
