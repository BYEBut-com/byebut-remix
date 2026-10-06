'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Leaf,
  Tv,
  ShieldCheck,
  Zap,
  Coins,
  Clock,
  Lock,
  Sparkles,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  Radio,
  Sliders,
  DollarSign,
  Sun,
} from 'lucide-react';

export default function SmartTVAmbientPage() {
  const [time, setTime] = useState<string>('');
  const [screenTimeRemainingMinutes, setScreenTimeRemainingMinutes] = useState(42);
  const [isLocked, setIsLocked] = useState(false);
  const [co2SavedToday, setCo2SavedToday] = useState(1.85);
  const [tvId, setTvId] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [isPaired, setIsPaired] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'online' | 'paired'>(
    'connecting'
  );

  // Commercial / Casino Eco-Dimming State
  const [commercialMode, setCommercialMode] = useState<'residential' | 'casino'>('casino');
  const [idleSeconds, setIdleSeconds] = useState(0);
  const [isEcoDimmed, setIsEcoDimmed] = useState(false);
  const [casinoScreenCount, setCasinoScreenCount] = useState(2000);
  const [casinoSavedDollars, setCasinoSavedDollars] = useState(257.4);
  const [byebutBillableFee, setByebutBillableFee] = useState(77.22); // 30% gain share

  const [selectedMiner, setSelectedMiner] = useState({
    name: 'Genesis Commercial Display Miner #777',
    rarity: 'Genesis',
    co2TotalKg: 218.9,
    dailyYieldUSD: 2.45,
    streakDays: 30,
    imageUrl: '/assets/nft/genesis.png',
  });

  // 1. Idle Detection for Casino / Commercial Eco-Dimming (10s for live interactive demo, 180s prod)
  useEffect(() => {
    const handleActivity = () => {
      setIdleSeconds(0);
      if (isEcoDimmed) {
        setIsEcoDimmed(false);
      }
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('click', handleActivity);

    const idleTimer = setInterval(() => {
      setIdleSeconds((prev) => {
        const next = prev + 1;
        if (commercialMode === 'casino' && next >= 10 && !isEcoDimmed) {
          setIsEcoDimmed(true);
        }
        return next;
      });
    }, 1000);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('click', handleActivity);
      clearInterval(idleTimer);
    };
  }, [commercialMode, isEcoDimmed]);

  // 2. Initialize TV with backend and obtain Pairing Code
  useEffect(() => {
    async function initTv() {
      try {
        const res = await fetch('/api/v1/smart-tv/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceName:
              commercialMode === 'casino'
                ? 'Slot Terminal #142 (Casino Central)'
                : 'Smart TV Salón Principal',
            brand: 'Samsung',
            osType: 'Tizen',
            model: 'Commercial Gaming Display 4K',
          }),
        }).catch(() => null);

        if (res && res.ok) {
          const data = await res.json();
          setTvId(data.data.temporaryTvId);
          setPairingCode(data.data.pairingCode);
          setConnectionStatus('online');
        } else {
          setPairingCode('TV-7921');
          setConnectionStatus('online');
        }
      } catch (err) {
        setPairingCode('TV-7921');
        setConnectionStatus('online');
      }
    }

    initTv();
  }, [commercialMode]);

  // 3. Periodic Session Ingestion
  useEffect(() => {
    if (!tvId) return;

    const sessionInterval = setInterval(async () => {
      try {
        await fetch('/api/v1/smart-tv/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            smartTvId: tvId,
            durationMinutes: 1,
            appName: isEcoDimmed
              ? 'Casino Eco-Dimming (50% Brightness)'
              : isLocked
                ? 'Curfew Lockdown'
                : 'Active Screen',
            mode: isEcoDimmed ? 'eco_dimmed' : isLocked ? 'locked' : 'active',
          }),
        }).catch(() => {});

        // Accumulate saved CO2 locally
        setCo2SavedToday((prev) => Number((prev + 0.025).toFixed(3)));
        if (isEcoDimmed) {
          setCasinoSavedDollars((prev) => Number((prev + 0.05).toFixed(2)));
          setByebutBillableFee((prev) => Number((prev + 0.015).toFixed(2)));
        }
      } catch (e) {}
    }, 60000);

    return () => clearInterval(sessionInterval);
  }, [tvId, isEcoDimmed, isLocked]);

  // 4. Clock updater
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div
      className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-8 md:p-14 overflow-hidden select-none font-sans transition-all duration-700 ${
        isEcoDimmed ? 'brightness-50 saturate-75' : 'brightness-100'
      }`}
    >
      {/* Top Header Bar for TV */}
      <header className="flex items-center justify-between border-b border-slate-800/80 pb-6">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
            <Tv className="w-10 h-10" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl md:text-4xl font-black tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                ByeBut TV Engine
              </h1>
              {isEcoDimmed && (
                <span className="px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black animate-pulse flex items-center gap-1">
                  <Leaf className="w-3.5 h-3.5" /> ECO-DIMMING 50% ACTIVO (-105W)
                </span>
              )}
            </div>
            <p className="text-sm md:text-base text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Protocolo Universal BEDS-2026 •
              Eficiencia por Inactividad
            </p>
          </div>
        </div>

        {/* Mode Selector & TV Clock */}
        <div className="flex items-center gap-4">
          {/* Environment Mode Switcher */}
          <div className="bg-slate-900 border border-slate-800 p-1 rounded-2xl flex gap-1 text-xs">
            <button
              onClick={() => {
                setCommercialMode('casino');
                setIdleSeconds(0);
                setIsEcoDimmed(false);
              }}
              className={`px-3 py-2 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                commercialMode === 'casino'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🏢 Flotas Comerciales / Displays
            </button>
            <button
              onClick={() => {
                setCommercialMode('residential');
                setIsEcoDimmed(false);
              }}
              className={`px-3 py-2 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                commercialMode === 'residential'
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🏠 Modo Hogar
            </button>
          </div>

          {pairingCode && (
            <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-900 border border-emerald-500/30 text-xs font-mono">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span className="text-slate-400">ID:</span>
              <span className="text-emerald-300 font-black text-sm">{pairingCode}</span>
            </div>
          )}

          {/* Big TV Clock */}
          <div className="text-right">
            <div className="text-4xl md:text-5xl font-black tracking-wider font-mono text-slate-100">
              {time || '12:00'}
            </div>
            <div className="text-xs md:text-sm text-emerald-400 font-medium flex items-center justify-end gap-1.5 mt-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {commercialMode === 'casino' ? 'Terminal Comercial Activo' : 'Nodo Salón Activo'}
            </div>
          </div>
        </div>
      </header>

      {/* Main Center Stage */}
      {commercialMode === 'casino' ? (
        /* CASINO & COMMERCIAL FLEET ECO-DASHBOARD */
        <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-7xl mx-auto w-full">
          {/* Left Hero Card */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full max-w-lg h-84 md:h-96 rounded-3xl relative overflow-hidden border-2 border-amber-500/40 bg-slate-950 shadow-2xl group flex flex-col justify-between p-6">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-300 text-xs font-mono font-bold">
                  ESTÁNDAR CASINO BEDS-2026
                </span>
                <span className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-400" /> Inactividad: {idleSeconds}s{' '}
                  {isEcoDimmed ? '(Atenuado)' : '(Activo)'}
                </span>
              </div>

              <div className="my-auto text-center">
                <h3 className="text-3xl md:text-4xl font-black text-slate-100 mb-2">
                  {isEcoDimmed ? '🍃 Eco-Dimming 50% Activo' : '✨ Pantalla en Alta Definición'}
                </h3>
                <p className="text-slate-300 text-sm md:text-base max-w-md mx-auto">
                  {isEcoDimmed
                    ? 'Atenuación inteligente por inactividad. Presiona cualquier tecla o toca la pantalla para reactivar el 100% de brillo al instante.'
                    : 'Brillo activo (800 nits). Si no hay interacción en 10s, se optimiza el consumo ahorrando 105 Watts/hora automáticamente.'}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block mb-0.5">Potencia Reducida</span>
                  <span className="text-emerald-400 font-bold font-mono">
                    160W ➔ 55W (-65% Energía)
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Reactivación</span>
                  <span className="text-slate-200 font-bold">&lt; 0.2 segundos</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Certificado ESG</span>
                  <span className="text-amber-400 font-bold font-mono">Scope 2 ISO 14064</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Metrics Cards (Monetization & Savings) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
              <div className="flex items-center justify-between text-slate-400 text-sm font-semibold mb-2">
                <span>AHORRO ESTIMADO EN FLOTA (2,000 PANTALLAS)</span>
                <DollarSign className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-4xl md:text-5xl font-black text-emerald-400 font-mono">
                $343,820 <span className="text-xl text-emerald-300">USD/año</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                $93.8k de ahorro de luz + $250k por duplicar vida útil de pantallas 4K (evita quema
                de paneles)
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900/80 border border-amber-500/30 shadow-xl backdrop-blur-xl bg-gradient-to-br from-amber-950/20 to-slate-900">
              <div className="flex items-center justify-between text-amber-300 text-sm font-semibold mb-2">
                <span>FACTURACIÓN BYEBUT ENTERPRISE ($12.50/PANTALLA)</span>
                <Coins className="w-5 h-5 text-amber-400" />
              </div>
              <div className="text-4xl md:text-5xl font-black text-amber-400 font-mono">
                +$300,000 <span className="text-xl text-amber-300">USD/año</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Margen neto ByeBut: 94% • Tasa fija enterprise + telemetría notariada EIP-712
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 shadow-xl flex items-center justify-between">
              <div>
                <span className="text-xs text-emerald-300 font-bold block mb-1">
                  CO₂ EVITADO EN ESTE CASINO
                </span>
                <span className="text-2xl font-black text-slate-100">218.9 Toneladas / año</span>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400 block mb-1">EQUIVALENCIA</span>
                <span className="text-xl font-black text-emerald-400">10,050 Árboles 🌲</span>
              </div>
            </div>
          </div>
        </div>
      ) : isLocked ? (
        /* RESIDENTIAL LOCKDOWN */
        <div className="my-auto py-12 px-8 rounded-3xl bg-slate-900/90 border border-emerald-500/40 text-center max-w-3xl mx-auto shadow-2xl backdrop-blur-xl animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-6">
            <Lock className="w-10 h-10" />
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-100 mb-3">
            Tiempo de Convivencia Familiar
          </h2>
          <p className="text-slate-300 text-lg md:text-xl max-w-xl mx-auto mb-8">
            La televisión se encuentra en pausa por el horario de cena y descanso. ¡Están generando{' '}
            <span className="text-emerald-400 font-bold">+250g de CO₂</span> por desconexión!
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 p-6 rounded-2xl bg-slate-950/80 border border-slate-800 max-w-lg mx-auto">
            <div className="p-3 bg-white rounded-xl shadow-md">
              <QrCode className="w-24 h-24 text-slate-950" />
            </div>
            <div className="text-left text-sm text-slate-400">
              <span className="font-bold text-slate-200 block mb-1">Escanear para desbloquear</span>
              Código:{' '}
              <strong className="text-emerald-400 font-mono">{pairingCode || 'TV-7921'}</strong>.
              Usa la app de ByeBut para extender el tiempo.
            </div>
          </div>
        </div>
      ) : (
        /* RESIDENTIAL AMBIENT DISPLAY */
        <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-7xl mx-auto w-full">
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full max-w-md h-80 md:h-96 rounded-3xl relative overflow-hidden border-2 border-emerald-500/40 bg-slate-950 shadow-2xl group">
              <img
                src={selectedMiner.imageUrl}
                alt={selectedMiner.name}
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase tracking-widest text-emerald-400 font-mono font-bold block mb-1">
                    {selectedMiner.rarity} TIER 1
                  </span>
                  <h3 className="text-2xl font-black text-slate-100">{selectedMiner.name}</h3>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-emerald-500/50 text-emerald-300 text-xs font-mono">
                  PoD Active
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
              <div className="flex items-center justify-between text-slate-400 text-sm font-semibold mb-2">
                <span>TIEMPO DE PANTALLA RESTANTE</span>
                <Clock className="w-5 h-5 text-amber-400" />
              </div>
              <div className="text-4xl md:text-5xl font-black text-slate-100 font-mono">
                {screenTimeRemainingMinutes} <span className="text-xl text-amber-400">minutos</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Límite diario recomendado para el salón: 90 min
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
              <div className="flex items-center justify-between text-slate-400 text-sm font-semibold mb-2">
                <span>CO₂ EVITADO HOY EN EL SALÓN</span>
                <Leaf className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-4xl md:text-5xl font-black text-emerald-400 font-mono">
                +{co2SavedToday.toFixed(2)} <span className="text-xl text-emerald-300">kg CO₂</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Equivalente a 4.1 horas de TV apagada durante el estudio
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 shadow-xl flex items-center justify-between">
              <div>
                <span className="text-xs text-emerald-300 font-bold block mb-1">
                  YIELD GENERADO HOY
                </span>
                <span className="text-3xl font-black text-slate-100">
                  +${selectedMiner.dailyYieldUSD} USD
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400 block mb-1">RACHA FAMILIAR</span>
                <span className="text-2xl font-black text-amber-400">
                  {selectedMiner.streakDays} DÍAS 🔥
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TV Footer Bar & Remote Instructions */}
      <footer className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 font-mono text-slate-200">
            Interactúa con el mouse/teclas
          </span>
          <span>
            {commercialMode === 'casino'
              ? 'Prueba la reactivación instantánea de brillo'
              : 'Alterna Modo Descanso / Ambient'}
          </span>
        </div>
        <div className="font-mono text-slate-400">
          ByeBut Commercial Engine v2.4 • Estándar BEDS-2026
        </div>
      </footer>
    </div>
  );
}
