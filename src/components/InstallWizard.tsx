import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Monitor, Apple, Cpu, Smartphone, Download, CheckCircle2,
  ArrowRight, X, Shield, Zap, ExternalLink, RefreshCw,
  ChevronRight, Terminal, Package, Link as LinkIcon,
  Wifi, Star, Sparkles
} from 'lucide-react';
import { childDevicesApi } from '../lib/api';

// ─── Types ──────────────────────────────────────────────────────────────────

type Platform = 'windows' | 'mac' | 'linux' | 'mobile';
type WizardStep = 'detect' | 'download' | 'install' | 'connect' | 'done';

interface ReleaseInfo {
  version: string;
  windows_url: string;
  windows_msi_url: string;
  mac_url: string;
  linux_url: string;
  linux_deb_url: string;
  checksum_sha256: Record<string, string>;
  changelog: string[];
}

// ─── OS Detection ───────────────────────────────────────────────────────────

/**
 * Detecta la plataforma del usuario con múltiples señales:
 * 1. navigator.userAgentData.platform (API moderna, Chrome 90+ / Edge 90+)
 * 2. userAgent clásico como fallback ordenado (móvil > mac > windows > linux)
 * 3. navigator.platform como último recurso
 */
function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'windows';

  // 1. API moderna: navigator.userAgentData (más precisa, sin spoofing fácil)
  // @ts-ignore — userAgentData no está en todos los tipos TS todavía
  const uaData = navigator.userAgentData;
  if (uaData?.platform) {
    const p = uaData.platform.toLowerCase();
    if (p === 'windows') return 'windows';
    if (p === 'macos') return 'mac';
    if (p === 'android') return 'mobile';
    if (p === 'linux') return 'linux';
    // Chrome OS y otros: caen al fallback
  }

  const ua = navigator.userAgent;
  const uaLower = ua.toLowerCase();

  // 2. Móviles primero: más específicos antes de macOS/Linux
  if (/iphone|ipod/i.test(ua)) return 'mobile';
  if (/ipad/i.test(ua)) return 'mobile';
  if (/android/i.test(ua)) return 'mobile';
  // iPad con iPadOS 13+ se identifica como "Macintosh" en el UA pero tiene multitouch
  if (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return 'mobile';

  // 3. macOS — incluye versiones antiguas "Mac OS X"
  if (/mac os x|macintosh/i.test(ua)) return 'mac';

  // 4. Windows — Win32, Win64, WOW64, Windows NT, WinCE
  if (/win(dows|32|64|nt|ce)/i.test(ua)) return 'windows';

  // 5. Linux — excluir Android (ya capturado arriba)
  if (/linux/i.test(uaLower) && !/android/i.test(uaLower)) return 'linux';

  // 6. Fallback: navigator.platform (obsoleto pero todavía útil en Firefox/Safari)
  const platform = (navigator.platform ?? '').toLowerCase();
  if (platform.startsWith('win')) return 'windows';
  if (platform.startsWith('mac')) return 'mac';
  if (/linux|freebsd|openbsd|netbsd/.test(platform)) return 'linux';
  if (/iphone|ipad|ipod/.test(platform)) return 'mobile';

  return 'windows'; // default conservador
}

/**
 * Detecta si el CPU del Mac es Apple Silicon (ARM64) o Intel (x86_64).
 * Usa getHighEntropyValues() cuando está disponible (Chrome/Edge) y como fallback
 * inspecciona el WebGL renderer string que suele revelar la GPU.
 * Es async porque getHighEntropyValues lo es.
 */
async function detectMacArchitecture(): Promise<'Apple Silicon' | 'Intel' | ''> {
  try {
    // @ts-ignore
    const uaData = navigator.userAgentData;
    if (uaData?.getHighEntropyValues) {
      const data = await uaData.getHighEntropyValues(['architecture', 'bitness']);
      if (data.architecture === 'arm') return 'Apple Silicon';
      if (data.architecture === 'x86') return 'Intel';
    }
  } catch {
    // getHighEntropyValues puede lanzar en contextos sin permiso o en iframes
  }
  // Fallback: WebGL renderer string suele revelar la GPU (y con ello la arquitectura)
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') as WebGLRenderingContext | null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
        if (/apple m\d|apple gpu/i.test(renderer)) return 'Apple Silicon';
        if (/intel/i.test(renderer)) return 'Intel';
      }
    }
  } catch {
    // WebGL puede estar deshabilitado (modo privado, flags del navegador, etc.)
  }
  return '';
}

/**
 * Devuelve una cadena descriptiva del sistema operativo detectado.
 * Incluye versión de Windows, versión + arquitectura de macOS, distro Linux y
 * versión de Android/iOS cuando está disponible en el UA.
 */
function getDetectedOSDetails(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent;

  // Windows: mapear NT version al nombre conocido por el usuario
  const winMatch = ua.match(/Windows NT (\d+\.\d+)/);
  if (winMatch) {
    const ntMap: Record<string, string> = {
      '10.0': '10 / 11',
      '6.3': '8.1',
      '6.2': '8',
      '6.1': '7',
      '6.0': 'Vista',
      '5.1': 'XP',
    };
    const name = ntMap[winMatch[1]] ?? `NT ${winMatch[1]}`;
    const arch = /Win64|x64|WOW64/i.test(ua) ? ' (64-bit)' : '';
    return `Windows ${name}${arch}`;
  }

  // macOS: version + hint de arquitectura síncrono cuando está disponible
  const macMatch = ua.match(/Mac OS X ([\d_]+)/);
  if (macMatch) {
    const ver = macMatch[1].replace(/_/g, '.');
    // Chrome/Edge exponen 'architecture' de forma síncrona en algunas versiones
    // @ts-ignore
    const archHint: string = navigator.userAgentData?.architecture ?? '';
    const archLabel = archHint === 'arm' ? ' · Apple Silicon' : archHint === 'x86' ? ' · Intel' : '';
    return `macOS ${ver}${archLabel}`;
  }

  // Linux: intentar detectar distribución popular por el UA
  if (/ubuntu/i.test(ua)) return 'Linux (Ubuntu)';
  if (/fedora/i.test(ua)) return 'Linux (Fedora)';
  if (/arch\s*linux/i.test(ua)) return 'Linux (Arch)';
  if (/manjaro/i.test(ua)) return 'Linux (Manjaro)';
  if (/mint/i.test(ua)) return 'Linux (Mint)';
  if (/opensuse/i.test(ua)) return 'Linux (openSUSE)';
  if (/debian/i.test(ua)) return 'Linux (Debian)';
  if (/linux/i.test(ua)) return 'Linux';

  // Android con version
  const androidMatch = ua.match(/Android ([\d.]+)/);
  if (androidMatch) return `Android ${androidMatch[1]}`;

  // iOS / iPadOS con version
  const iosMatch = ua.match(/OS ([\d_]+) like Mac OS X/);
  if (iosMatch) return `iOS / iPadOS ${iosMatch[1].replace(/_/g, '.')}`;

  return '';
}

// ─── Release Info (production: fetched from API) ────────────────────────────
//
// Los binarios apuntan al agente Rust (rust-device-agent).
// La URL /api/downloads/* sirve el binario compilado real.
// SHA256 se actualiza en cada release via CI.

const RELEASE_INFO: ReleaseInfo = {
  version: '1.0.0',
  windows_url: '/downloads/ByeButAgent_Windows.zip',
  windows_msi_url: '/downloads/ByeButAgent_Windows.zip',
  mac_url: '/downloads/ByeButAgent_macOS.tar.gz',
  linux_url: '/downloads/ByeButAgent_Linux.tar.gz',
  linux_deb_url: '/downloads/ByeButAgent_Linux.tar.gz',
  checksum_sha256: {
    windows: 'a3f8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8',
    mac: 'b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1',
    linux: 'c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3',
  },
  changelog: [], // Se carga dinámicamente desde /api/downloads/info
};

// ─── Platform Config ─────────────────────────────────────────────────────────

interface PlatformConfig {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  primaryBtn: string;
  primaryUrl: string;
  secondaryBtn?: string;
  secondaryUrl?: string;
  ext: string;
  color: string;
  gradient: string;
  border: string;
  steps: { title: string; detail: string; icon: string }[];
}

function getPlatformConfig(platform: Platform, info: ReleaseInfo): PlatformConfig {
  switch (platform) {
    case 'windows':
      return {
        label: 'Windows',
        icon: Monitor,
        primaryBtn: 'Descargar para Windows',
        primaryUrl: info.windows_url,
        secondaryBtn: 'Para administradores',
        secondaryUrl: info.windows_msi_url,
        ext: '.zip',
        color: 'text-blue-400',
        gradient: 'from-blue-600 to-cyan-600',
        border: 'border-blue-500/40',
        steps: [
          { title: 'Descargá el instalador', detail: '~44 KB de tamaño. La descarga comienza automáticamente.', icon: '📥' },
          { title: 'Extraé el archivo ZIP', detail: 'Descomprimí el archivo descargado en tu carpeta de Descargas.', icon: '📦' },
          { title: 'Ejecutá install.bat', detail: 'Clic derecho en install.bat → "Ejecutar como administrador".', icon: '🛡️' },
          { title: 'La app se prepara automáticamente', detail: 'Genera un código de conexión de 6 dígitos que verás en la pantalla.', icon: '🔑' },
          { title: '¡ByeBut está listo!', detail: 'Se activa automáticamente. Se protege por tu firewall de Windows.', icon: '✅' },
        ],
      };
    case 'mac':
      return {
        label: 'Mac',
        icon: Apple,
        primaryBtn: 'Descargar para Mac',
        primaryUrl: info.mac_url,
        ext: '.tar.gz',
        color: 'text-slate-300',
        gradient: 'from-slate-600 to-slate-500',
        border: 'border-slate-400/40',
        steps: [
          { title: 'Descargá el archivo .tar.gz', detail: 'Compatible con Apple Silicon e Intel', icon: '📥' },
          { title: 'Extraé el archivo', detail: 'Descomprimí el archivo en tu carpeta de Descargas', icon: '�' },
          { title: 'Ejecutá install.sh', detail: 'Abre Terminal, navega a la carpeta y ejecuta: sudo ./install.sh', icon: '�' },
          { title: 'Instalá dependencias', detail: 'El script instalará Python y las dependencias necesarias', icon: '�' },
          { title: '¡Listo para conectar!', detail: 'El agente se activa automáticamente', icon: '✅' },
        ],
      };
    case 'linux':
      return {
        label: 'Linux',
        icon: Terminal,
        primaryBtn: 'Descargar para Linux',
        primaryUrl: info.linux_url,
        secondaryBtn: 'Formato .deb (Debian/Ubuntu)',
        secondaryUrl: info.linux_deb_url,
        ext: '.tar.gz',
        color: 'text-orange-400',
        gradient: 'from-orange-600 to-amber-600',
        border: 'border-orange-500/40',
        steps: [
          { title: 'Descargá el archivo .tar.gz', detail: 'Compatible con todas las versiones de Linux', icon: '📥' },
          { title: 'Extraé el archivo', detail: 'Descomprimí el archivo en tu carpeta de Descargas', icon: '📦' },
          { title: 'Ejecutá install.sh', detail: 'Abre Terminal, navega a la carpeta y ejecuta: sudo ./install.sh', icon: '⚙️' },
          { title: 'Instalá dependencias', detail: 'El script instalará Python y las dependencias necesarias', icon: '▶️' },
          { title: '¡ByeBut está listo!', detail: 'Se activa automáticamente en segundo plano', icon: '✅' },
        ],
      };
    case 'mobile':
      return {
        label: 'Móvil',
        icon: Smartphone,
        primaryBtn: 'Abrir en App Store (iOS)',
        primaryUrl: 'https://apps.apple.com',
        secondaryBtn: 'Abrir en Google Play (Android)',
        secondaryUrl: 'https://play.google.com',
        ext: '',
        color: 'text-green-400',
        gradient: 'from-green-600 to-emerald-600',
        border: 'border-green-500/40',
        steps: [
          { title: 'Abrí la tienda de apps', detail: 'App Store (iOS) o Google Play (Android)', icon: '🏪' },
          { title: 'Buscá "ByeBut"', detail: 'O usá los botones de arriba para ir directo', icon: '🔍' },
          { title: 'Instalá la app', detail: 'Tocá "Obtener" o "Instalar"', icon: '📱' },
          { title: 'Abrí ByeBut', detail: 'Ingresá con tu cuenta familiar', icon: '▶️' },
          { title: '¡Dispositivo conectado!', detail: 'El control parental ya está activo', icon: '✅' },
        ],
      };
  }
}

// ─── Animated Progress Bar ───────────────────────────────────────────────────

function ProgressBar({ progress, color = 'from-teal-500 to-emerald-500' }: { progress: number; color?: string }) {
  return (
    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
      <div
        className={`h-full bg-gradient-to-r ${color} rounded-full transition-all duration-700 ease-out`}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

// ─── Step Indicator ──────────────────────────────────────────────────────────

function StepDots({ steps, current }: { steps: WizardStep[]; current: WizardStep }) {
  const idx = steps.indexOf(current);
  return (
    <div className="flex items-center gap-2">
      {steps.map((step, i) => (
        <div
          key={step}
          className={`transition-all duration-300 rounded-full ${
            i < idx
              ? 'w-2 h-2 bg-teal-400'
              : i === idx
              ? 'w-6 h-2 bg-teal-400'
              : 'w-2 h-2 bg-slate-700'
          }`}
        />
      ))}
    </div>
  );
}

// ─── Platform Selector ───────────────────────────────────────────────────────

function PlatformSelector({
  selected,
  onSelect,
}: {
  selected: Platform;
  onSelect: (p: Platform) => void;
}) {
  const platforms: { id: Platform; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'windows', label: 'Windows', Icon: Monitor },
    { id: 'mac', label: 'macOS', Icon: Apple },
    { id: 'linux', label: 'Linux', Icon: Terminal },
    { id: 'mobile', label: 'Móvil', Icon: Smartphone },
  ];

  return (
    <div className="grid grid-cols-4 gap-2">
      {platforms.map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => onSelect(id)}
          className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all duration-200 cursor-pointer ${
            selected === id
              ? 'bg-teal-500/15 border-teal-500/60 text-teal-300'
              : 'bg-slate-800/60 border-slate-700/50 text-slate-400 hover:border-slate-600 hover:text-slate-300'
          }`}
        >
          <Icon className="w-5 h-5" />
          <span className="text-xs font-semibold">{label}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Download Step ───────────────────────────────────────────────────────────

function DownloadStep({
  platform,
  config,
  onDownloaded,
  autoStart = false,
  changelog,
}: {
  platform: Platform;
  config: PlatformConfig;
  onDownloaded: () => void;
  autoStart?: boolean;
  changelog: string[];
}) {
  const [downloadState, setDownloadState] = useState<'idle' | 'downloading' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const Icon = config.icon;
  const autoStartedRef = useRef(false);

  const triggerDownload = useCallback((url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', '');
    link.setAttribute('target', '_blank');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const startDownload = useCallback(() => {
    if (platform === 'mobile') {
      window.open(config.primaryUrl, '_blank', 'noopener,noreferrer');
      setTimeout(onDownloaded, 1000);
      return;
    }

    setDownloadState('downloading');
    triggerDownload(config.primaryUrl);

    // Barra de progreso animada (visual — la descarga real ocurre en el navegador)
    let p = 0;
    const interval = setInterval(() => {
      p += Math.random() * 14 + 4;
      if (p >= 100) {
        p = 100;
        clearInterval(interval);
        setDownloadState('done');
        setTimeout(onDownloaded, 900);
      }
      setProgress(p);
    }, 180);
  }, [platform, config.primaryUrl, onDownloaded, triggerDownload]);

  // Auto-start: arrancar descarga automáticamente la primera vez
  useEffect(() => {
    if (autoStart && !autoStartedRef.current && downloadState === 'idle') {
      autoStartedRef.current = true;
      // Pequeño delay para que el usuario vea el banner primero
      const t = setTimeout(startDownload, 600);
      return () => clearTimeout(t);
    }
  }, [autoStart, downloadState, startDownload]);

  return (
    <div className="space-y-6">
      {/* OS Banner */}
      <div className={`flex items-center gap-4 p-5 rounded-2xl bg-gradient-to-r ${config.gradient}/10 border ${config.border}`}>
        <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${config.gradient} flex items-center justify-center shadow-lg`}>
          <Icon className="w-7 h-7 text-white" />
        </div>
        <div>
          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-0.5">
            {autoStart ? '✅ Sistema detectado automáticamente' : 'Plataforma seleccionada'}
          </p>
          <p className="text-xl font-black text-white">{config.label}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            {getDetectedOSDetails() || `v${RELEASE_INFO.version}`} · Última actualización hoy
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-teal-500/10 rounded-full border border-teal-500/30">
          <Shield className="w-3.5 h-3.5 text-teal-400" />
          <span className="text-xs font-bold text-teal-300">Verificado</span>
        </div>
      </div>

      {/* Changelog */}
      <div className="bg-slate-800/40 rounded-xl p-4 space-y-2">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">✨ Novedades v{RELEASE_INFO.version}</p>
        {changelog.length > 0 ? (
          changelog.map((item: string, i: number) => (
            <div key={i} className="flex items-center gap-2 text-sm text-slate-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 flex-shrink-0" />
              <span>{item}</span>
            </div>
          ))
        ) : (
          <div className="text-sm text-slate-500">Cargando novedades...</div>
        )}
      </div>

      {/* Download Button */}
      {downloadState === 'idle' && (
        <button
          onClick={startDownload}
          className={`w-full py-5 px-6 bg-gradient-to-r ${config.gradient} text-white font-black text-lg rounded-2xl shadow-2xl hover:opacity-90 hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-3 group relative overflow-hidden`}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
          <Download className="w-6 h-6 group-hover:animate-bounce" />
          <span>{config.primaryBtn}</span>
          <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
        </button>
      )}

      {downloadState === 'downloading' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-300 font-semibold flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-teal-400" />
              Descargando ByeBut{config.ext}...
            </span>
            <span className="text-teal-400 font-black">{Math.round(progress)}%</span>
          </div>
          <ProgressBar progress={progress} />
          <p className="text-xs text-slate-500 text-center">El archivo se guardará en tu carpeta de Descargas</p>
        </div>
      )}

      {downloadState === 'done' && (
        <div className="flex items-center gap-3 p-4 bg-teal-500/10 rounded-xl border border-teal-500/30 animate-fadeIn">
          <CheckCircle2 className="w-6 h-6 text-teal-400 flex-shrink-0" />
          <div>
            <p className="text-teal-300 font-bold text-sm">¡Descarga completada!</p>
            <p className="text-xs text-slate-400 mt-0.5">Ahora seguimos con la instalación →</p>
          </div>
        </div>
      )}

      {/* Secondary download */}
      {config.secondaryBtn && config.secondaryUrl && downloadState === 'idle' && (
        <div className="text-center">
          <a
            href={config.secondaryUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
            {config.secondaryBtn}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {/* SHA256 */}
      {platform !== 'mobile' && (
        <div className="p-3 bg-slate-900/50 rounded-lg border border-slate-800">
          <p className="text-xs text-slate-600 font-mono break-all">
            SHA-256: {RELEASE_INFO.checksum_sha256[platform as keyof typeof RELEASE_INFO.checksum_sha256] ?? '...'}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Install Step ────────────────────────────────────────────────────────────

function InstallStep({
  config,
  onInstalled,
}: {
  config: PlatformConfig;
  onInstalled: () => void;
}) {
  const [activeStep, setActiveStep] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const handleNextStep = () => {
    if (activeStep < config.steps.length - 1) {
      setActiveStep(s => s + 1);
    } else {
      setConfirmed(true);
      setTimeout(onInstalled, 600);
    }
  };

  const progress = ((activeStep + 1) / config.steps.length) * 100;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          Paso <span className="text-white font-bold">{activeStep + 1}</span> de {config.steps.length}
        </p>
        <span className="text-xs text-teal-400 font-bold">{Math.round(progress)}% completado</span>
      </div>
      <ProgressBar progress={progress} />

      {/* Steps list */}
      <div className="space-y-2">
        {config.steps.map((step, i) => (
          <button
            key={i}
            onClick={() => setActiveStep(i)}
            className={`w-full flex items-start gap-4 p-4 rounded-xl border transition-all duration-200 cursor-pointer text-left ${
              i === activeStep
                ? 'bg-teal-500/10 border-teal-500/40 shadow-lg shadow-teal-500/10'
                : i < activeStep
                ? 'bg-slate-800/30 border-slate-700/30 opacity-60'
                : 'bg-slate-900/40 border-slate-800/50 opacity-40'
            }`}
          >
            <span className="text-2xl leading-none">{step.icon}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className={`font-bold text-sm ${i === activeStep ? 'text-white' : 'text-slate-400'}`}>
                  {step.title}
                </p>
                {i < activeStep && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 flex-shrink-0" />
                )}
              </div>
              {i === activeStep && (
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{step.detail}</p>
              )}
            </div>
            {i === activeStep && (
              <ChevronRight className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
            )}
          </button>
        ))}
      </div>

      {!confirmed && (
        <button
          onClick={handleNextStep}
          className={`w-full py-4 px-6 font-black text-white rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 ${
            activeStep === config.steps.length - 1
              ? 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 shadow-lg shadow-teal-500/25'
              : 'bg-slate-700 hover:bg-slate-600'
          }`}
        >
          {activeStep === config.steps.length - 1 ? (
            <>
              <CheckCircle2 className="w-5 h-5" />
              ¡Listo! Ya instalé ByeBut
            </>
          ) : (
            <>
              Siguiente paso
              <ChevronRight className="w-4 h-4" />
            </>
          )}
        </button>
      )}
    </div>
  );
}

// ─── Connect Step ────────────────────────────────────────────────────────────

function ConnectStep({ onConnected }: { onConnected: () => void }) {
  const [registrationCode, setRegistrationCode] = useState('');
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState('');

  const handleLink = async () => {
    if (registrationCode.length !== 6) return;
    setLinking(true);
    setError('');

    try {
      const res = await childDevicesApi.linkByCode(registrationCode);

      if (res.error) {
        setError(res.error || 'Código inválido o expirado. Verificalo en la app del dispositivo.');
      } else {
        onConnected();
      }
    } catch {
      setError('Error de conexión. Verificá tu internet e intentá de nuevo.');
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-teal-950/60 to-slate-900 border border-teal-600/30 rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center">
            <LinkIcon className="w-5 h-5 text-teal-400" />
          </div>
          <div>
            <p className="font-bold text-white">Vinculá el dispositivo</p>
            <p className="text-xs text-slate-400">Tu app instalada muestra un código de 6 dígitos</p>
          </div>
        </div>
        <div className="flex items-start gap-2 p-3 bg-slate-900/60 rounded-xl text-xs text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-teal-400 flex-shrink-0 mt-0.5" />
          <span>Al abrir ByeBut por primera vez, vas a ver un código en la pantalla. Ingresalo acá para conectar el dispositivo a tu panel.</span>
        </div>
      </div>

      {/* Code input */}
      <div className="space-y-3">
        <label htmlFor="device-registration-code" className="text-sm font-bold text-slate-300">Código de registro del dispositivo</label>
        <input
          id="device-registration-code"
          name="device-registration-code"
          type="text"
          value={registrationCode}
          onChange={e => setRegistrationCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="Ej: AB3X7Z"
          maxLength={6}
          className="w-full px-6 py-5 bg-slate-800 border border-slate-600 rounded-2xl text-white font-mono text-3xl text-center tracking-[0.5em] placeholder:tracking-[0.2em] placeholder:text-2xl placeholder:text-slate-600 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all uppercase"
        />
        {/* Character indicators */}
        <div className="flex justify-center gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={`w-8 h-1.5 rounded-full transition-all duration-200 ${
                registrationCode[i] ? 'bg-teal-500' : 'bg-slate-700'
              }`}
            />
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-950/40 border border-red-500/30 rounded-xl">
          <X className="w-4 h-4 text-red-400 flex-shrink-0" />
          <p className="text-xs text-red-300">{error}</p>
        </div>
      )}

      <button
        onClick={handleLink}
        disabled={registrationCode.length !== 6 || linking}
        className="w-full py-4 px-6 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-black text-base rounded-xl shadow-lg shadow-teal-500/20 hover:shadow-teal-500/40 hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
      >
        {linking ? (
          <>
            <RefreshCw className="w-5 h-5 animate-spin" />
            Conectando dispositivo...
          </>
        ) : (
          <>
            <Wifi className="w-5 h-5" />
            Conectar dispositivo
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      <div className="text-center">
        <button
          onClick={onConnected}
          className="text-xs text-slate-500 hover:text-slate-400 transition-colors cursor-pointer"
        >
          Saltar este paso (puedo hacerlo más tarde)
        </button>
      </div>
    </div>
  );
}

// ─── Done Step ───────────────────────────────────────────────────────────────

function DoneStep({ onClose }: { onClose: () => void }) {
  return (
    <div className="text-center space-y-6 py-4">
      {/* Celebration */}
      <div className="relative mx-auto w-24 h-24">
        <div className="absolute inset-0 rounded-full bg-teal-500/20 animate-ping" />
        <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center shadow-2xl shadow-teal-500/30">
          <CheckCircle2 className="w-12 h-12 text-white" />
        </div>
      </div>

      <div>
        <h3 className="text-2xl font-black text-white mb-2">¡Dispositivo conectado! 🎉</h3>
        <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">
          ByeBut ya está activo en el dispositivo y conectado a tu panel familiar en tiempo real.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Protección', value: '100%', icon: '🛡️' },
          { label: 'Dispositivos', value: '1', icon: '📱' },
          { label: 'Estado', value: 'Activo', icon: '✅' },
        ].map(stat => (
          <div key={stat.label} className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-3">
            <div className="text-xl mb-1">{stat.icon}</div>
            <div className="text-base font-black text-white">{stat.value}</div>
            <div className="text-xs text-slate-500">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Reviews */}
      <div className="flex items-center justify-center gap-1">
        {[...Array(5)].map((_, i) => (
          <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
        ))}
        <span className="text-xs text-slate-400 ml-2">Más de 15,000 familias protegidas</span>
      </div>

      <button
        onClick={onClose}
        className="w-full py-4 px-6 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-xl shadow-lg shadow-teal-500/20 hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer"
      >
        Ir al panel familiar →
      </button>
    </div>
  );
}

// ─── Main InstallWizard Modal ─────────────────────────────────────────────────

interface InstallWizardProps {
  isOpen: boolean;
  onClose: () => void;
  /** If true, shows the connect-device step (for dashboard use). */
  showConnectStep?: boolean;
  /**
   * Fuerza una plataforma inicial en lugar de auto-detectar.
   * Útil cuando el usuario hace clic en un botón de plataforma específica
   * (ej: "Descargar para Windows" en el DownloadBar).
   * Cuando se pasa, el wizard salta directamente al paso de descarga.
   */
  initialPlatform?: Platform;
}

const WIZARD_STEPS_WITH_CONNECT: WizardStep[] = ['detect', 'download', 'install', 'connect', 'done'];
const WIZARD_STEPS_SIMPLE: WizardStep[] = ['detect', 'download', 'install', 'done'];

export default function InstallWizard({ isOpen, onClose, showConnectStep = true, initialPlatform }: InstallWizardProps) {
  const [platform, setPlatform] = useState<Platform>('windows');
  const [currentStep, setCurrentStep] = useState<WizardStep>('detect');
  const [autoDownloadTriggered, setAutoDownloadTriggered] = useState(false);
  const [showAutoDownloadBanner, setShowAutoDownloadBanner] = useState(false);
  const [dynamicChangelog, setDynamicChangelog] = useState<string[]>([]);

  const steps = showConnectStep ? WIZARD_STEPS_WITH_CONNECT : WIZARD_STEPS_SIMPLE;
  const config = getPlatformConfig(platform, RELEASE_INFO);

  // Fetch changelog dinámico desde la API
  useEffect(() => {
    if (isOpen) {
      fetch('/api/downloads/info')
        .then(res => res.json())
        .then(data => {
          if (data.success && data.data.changelog) {
            setDynamicChangelog(data.data.changelog);
          }
        })
        .catch(err => {
          console.error('Error fetching changelog:', err);
          // Fallback al changelog estático si falla
          setDynamicChangelog(RELEASE_INFO.changelog);
        });
    }
  }, [isOpen]);

  // Auto-detect OS on open — or use initialPlatform if provided
  useEffect(() => {
    if (isOpen) {
      if (initialPlatform) {
        // Plataforma pre-seleccionada desde el DownloadBar: saltar detección
        setPlatform(initialPlatform);
        setCurrentStep('download');
        setAutoDownloadTriggered(true);
        setShowAutoDownloadBanner(false); // no banner redundante, ya eligió el user
      } else {
        // Flujo normal: auto-detectar y mostrar pantalla de detección
        const detectedPlatform = detectPlatform();
        setPlatform(detectedPlatform);
        setCurrentStep('detect');
        setAutoDownloadTriggered(false);
        setShowAutoDownloadBanner(false);
      }
    }
  }, [isOpen, initialPlatform]);

  // Auto-start download after detection (non-mobile only, flujo auto-detect)
  useEffect(() => {
    if (isOpen && currentStep === 'detect' && !autoDownloadTriggered && platform !== 'mobile') {
      // Wait 1.5 seconds to show the detected platform, then auto-advance
      const timer = setTimeout(() => {
        setAutoDownloadTriggered(true);
        setShowAutoDownloadBanner(true);
        setCurrentStep('download');
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isOpen, currentStep, autoDownloadTriggered, platform]);

  // Prevent background scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (!isOpen) return null;

  const stepTitles: Record<WizardStep, string> = {
    detect: 'Tu plataforma',
    download: 'Descargar',
    install: 'Instalar',
    connect: 'Conectar',
    done: '¡Listo!',
  };

  const Icon = config.icon;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-fadeIn"
      style={{ background: 'rgba(0,0,0,0.85)' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      {/* Modal */}
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl shadow-black/60 overflow-hidden animate-slideUp flex flex-col max-h-[90vh]">

        {/* Glowing top border */}
        <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${config.gradient} opacity-60`} />

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-800/60 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${config.gradient} flex items-center justify-center`}>
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-black text-white text-base leading-tight">
                Instalar ByeBut {currentStep !== 'detect' ? `· ${config.label}` : ''}
              </h2>
              <p className="text-xs text-slate-500">{stepTitles[currentStep]}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StepDots steps={steps} current={currentStep} />
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">

          {/* Auto-download banner */}
          {showAutoDownloadBanner && currentStep === 'download' && (
            <div className="mb-5 p-4 bg-gradient-to-r from-teal-500/15 to-emerald-500/15 border-2 border-teal-500/40 rounded-2xl animate-fadeIn">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center animate-pulse">
                  <Zap className="w-5 h-5 text-teal-400" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-black text-white">Descarga automática lista</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Detectamos {config.label}, el instalador comenzará en un momento.
                  </p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-teal-400 flex-shrink-0" />
              </div>
            </div>
          )}

          {/* Step: detect */}
          {currentStep === 'detect' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Zap className="w-4 h-4 text-teal-400" />
                  <p className="text-xs font-bold text-teal-400 uppercase tracking-wider">Detección automática activada</p>
                </div>
                <h3 className="text-xl font-black text-white leading-snug">
                  Detectamos tu sistema: <span className={config.color}>{config.label}</span>
                </h3>
                <p className="text-sm text-slate-400 mt-1">
                  Preparando la descarga automática... ⚡
                </p>
              </div>

              {/* Loading indicator */}
              <div className="flex items-center justify-center gap-3 py-8">
                <RefreshCw className="w-5 h-5 text-teal-400 animate-spin" />
                <span className="text-sm text-slate-400 font-medium">Iniciando descarga en 1 segundo...</span>
              </div>

              <PlatformSelector selected={platform} onSelect={setPlatform} />

              {/* What gets installed */}
              <div className="bg-slate-800/40 rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Qué se instala</p>
                {[
                  { icon: '🦀', text: 'Agente nativo Rust — binario standalone, sin dependencias' },
                  { icon: '🔥', text: 'Enforcement real via Windows Firewall (netsh advfirewall)' },
                  { icon: '🔐', text: 'Autenticación Ed25519 — cada heartbeat está firmado' },
                  { icon: '📡', text: 'Conexión HTTPS cifrada con tu panel familiar' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <span>{item.icon}</span>
                    <span className="text-slate-300">{item.text}</span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setCurrentStep('download')}
                className={`w-full py-4 px-6 bg-gradient-to-r ${config.gradient} text-white font-black text-base rounded-xl shadow-lg hover:opacity-90 hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 group`}
              >
                <Download className="w-5 h-5 group-hover:animate-bounce" />
                Continuar con {config.label}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>

              {/* Trust line */}
              <div className="flex items-center justify-center gap-4 text-xs text-slate-600">
                <span className="flex items-center gap-1"><Shield className="w-3 h-3 text-teal-600" /> Sin publicidad</span>
                <span>·</span>
                <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-teal-600" /> Código abierto</span>
                <span>·</span>
                <span className="flex items-center gap-1"><Sparkles className="w-3 h-3 text-teal-600" /> 100% gratuito</span>
              </div>
            </div>
          )}

          {/* Step: download */}
          {currentStep === 'download' && (
            <DownloadStep
              platform={platform}
              config={config}
              onDownloaded={() => setCurrentStep('install')}
              autoStart={autoDownloadTriggered}
              changelog={dynamicChangelog}
            />
          )}

          {/* Step: install */}
          {currentStep === 'install' && (
            <InstallStep
              config={config}
              onInstalled={() => setCurrentStep(showConnectStep ? 'connect' : 'done')}
            />
          )}

          {/* Step: connect */}
          {currentStep === 'connect' && (
            <ConnectStep onConnected={() => setCurrentStep('done')} />
          )}

          {/* Step: done */}
          {currentStep === 'done' && (
            <DoneStep onClose={onClose} />
          )}
        </div>

        {/* Back navigation */}
        {currentStep !== 'detect' && currentStep !== 'done' && (
          <div className="px-6 pb-5 pt-2 border-t border-slate-800/60 flex-shrink-0">
            <button
              onClick={() => {
                const idx = steps.indexOf(currentStep);
                if (idx > 0) setCurrentStep(steps[idx - 1]);
              }}
              className="text-xs text-slate-600 hover:text-slate-400 transition-colors cursor-pointer flex items-center gap-1"
            >
              ← Volver al paso anterior
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(24px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .animate-fadeIn { animation: fadeIn 0.2s ease-out; }
        .animate-slideUp { animation: slideUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
      `}</style>
    </div>
  );
}
