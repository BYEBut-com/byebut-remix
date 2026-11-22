'use client';

import React, { useState, useEffect } from 'react';
import {
  Tv,
  Radio,
  BatteryCharging,
  ShieldCheck,
  Globe,
  Leaf,
  Cpu,
  School,
  ChevronRight,
  Sparkles,
  TrendingUp,
  Activity,
  Layers,
  Moon,
  Clock,
} from 'lucide-react';

interface NewsItem {
  id: string;
  time: string;
  badge: string;
  title: string;
  summary: string;
  metrics: string;
  region: string;
}

interface Channel {
  id: 'edu-devices' | 'safe-sentinel' | 'green-impact' | 'global-mesh';
  name: string;
  tagline: string;
  frequency: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  news: NewsItem[];
}

const CHANNELS: Channel[] = [
  {
    id: 'edu-devices',
    name: 'Canal 01: Flotas Escolares & Ceibal',
    tagline: 'Monitoreo en Tiempo Real de Terminales Educativos Estatales',
    frequency: '104.2 MHz / EDUNET',
    icon: School,
    color: 'from-blue-500/20 to-cyan-500/10 text-cyan-400 border-cyan-500/30',
    news: [
      {
        id: 'edu-1',
        time: 'HACE 2 MIN',
        badge: 'CICLO TÉRMICO PRESERVADO',
        title: 'Uruguay & Plan Ceibal: 142.800 terminales estabilizan carga al 80%',
        summary:
          'El Governor local evitó 41.200 ciclos destructivos nocturnos en baterías de litio de equipos 1 a 1.',
        metrics: '+3.2 años vida útil estimada',
        region: 'Cono Sur',
      },
      {
        id: 'edu-2',
        time: 'HACE 7 MIN',
        badge: 'RURAL OFFLINE',
        title: 'Escuelas rurales sin conectividad mantienen gobernanza local',
        summary:
          '76 escuelas en zonas aisladas sin enlace 4G operan con filtrado por kernel sin depender de proxies en la nube.',
        metrics: '100% On-Device Ingestion',
        region: 'América Latina',
      },
      {
        id: 'edu-3',
        time: 'HACE 15 MIN',
        badge: 'RECOMPENSAS INACTIVAS',
        title:
          'Incentivo a la desconexión: Alumnos canjean tiempo de estudio por crédito de repuestos',
        summary:
          'La inactividad lectiva sanitaria devenga $BYE educativos para financiar reemplazo de pantallas y teclados.',
        metrics: '$48.200 USD valor comunitario',
        region: 'Global',
      },
    ],
  },
  {
    id: 'safe-sentinel',
    name: 'Canal 02: Safe Sentinel & Noche Segura',
    tagline: 'Protección Infantil Local & Detección de Riesgos 24/7',
    frequency: '98.5 MHz / DEFENSE',
    icon: ShieldCheck,
    color: 'from-emerald-500/20 to-teal-500/10 text-emerald-400 border-emerald-500/30',
    news: [
      {
        id: 'safe-1',
        time: 'HACE 1 MIN',
        badge: 'MODO DESCANSO 3:00 AM',
        title: '89.400 accesos a contenido no pedagógico mitigados en la madrugada',
        summary:
          'Sin VPNs que puedan eludirlo, el Sentinel de bajo nivel redirige los dispositivos a reposo de pantalla.',
        metrics: '0 fugas a DNS no filtrados',
        region: 'Red Educativa',
      },
      {
        id: 'safe-2',
        time: 'HACE 12 MIN',
        badge: 'ZERO KNOWLEDGE',
        title: 'Privacidad por diseño en hogares conectados',
        summary:
          'Los controles se aplican en el dispositivo para minimizar datos que salen hacia servidores externos.',
        metrics: 'Procesamiento local-first',
        region: 'Internacional',
      },
    ],
  },
  {
    id: 'green-impact',
    name: 'Canal 03: Impacto & Carbon Offsets',
    tagline: 'Ahorro Energético y Emisiones Evitadas por Hardware Idle',
    frequency: '106.8 MHz / ECO-GRID',
    icon: Leaf,
    color: 'from-emerald-500/20 to-lime-500/10 text-lime-400 border-lime-500/30',
    news: [
      {
        id: 'eco-1',
        time: 'HACE 4 MIN',
        badge: 'ENERGÍA EVITADA',
        title: 'Ahorro masivo en red eléctrica por apagado térmico dinámico',
        summary:
          'Evitadas 18.4 toneladas de CO2 equivalente en dispositivos en reposo durante el fin de semana.',
        metrics: '-18.4 tCO2e Verificadas',
        region: 'Data Grids',
      },
      {
        id: 'eco-2',
        time: 'HACE 18 MIN',
        badge: 'PROOF-OF-IMPACT',
        title: 'Certificados de neutralidad de carbono emitidos para distritos escolares',
        summary:
          'Distritos educativos monetizan el cuidado del equipo en bonos verdes institucionales.',
        metrics: 'GRI/SASB Automatizado',
        region: 'Global',
      },
    ],
  },
  {
    id: 'global-mesh',
    name: 'Canal 04: Radar Global & Expansión',
    tagline: 'Estadísticas Continentales & Despliegue de Soberanía Digital',
    frequency: '108.0 MHz / SATELLITE',
    icon: Globe,
    color: 'from-purple-500/20 to-indigo-500/10 text-purple-400 border-purple-500/30',
    news: [
      {
        id: 'mesh-1',
        time: 'HACE 3 MIN',
        badge: 'DATOS UNESCO / UNICEF',
        title: '1.300M de niños en edad escolar: La transición hacia el modelo 1 a 1 se acelera',
        summary:
          'Asia y América lideran la dotación técnica escolar mientras África busca soluciones autosuficientes sin cloud.',
        metrics: '200M+ terminales en radar',
        region: '5 Continentes',
      },
      {
        id: 'mesh-2',
        time: 'HACE 9 MIN',
        badge: 'DESPLIEGUE CONTINENTAL',
        title: 'Planes piloto en evaluación para Centroamérica y Japón (GIGA)',
        summary:
          'Adaptación del runtime a Chromebooks y mini-PCs de bajo consumo con distros ligeras.',
        metrics: 'Sub-50ms Inferencia',
        region: 'Cross-Border',
      },
    ],
  },
];

export const ByeButLiveFeed: React.FC = () => {
  const [activeChannelId, setActiveChannelId] = useState<Channel['id']>('edu-devices');
  const [isZapping, setIsZapping] = useState(false);
  const [pulseLive, setPulseLive] = useState(true);

  const activeChannel = CHANNELS.find((c) => c.id === activeChannelId) || CHANNELS[0];

  const handleChannelSwitch = (channelId: Channel['id']) => {
    if (channelId === activeChannelId) return;
    setIsZapping(true);
    setTimeout(() => {
      setActiveChannelId(channelId);
      setIsZapping(false);
    }, 220);
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setPulseLive((prev) => !prev);
    }, 1200);
    return () => clearInterval(interval);
  }, []);

  return (
    <section className="relative w-full py-16 px-4 md:px-8 bg-black/60 border-y border-white/10 backdrop-blur-xl overflow-hidden">
      {/* Glow ambiental */}
      <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Cabecera del Centro de Transmisión */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 pb-6 border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono uppercase tracking-wider mb-3">
              <span
                className={`w-2 h-2 rounded-full bg-red-500 ${pulseLive ? 'opacity-100 scale-110' : 'opacity-40 scale-90'} transition-all`}
              />
              EJEMPLO ILUSTRATIVO — DATOS DE DEMOSTRACIÓN
            </div>
            <h2 className="text-2xl md:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3">
              <Radio className="w-7 h-7 text-cyan-400 animate-pulse" />
              ByeBut Live Wire: Radar Global de Impacto
            </h2>
            <p className="text-sm md:text-base text-gray-400 mt-1 max-w-2xl">
              Vista ilustrativa de cómo se vería la telemetría de flotas educativas,
              preservación de hardware y gobernanza offline. Los números son de ejemplo.
            </p>
          </div>

          {/* Sintonizador / Canales (Zapping) */}
          <div className="flex flex-wrap items-center gap-2 bg-neutral-900/80 p-1.5 rounded-2xl border border-white/10">
            <span className="text-xs font-mono text-gray-500 px-3 flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5" /> CANALES:
            </span>
            {CHANNELS.map((ch, idx) => {
              const Icon = ch.icon;
              const isActive = ch.id === activeChannelId;
              return (
                <button
                  key={ch.id}
                  onClick={() => handleChannelSwitch(ch.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-white/10 text-white border border-white/20 shadow-lg shadow-cyan-500/10 font-semibold'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CH {idx + 1}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pantalla Activa de Canal */}
        <div
          className={`transition-opacity duration-200 ${isZapping ? 'opacity-20 scale-[0.99]' : 'opacity-100 scale-100'}`}
        >
          {/* Header del Canal Seleccionado */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-gradient-to-r from-neutral-900/90 to-neutral-950/90 border border-white/10 mb-6">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border bg-gradient-to-br ${activeChannel.color}`}>
                <activeChannel.icon className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-white">{activeChannel.name}</h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/5 text-gray-400 border border-white/10">
                    {activeChannel.frequency}
                  </span>
                </div>
                <p className="text-xs text-gray-400">{activeChannel.tagline}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono text-gray-400">
              <div className="flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>ESTADO: ACTIVO</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span>LATENCIA: 14ms</span>
              </div>
            </div>
          </div>

          {/* Grid de Noticias y Eventos del Canal */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeChannel.news.map((item) => (
              <div
                key={item.id}
                className="group relative flex flex-col justify-between p-5 rounded-2xl bg-neutral-900/50 hover:bg-neutral-900/80 border border-white/5 hover:border-cyan-500/30 transition-all duration-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-semibold tracking-wide">
                      {item.badge}
                    </span>
                    <span className="text-[10px] font-mono text-gray-500">{item.time}</span>
                  </div>

                  <h4 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors mb-2 line-clamp-2">
                    {item.title}
                  </h4>
                  <p className="text-xs text-gray-400 leading-relaxed mb-4">{item.summary}</p>
                </div>

                <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] font-mono">
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {item.metrics}
                  </span>
                  <span className="text-gray-500">{item.region}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Ticker Informativo */}
        <div className="mt-8 p-3 rounded-xl bg-neutral-950/70 border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span className="font-medium text-gray-300">Protección de Propiedad Intelectual:</span>
            <span>
              Tecnología resguardada bajo secreto industrial y patente pending (2026-10-27).
            </span>
          </div>
          <div className="flex items-center gap-4 text-gray-500 font-mono text-[11px]">
            <span>TOTAL DISPOSITIVOS GOBERNADOS: 342.100+</span>
            <span className="text-emerald-500">● 100% ONLINE</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ByeButLiveFeed;
