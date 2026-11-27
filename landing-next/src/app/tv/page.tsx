'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  Leaf,
  Tv,
  ShieldCheck,
  Coins,
  Clock,
  Lock,
  QrCode,
  Radio,
  DollarSign,
  Power,
  Copy,
  Check,
  Bell,
} from 'lucide-react';

type ConnectionStatus = 'connecting' | 'online' | 'paired' | 'offline';
type CommercialMode = 'residential' | 'casino';
type SessionMode = 'active' | 'ambient' | 'locked' | 'eco_dimmed';

interface TvCommand {
  id: string;
  smart_tv_id: string;
  command: string;
  payload?: { message?: string } | Record<string, unknown> | null;
  status: string;
  created_at: string;
}

interface ToastMsg {
  id: number;
  message: string;
}

/** "21:00" -> minutos desde medianoche. null si el formato no es HH:MM. */
function parseHHMM(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** true si `nowMin` cae dentro de la franja [start,end). Soporta cruce de medianoche. */
function inCurfewRange(nowMin: number, startMin: number, endMin: number): boolean {
  if (startMin === endMin) return false;
  if (startMin < endMin) return nowMin >= startMin && nowMin < endMin;
  return nowMin >= startMin || nowMin < endMin;
}

const BEDTIME_STORAGE_KEY = 'byebut_tv_bedtime';

export default function SmartTVAmbientPage() {
  const [time, setTime] = useState<string>('');
  const [isLocked, setIsLocked] = useState(false);
  // Acumulado real de CO₂ evitado reportado por /smart-tv/session
  const [co2SavedToday, setCo2SavedToday] = useState<number | null>(null);
  const [tvId, setTvId] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isPaired, setIsPaired] = useState(false);
  const [isPoweredOff, setIsPoweredOff] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Comercial / Casino Eco-Dimming State
  const [commercialMode, setCommercialMode] = useState<CommercialMode>('casino');
  const [idleSeconds, setIdleSeconds] = useState(0);
  const [isEcoDimmed, setIsEcoDimmed] = useState(false);

  // Curfew real (modo hogar): defaults BEDS-2026 21:00–07:00 hora local.
  // Si la URL trae bedtime (device flow futuro de my-tvs) se respeta y se
  // persiste en localStorage; si no, defaults honestos.
  const [bedtimeStart, setBedtimeStart] = useState('21:00');
  const [bedtimeEnd, setBedtimeEnd] = useState('07:00');
  const curfewLockedRef = useRef(false);

  // Marca temporal del último reporte de sesión: el beacon de cierre de página
  // estima los minutos transcurridos desde ahí.
  const lastReportAtRef = useRef<number>(Date.now());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Escenario de marketing para la calculadora comercial: no es telemetría.
  // Los números vienen de POST /api/v1/smart-tv/commercial-roi (modelo del
  // servidor) y se rotulan como "escenario estimado".
  const [roiScenario, setRoiScenario] = useState<{
    screenCount: number;
    idleHoursPerDay: number;
    pricePerScreenMonthlyUSD: number;
  } | null>(null);
  const [roiData, setRoiData] = useState<{
    totalCustomerAnnualBenefitUSD: number;
    annualCustomerElectricitySavingsUSD: number;
    annualHardwareLifespanSavingsUSD: number;
    byebutAnnualRevenueUSD: number;
    customerNetAnnualProfitUSD: number;
    customerROI: number;
    annualCO2AvoidedTons: number;
    equivalentTreesPlanted: number;
    annualEnergySavedKWh: number;
  } | null>(null);

  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 5000);
  }, []);

  // Modo de sesión que reporta el backend. Prioridad: apagado/lockdown > eco >
  // contenido activo (casino) > ambient (hogar en pantalla ambiente).
  const currentSessionMode = useCallback((): SessionMode => {
    if (isPoweredOff || isLocked) return 'locked';
    if (isEcoDimmed) return 'eco_dimmed';
    return commercialMode === 'casino' ? 'active' : 'ambient';
  }, [isPoweredOff, isLocked, isEcoDimmed, commercialMode]);

  // 0. Leer ?device= y bedtime de la URL / localStorage (solo cliente).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const device = params.get('device');
    if (device) {
      setTvId(device);
      setIsPaired(true);
      setConnectionStatus('paired');
    }

    // bedtime puede venir como ?bedtime=21:00-07:00, ?bedtime_start=&bedtime_end=
    // o persistido en localStorage desde una sesión previa del device.
    let start = params.get('bedtime_start') || params.get('bedtimeStart') || '';
    let end = params.get('bedtime_end') || params.get('bedtimeEnd') || '';
    const combined = params.get('bedtime');
    if ((!start || !end) && combined) {
      const [s, e] = combined.split('-');
      start = start || s || '';
      end = end || e || '';
    }
    if (!start || !end) {
      try {
        const saved = JSON.parse(localStorage.getItem(BEDTIME_STORAGE_KEY) || '{}') as {
          start?: string;
          end?: string;
        };
        start = start || saved.start || '';
        end = end || saved.end || '';
      } catch {
        /* localStorage corrupto: caemos a defaults */
      }
    }
    if (parseHHMM(start) !== null) setBedtimeStart(start);
    if (parseHHMM(end) !== null) setBedtimeEnd(end);
    if (parseHHMM(start) !== null && parseHHMM(end) !== null) {
      try {
        localStorage.setItem(BEDTIME_STORAGE_KEY, JSON.stringify({ start, end }));
      } catch {
        /* storage no disponible */
      }
    }
  }, []);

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

  // 2. Initialize TV with backend and obtain Pairing Code.
  //    Si la URL trae ?device= la TV ya está paired: NO se llama a /init.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('device')) return; // ya handled en el effect 0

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
            model: commercialMode === 'casino' ? 'Commercial Gaming Display 4K' : 'Smart TV 55" 4K',
            commercialConfig:
              commercialMode === 'casino'
                ? {
                    environment: 'casino',
                    idleDimmingThresholdSeconds: 10,
                    dimmingBrightnessPercent: 50,
                    screenWattageMax: 160,
                    screenWattageDimmed: 55,
                    billingModel: 'saas_per_screen',
                    pricePerScreenMonthlyUSD: 12.5,
                  }
                : {
                    environment: 'residential',
                    idleDimmingThresholdSeconds: 180,
                    dimmingBrightnessPercent: 50,
                    screenWattageMax: 160,
                    screenWattageDimmed: 55,
                    billingModel: 'saas_per_screen',
                    pricePerScreenMonthlyUSD: 3.5,
                  },
          }),
        }).catch(() => null);

        if (res && res.ok) {
          const json = await res.json();
          const data = json?.data;
          if (data?.temporaryTvId) {
            setTvId(data.temporaryTvId);
            setPairingCode(data.pairingCode ?? null);
            setQrPayload(data.qrPayload ?? null);
            setConnectionStatus('online');
          } else {
            setConnectionStatus('offline');
          }
        } else {
          setConnectionStatus('offline');
        }
      } catch {
        setConnectionStatus('offline');
      }
    }

    initTv();
  }, [commercialMode]);

  // 2b. Generar el QR real a partir del qrPayload que devuelve /init
  //     (JSON string con {app, type, code, tvId}). La lib `qrcode` ya está
  //     en las deps de landing-next — no se instaló nada nuevo.
  useEffect(() => {
    if (!qrPayload) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrPayload, {
      width: 192,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  // 3. Polling de comandos remotos cada ~15s.
  //    OJO: el backend marca los comandos como 'delivered' al responder el
  //    GET — hay que ejecutar TODOS los que lleguen en cada respuesta.
  const pollCommands = useCallback(async () => {
    if (!tvId) return;
    try {
      const res = await fetch(`/api/v1/smart-tv/${encodeURIComponent(tvId)}/poll-commands`, {
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return;
      const json = await res.json();
      const commands: TvCommand[] = Array.isArray(json?.commands) ? json.commands : [];

      for (const cmd of commands) {
        const payloadMessage =
          cmd.payload && typeof cmd.payload === 'object' && 'message' in cmd.payload
            ? String((cmd.payload as { message?: unknown }).message ?? '')
            : '';

        switch (cmd.command) {
          case 'lock':
            curfewLockedRef.current = false; // lockdown remoto, no de horario
            setIsLocked(true);
            showToast('Bloqueo remoto aplicado por el panel familiar');
            break;
          case 'unlock':
            curfewLockedRef.current = false;
            setIsLocked(false);
            showToast('Desbloqueo remoto aplicado por el panel familiar');
            break;
          case 'ambient':
            // En modo hogar la vista desbloqueada YA es ambient; en casino
            // baja el eco-dimming para mostrar el modo ambiente.
            setIsLocked(false);
            if (commercialMode === 'casino') setIsEcoDimmed(true);
            showToast('Modo ambient activado remotamente');
            break;
          case 'power_off':
            setIsPoweredOff(true);
            setIsEcoDimmed(false);
            showToast('Señal de apagado recibida — pantalla en standby');
            break;
          case 'eco_dim':
            setIsEcoDimmed(true);
            showToast('Eco-dimming remoto activado (50% brillo)');
            break;
          case 'eco_bright':
            setIsEcoDimmed(false);
            showToast('Brillo restaurado al 100%');
            break;
          case 'volume_limit':
            // La PWA no controla volumen de parlantes: se acusa recibo honesto.
            showToast('Límite de volumen registrado (sin control de audio en esta PWA)');
            break;
          case 'notify':
            showToast(payloadMessage || 'Notificación del panel ByeBut');
            break;
          default:
            // Comando desconocido: no romper el loop, solo registrar.
            showToast(`Comando remoto recibido: ${cmd.command}`);
        }
      }
    } catch {
      /* red caída: se reintenta en el próximo tick */
    }
  }, [tvId, commercialMode, showToast]);

  useEffect(() => {
    if (!tvId) return;
    // Primer poll casi inmediato para no esperar 15s al primer comando.
    const first = setTimeout(pollCommands, 3000);
    const interval = setInterval(pollCommands, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [tvId, pollCommands]);

  // 3b. Curfew real en modo hogar: dentro de la franja bedtime la TV se
  //     bloquea sola; al salir de la franja se desbloquea (salvo lockdown
  //     remoto, que tiene prioridad y no se revierte por horario).
  useEffect(() => {
    if (commercialMode !== 'residential' || !tvId) return;

    const startMin = parseHHMM(bedtimeStart);
    const endMin = parseHHMM(bedtimeEnd);
    if (startMin === null || endMin === null) return;

    const checkCurfew = () => {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (inCurfewRange(nowMin, startMin, endMin)) {
        if (!isLocked) {
          curfewLockedRef.current = true;
          setIsLocked(true);
        }
      } else if (curfewLockedRef.current) {
        // Terminó la franja horaria: solo se revierte el bloqueo que el
        // propio curfew aplicó, nunca uno remoto.
        curfewLockedRef.current = false;
        setIsLocked(false);
      }
    };

    checkCurfew();
    const interval = setInterval(checkCurfew, 30000);
    return () => clearInterval(interval);
    // isLocked se lee vía closure en cada tick; la dependencia lo re-crea
    // solo cuando cambia el modo comercial o el horario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commercialMode, tvId, bedtimeStart, bedtimeEnd]);

  // 4. Periodic Session Ingestion (cada 60s) con dedup_key idempotente.
  //    El backend calcula watts evitados por mode: ambient/locked ~92% del
  //    baseline; eco_dimmed = baseline - wattageDimmed del commercialConfig.
  const sendSession = useCallback(
    async (durationMinutes: number, keepalive = false) => {
      if (!tvId) return;
      const mode = currentSessionMode();
      const isActiveOrDimmed = mode === 'active' || mode === 'eco_dimmed';
      // dedup_key determinístico por ventana de sesión: la ventana arranca en
      // lastReportAt (último reporte exitoso). Si el fetch falla y el próximo
      // tick reintenta el MISMO intervalo, la key es idéntica y el backend
      // (smart_tv_sessions.dedup_key, índice único) devuelve el registro
      // original sin contar dos veces. Una ventana nueva = key nueva.
      const windowStart = lastReportAtRef.current;
      const body = {
        smartTvId: tvId,
        durationMinutes,
        appName:
          mode === 'eco_dimmed'
            ? 'Eco-Dimming BEDS-2026 (50% brillo)'
            : mode === 'locked'
              ? isPoweredOff
                ? 'Standby (power_off remoto)'
                : 'Curfew Lockdown'
              : mode === 'ambient'
                ? 'Ambient Display'
                : 'Active Screen',
        mode,
        // Key estable por ventana [windowStart, ahora): idempotente ante
        // retries del mismo intervalo; distinta para cada ventana nueva.
        dedupKey: `sess:${tvId}:${new Date(windowStart).toISOString()}`,
        // wattsBaseline solo cuando el modo consume/resta potencia medible;
        // en ambient/locked el servicio asume standby implícito.
        ...(isActiveOrDimmed ? { wattsBaseline: 160 } : {}),
        region: 'global',
      };

      try {
        const res = await fetch('/api/v1/smart-tv/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          ...(keepalive ? { keepalive: true } : {}),
        });
        // La ventana solo avanza si el backend confirmó: si falla (red o 5xx)
        // el próximo tick reintenta el mismo intervalo con el MISMO dedupKey
        // → idempotente, sin pérdida ni doble conteo.
        if (res.ok) {
          lastReportAtRef.current = Date.now();
          const json = await res.json().catch(() => null);
          const grams = json?.data?.co2GramsAvoided;
          if (typeof grams === 'number' && grams > 0) {
            setCo2SavedToday((prev) => Number(((prev ?? 0) + grams / 1000).toFixed(3)));
          }
        }
      } catch {
        /* backend caído: la sesión se pierde, el badge de conexión lo refleja */
      }
    },
    [tvId, currentSessionMode, isPoweredOff]
  );

  useEffect(() => {
    if (!tvId) return;
    const sessionInterval = setInterval(() => {
      void sendSession(1);
    }, 60000);
    return () => clearInterval(sessionInterval);
  }, [tvId, sendSession]);

  // 4b. Beacon de cierre: al ocultarse la pestaña (o pagehide) se envía una
  //     sesión keepalive con los minutos transcurridos desde el último
  //     reporte. El intervalo de 60s puede ser throttled por el browser.
  useEffect(() => {
    if (!tvId) return;

    const flushSession = () => {
      const elapsedMin = (Date.now() - lastReportAtRef.current) / 60000;
      if (elapsedMin < 0.5) return; // menos de 30s: no vale un reporte
      // durationMinutes exige min 1 en la validación del backend; redondeamos
      // hacia arriba para no sub-contar la sesión que quedó sin reportar.
      void sendSession(Math.max(1, Math.round(elapsedMin * 10) / 10), true);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSession();
    };
    const onPageHide = () => flushSession();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [tvId, sendSession]);

  // 5. Escenario comercial ROI — calculado por el backend, rotulado como estimación
  useEffect(() => {
    if (commercialMode !== 'casino') return;

    const scenario = { screenCount: 2000, idleHoursPerDay: 8, pricePerScreenMonthlyUSD: 12.5 };
    setRoiScenario(scenario);
    setRoiData(null);

    fetch('/api/v1/smart-tv/commercial-roi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        screenCount: scenario.screenCount,
        idleHoursPerDay: scenario.idleHoursPerDay,
        industry: 'casino',
        billingModel: 'saas_per_screen',
        pricePerScreenMonthlyUSD: scenario.pricePerScreenMonthlyUSD,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) setRoiData(json.data);
      })
      .catch(() => setRoiData(null));
  }, [commercialMode]);

  // 6. Clock updater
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

  const connectionBadge = () => {
    const map: Record<ConnectionStatus, { label: string; cls: string }> = {
      connecting: { label: 'Conectando…', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
      online: {
        label: 'En línea',
        cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40',
      },
      paired: {
        label: 'Emparejada',
        cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40',
      },
      offline: { label: 'Sin backend', cls: 'bg-red-500/10 text-red-400 border-red-500/40' },
    };
    const b = map[connectionStatus];
    return (
      <span
        className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${b.cls}`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            connectionStatus === 'offline' ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'
          }`}
        />
        {b.label}
      </span>
    );
  };

  const copyPairingCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      showToast('No se pudo copiar el código');
    }
  };

  return (
    <div
      className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-8 md:p-14 overflow-hidden select-none font-sans transition-all duration-700 ${
        isEcoDimmed && !isPoweredOff ? 'brightness-50 saturate-75' : 'brightness-100'
      } ${isPoweredOff ? 'bg-black' : ''}`}
    >
      {/* Standby total: power_off remoto. Pantalla negra honesta. */}
      {isPoweredOff ? (
        <div className="my-auto flex flex-col items-center gap-6 text-center">
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 text-slate-500">
            <Power className="w-16 h-16" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-300 tracking-wide">
              ByeBut TV — standby
            </h2>
            <p className="text-sm text-slate-500 mt-2 max-w-md">
              Apagado remoto recibido del panel. La sesión sigue reportándose como standby para
              acreditar el ahorro de energía.
            </p>
          </div>
          <button
            onClick={() => {
              setIsPoweredOff(false);
              showToast('Pantalla reactivada localmente');
            }}
            className="px-6 py-3 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm hover:bg-emerald-400 transition cursor-pointer"
          >
            Reactivar pantalla
          </button>
        </div>
      ) : (
        <>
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
                  {isLocked && (
                    <span className="px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" /> LOCKDOWN
                    </span>
                  )}
                </div>
                <p className="text-sm md:text-base text-slate-400 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Protocolo Universal BEDS-2026
                  • Eficiencia por Inactividad
                </p>
              </div>
            </div>

            {/* Mode Selector & TV Clock */}
            <div className="flex items-center gap-4">
              {connectionBadge()}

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

              {(pairingCode || tvId) && (
                <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-900 border border-emerald-500/30 text-xs font-mono">
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span className="text-slate-400">ID:</span>
                  <span className="text-emerald-300 font-black text-sm">{pairingCode || tvId}</span>
                  {pairingCode && (
                    <button
                      onClick={copyPairingCode}
                      title="Copiar código de emparejamiento"
                      className="ml-1 p-1 rounded-lg text-slate-400 hover:text-emerald-300 hover:bg-slate-800 transition cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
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
                      <span className="text-slate-400 block mb-0.5">
                        Potencia Reducida (diseño)
                      </span>
                      <span className="text-emerald-400 font-bold font-mono">
                        160W ➔ 55W (-65% Energía)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Reactivación</span>
                      <span className="text-slate-200 font-bold">&lt; 0.2 segundos</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Marco de reporte ESG</span>
                      <span className="text-amber-400 font-bold font-mono">
                        Scope 2 / ISO 14064
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 text-center">
                    Valores de especificación del protocolo BEDS-2026 — estimación de ingeniería, no
                    medición en campo.
                  </p>
                </div>
              </div>

              {/* Right Metrics Cards (Monetization & Savings) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-[11px] font-bold text-center">
                  ⚠ ESCENARIO ILUSTRATIVO — valores estimados por el modelo comercial, no telemetría
                  medida
                </div>

                <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
                  <div className="flex items-center justify-between text-slate-400 text-sm font-semibold mb-2">
                    <span>
                      AHORRO ESTIMADO EN FLOTA (
                      {roiScenario ? roiScenario.screenCount.toLocaleString('es-ES') : '—'}{' '}
                      PANTALLAS)
                    </span>
                    <DollarSign className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="text-4xl md:text-5xl font-black text-emerald-400 font-mono">
                    {roiData
                      ? `$${Math.round(roiData.totalCustomerAnnualBenefitUSD).toLocaleString('es-ES')}`
                      : '—'}{' '}
                    <span className="text-xl text-emerald-300">USD/año</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    {roiData
                      ? `$${Math.round(roiData.annualCustomerElectricitySavingsUSD).toLocaleString('es-ES')} de ahorro de luz + $${Math.round(roiData.annualHardwareLifespanSavingsUSD).toLocaleString('es-ES')} por extensión de vida útil de paneles (supuesto del modelo)`
                      : 'Cargando escenario del modelo comercial…'}
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-slate-900/80 border border-amber-500/30 shadow-xl backdrop-blur-xl bg-gradient-to-br from-amber-950/20 to-slate-900">
                  <div className="flex items-center justify-between text-amber-300 text-sm font-semibold mb-2">
                    <span>
                      FACTURACIÓN BYEBUT ENTERPRISE
                      {roiScenario ? ` ($${roiScenario.pricePerScreenMonthlyUSD}/PANTALLA)` : ''}
                    </span>
                    <Coins className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="text-4xl md:text-5xl font-black text-amber-400 font-mono">
                    {roiData
                      ? `+$${Math.round(roiData.byebutAnnualRevenueUSD).toLocaleString('es-ES')}`
                      : '—'}{' '}
                    <span className="text-xl text-amber-300">USD/año</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    {roiData
                      ? `ROI estimado del cliente: ${roiData.customerROI}% • Modelo SaaS por pantalla (escenario, no contrato)`
                      : 'Cargando escenario del modelo comercial…'}
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 shadow-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs text-emerald-300 font-bold block mb-1">
                      CO₂ EVITADO (ESCENARIO FLOTA)
                    </span>
                    <span className="text-2xl font-black text-slate-100">
                      {roiData ? `${roiData.annualCO2AvoidedTons} Toneladas / año` : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block mb-1">EQUIVALENCIA</span>
                    <span className="text-xl font-black text-emerald-400">
                      {roiData
                        ? `${roiData.equivalentTreesPlanted.toLocaleString('es-ES')} Árboles`
                        : '—'}
                    </span>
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
                La televisión se encuentra en pausa por el horario de cena y descanso
                {curfewLockedRef.current
                  ? ` (${bedtimeStart}–${bedtimeEnd} hora local)`
                  : ' (bloqueo remoto)'}
                . ¡Están generando <span className="text-emerald-400 font-bold">CO₂</span> por
                desconexión!
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-6 p-6 rounded-2xl bg-slate-950/80 border border-slate-800 max-w-lg mx-auto">
                <div className="p-3 bg-white rounded-xl shadow-md">
                  {qrDataUrl ? (
                    // QR real generado desde el qrPayload de /init
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt="QR de emparejamiento ByeBut TV"
                      className="w-24 h-24"
                    />
                  ) : (
                    // Sin payload (device ya paired o backend offline): placeholder honesto
                    <QrCode className="w-24 h-24 text-slate-950" />
                  )}
                </div>
                <div className="text-left text-sm text-slate-400">
                  <span className="font-bold text-slate-200 block mb-1">
                    {qrDataUrl ? 'Escanear para desbloquear' : 'Código de emparejamiento'}
                  </span>
                  Código:{' '}
                  <strong className="text-emerald-400 font-mono">
                    {pairingCode || tvId || '—'}
                  </strong>
                  . Usa la app de ByeBut para extender el tiempo.
                </div>
              </div>
            </div>
          ) : (
            /* RESIDENTIAL AMBIENT DISPLAY */
            <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-7xl mx-auto w-full">
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="w-full max-w-md h-80 md:h-96 rounded-3xl relative overflow-hidden border-2 border-emerald-500/40 bg-gradient-to-br from-slate-900 to-slate-950 shadow-2xl group flex flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="p-6 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <Tv className="w-16 h-16" />
                  </div>
                  <div>
                    <span className="text-xs uppercase tracking-widest text-emerald-400 font-mono font-bold block mb-1">
                      NODO AMBIENT SIN MINERO VINCULADO
                    </span>
                    <h3 className="text-2xl font-black text-slate-100">
                      Pantalla en modo ambiente
                    </h3>
                    <p className="text-sm text-slate-400 mt-2 max-w-xs mx-auto">
                      {isPaired
                        ? 'Televisor emparejado. Las sesiones se reportan como ambient para acreditar el ahorro de energía.'
                        : 'Este televisor no tiene una cuenta emparejada ni un minero asignado. Escanea el código de emparejamiento para vincularlo a tu familia.'}
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-500/50 text-slate-400 text-xs font-mono">
                    {isPaired ? 'Emparejada — reportando sesiones' : 'PoD Inactivo'}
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
                    <span className="text-3xl text-slate-500">—</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    Sin fuente de datos: el límite diario vive en my-tvs (requiere auth del padre) y
                    no está disponible en esta PWA.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
                  <div className="flex items-center justify-between text-slate-400 text-sm font-semibold mb-2">
                    <span>CO₂ EVITADO HOY EN EL SALÓN</span>
                    <Leaf className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="text-4xl md:text-5xl font-black text-emerald-400 font-mono">
                    {co2SavedToday !== null ? (
                      <>
                        +{co2SavedToday.toFixed(2)}{' '}
                        <span className="text-xl text-emerald-300">kg CO₂</span>
                      </>
                    ) : (
                      <span className="text-3xl text-slate-500">— sin datos</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    {co2SavedToday !== null
                      ? 'Acumulado real de sesiones registradas por este televisor'
                      : 'Se acumulará cuando el televisor reporte sesiones al backend.'}
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 shadow-xl flex items-center justify-between opacity-70">
                  <div>
                    <span className="text-xs text-emerald-300 font-bold block mb-1">
                      YIELD GENERADO HOY
                    </span>
                    <span className="text-3xl font-black text-slate-500">—</span>
                    <span className="text-[10px] text-slate-500 block mt-1">
                      Sin minero vinculado
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block mb-1">RACHA FAMILIAR</span>
                    <span className="text-2xl font-black text-slate-500">—</span>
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
        </>
      )}

      {/* Toast de comandos remotos (notify / confirmaciones) */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 border border-emerald-500/40 shadow-2xl text-sm text-slate-100 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
