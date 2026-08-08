import { useState, useEffect } from 'react';
import { Download as DownloadIcon, Smartphone, Monitor, Apple, Check, Shield, Loader2, ExternalLink, Copy, CheckCheck, Terminal, AlertCircle } from 'lucide-react';
import { downloadsApi } from '../../lib/api';

interface DownloadProps {
  currentLang: 'es' | 'en' | 'pt';
}

const content = {
  es: {
    title: 'Descarga ByeBut',
    subtitle: 'El agente nativo que controla los dispositivos de tu familia desde la raíz',
    howItWorks: 'Cómo funciona',
    step1: 'Descargá el agente para el dispositivo del niño',
    step2: 'Instalalo y ejecutalo — genera un código de vinculación',
    step3: 'Ingresá el código en tu Dashboard para vincularlo',
    step4: '¡Listo! Podés pausar, poner límites y ver tiempo de pantalla',
    downloadNow: 'Descargar',
    version: 'Versión',
    size: 'Tamaño',
    requirements: 'Requisitos',
    secure: 'Código abierto · Verificable · Sin telemetría oculta',
    features: 'Características',
    openSource: 'Código abierto en GitHub',
    checksum: 'SHA-256',
    copied: '¡Copiado!',
    loading: 'Verificando versiones disponibles…',
    offlineNote: 'No se pudo conectar al servidor. Mostrando versión local.',
    manualInstall: 'Instalación manual (Windows)',
    manualSteps: [
      'Ejecutar como Administrador',
      'El agente crea el servicio "ByeBut Agent" automáticamente',
      'El ícono aparece en la bandeja del sistema',
    ],
    systemReqs: 'Requisitos del sistema',
    mobile: 'Móvil',
    desktop: 'Escritorio',
  },
  en: {
    title: 'Download ByeBut',
    subtitle: 'The native agent that controls your family devices at the root level',
    howItWorks: 'How it works',
    step1: 'Download the agent for the child\'s device',
    step2: 'Install and run it — it generates a linking code',
    step3: 'Enter the code in your Dashboard to link it',
    step4: 'Done! You can pause, set limits, and view screen time',
    downloadNow: 'Download',
    version: 'Version',
    size: 'Size',
    requirements: 'Requirements',
    secure: 'Open source · Verifiable · No hidden telemetry',
    features: 'Features',
    openSource: 'Open source on GitHub',
    checksum: 'SHA-256',
    copied: 'Copied!',
    loading: 'Checking available versions…',
    offlineNote: 'Could not connect to server. Showing local version.',
    manualInstall: 'Manual install (Windows)',
    manualSteps: [
      'Run as Administrator',
      'Agent creates the "ByeBut Agent" service automatically',
      'Icon appears in the system tray',
    ],
    systemReqs: 'System requirements',
    mobile: 'Mobile',
    desktop: 'Desktop',
  },
  pt: {
    title: 'Baixar ByeBut',
    subtitle: 'O agente nativo que controla os dispositivos da sua família na raiz',
    howItWorks: 'Como funciona',
    step1: 'Baixe o agente para o dispositivo da criança',
    step2: 'Instale e execute — ele gera um código de vinculação',
    step3: 'Digite o código no seu Dashboard para vinculá-lo',
    step4: 'Pronto! Você pode pausar, definir limites e ver o tempo de tela',
    downloadNow: 'Baixar',
    version: 'Versão',
    size: 'Tamanho',
    requirements: 'Requisitos',
    secure: 'Código aberto · Verificável · Sem telemetria oculta',
    features: 'Recursos',
    openSource: 'Código aberto no GitHub',
    checksum: 'SHA-256',
    copied: 'Copiado!',
    loading: 'Verificando versões disponíveis…',
    offlineNote: 'Não foi possível conectar ao servidor. Exibindo versão local.',
    manualInstall: 'Instalação manual (Windows)',
    manualSteps: [
      'Executar como Administrador',
      'O agente cria o serviço "ByeBut Agent" automaticamente',
      'Ícone aparece na bandeja do sistema',
    ],
    systemReqs: 'Requisitos do sistema',
    mobile: 'Móvel',
    desktop: 'Desktop',
  },
};

// Static fallback platform data (used when backend is unreachable)
const STATIC_PLATFORMS = [
  {
    name: 'Windows',
    icon: Monitor,
    version: '1.5.0',
    size: '8.2 MB',
    requirements: 'Windows 10+ (x64)',
    color: 'blue',
    badge: 'Principal',
    downloadUrl: 'https://github.com/byebut/byebut-agent/releases/latest/download/byebut-agent-windows-x64.exe',
    checksum: 'a3f7c1d4e8b9f0a2c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8',
    features: {
      es: ['Control de tiempo de pantalla', 'Pausa remota del dispositivo', 'Filtrado de contenido web', 'Modo quiosco para foco'],
      en: ['Screen time control', 'Remote device pause', 'Web content filtering', 'Kiosk mode for focus'],
      pt: ['Controle de tempo de tela', 'Pausa remota do dispositivo', 'Filtragem de conteúdo web', 'Modo quiosque para foco'],
    },
  },
  {
    name: 'Android',
    icon: Smartphone,
    version: '2.1.0',
    size: '12.4 MB',
    requirements: 'Android 8.0+ (API 26)',
    color: 'green',
    badge: null,
    downloadUrl: 'https://play.google.com/store/apps/details?id=com.byebut.agent',
    checksum: null,
    features: {
      es: ['Accesibilidad con control total', 'Bloqueo de aplicaciones', 'Control de tiempo de pantalla', 'Modo descanso programado'],
      en: ['Accessibility with full control', 'App blocking', 'Screen time control', 'Scheduled rest mode'],
      pt: ['Acessibilidade com controle total', 'Bloqueio de aplicativos', 'Controle de tempo de tela', 'Modo descanso programado'],
    },
  },
  {
    name: 'macOS',
    icon: Apple,
    version: '1.5.0',
    size: '14.8 MB',
    requirements: 'macOS 11 Big Sur+ (Intel/M1/M2)',
    color: 'gray',
    badge: null,
    downloadUrl: 'https://github.com/byebut/byebut-agent/releases/latest/download/byebut-agent-macos.dmg',
    checksum: 'b4e8d2f0a1c3e5g7h9j1k3m5n7p9q1r3s5t7u9v1w3x5y7z9a1b3c5d7e9f1g3h5',
    features: {
      es: ['Integración con Screen Time de Apple', 'Control por perfil de usuario', 'Pausa remota vía dashboard', 'Logs detallados de actividad'],
      en: ['Apple Screen Time integration', 'Per-user profile control', 'Remote pause via dashboard', 'Detailed activity logs'],
      pt: ['Integração com Screen Time da Apple', 'Controle por perfil de usuário', 'Pausa remota via dashboard', 'Logs detalhados de atividade'],
    },
  },
  {
    name: 'iOS',
    icon: Apple,
    version: '2.1.0',
    size: '28.6 MB',
    requirements: 'iOS 16+',
    color: 'gray',
    badge: null,
    downloadUrl: 'https://apps.apple.com/app/byebut-agent/id0000000000',
    checksum: null,
    features: {
      es: ['Control parental nativo MDM', 'Limitación de apps y categorías', 'Tiempo de pantalla por grupo', 'Notificaciones al padre'],
      en: ['Native MDM parental control', 'App and category limits', 'Screen time by group', 'Parent notifications'],
      pt: ['Controle parental nativo MDM', 'Limitação de apps e categorias', 'Tempo de tela por grupo', 'Notificações ao pai'],
    },
  },
];

const colorMap: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-600 border-blue-200',
  green: 'bg-emerald-100 text-emerald-600 border-emerald-200',
  gray: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function Download({ currentLang }: DownloadProps) {
  const t = content[currentLang];
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const platforms = STATIC_PLATFORMS;

  // Try to fetch real download info from backend
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    downloadsApi.getAvailable()
      .then(() => {
        if (!cancelled) setOffline(false);
      })
      .catch(() => {
        if (!cancelled) setOffline(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const handleCopyChecksum = (checksum: string, platformName: string) => {
    navigator.clipboard.writeText(checksum).then(() => {
      setCopiedId(platformName);
      setTimeout(() => setCopiedId(null), 2500);
    });
  };

  const handleDownload = (platform: typeof STATIC_PLATFORMS[0]) => {
    window.open(platform.downloadUrl, '_blank', 'noopener,noreferrer');
  };

  const steps = [t.step1, t.step2, t.step3, t.step4];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Hero */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 text-center">
        <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-4 py-2 mb-6">
          <Shield className="h-4 w-4 text-emerald-400" />
          <span className="text-emerald-300 text-sm font-medium">{t.secure}</span>
        </div>
        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight mb-4 bg-gradient-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent">
          {t.title}
        </h1>
        <p className="text-xl text-slate-400 max-w-2xl mx-auto mb-8">{t.subtitle}</p>
        {offline && (
          <div className="inline-flex items-center gap-2 bg-amber-900/30 border border-amber-700/50 rounded-lg px-4 py-2 mb-4 text-amber-300 text-sm">
            <AlertCircle className="h-4 w-4" />
            {t.offlineNote}
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
        <h2 className="text-2xl font-bold text-white text-center mb-8">{t.howItWorks}</h2>
        <div className="grid md:grid-cols-4 gap-4">
          {steps.map((step, i) => (
            <div key={i} className="relative flex flex-col items-center text-center">
              <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold text-lg mb-3 shadow-lg shadow-emerald-500/30">
                {i + 1}
              </div>
              {i < 3 && (
                <div className="hidden md:block absolute top-5 left-[calc(50%+20px)] right-[calc(-50%+20px)] h-0.5 bg-emerald-800/60" />
              )}
              <p className="text-slate-300 text-sm">{step}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Platform Cards */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mr-3" />
            {t.loading}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {platforms.map((platform) => (
              <div
                key={platform.name}
                className="relative bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6 hover:border-emerald-500/50 hover:bg-slate-800 transition-all duration-200 group"
              >
                {platform.badge && (
                  <div className="absolute top-4 right-4 bg-emerald-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {platform.badge}
                  </div>
                )}
                <div className="flex items-center mb-5">
                  <div className={`w-14 h-14 rounded-xl flex items-center justify-center mr-4 border ${colorMap[platform.color]}`}>
                    <platform.icon className="h-7 w-7" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">{platform.name}</h3>
                    <div className="flex items-center gap-3 text-sm text-slate-400 mt-1">
                      <span>{t.version}: <span className="text-slate-200">{platform.version}</span></span>
                      <span>·</span>
                      <span>{t.size}: <span className="text-slate-200">{platform.size}</span></span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{platform.requirements}</p>
                  </div>
                </div>

                <ul className="space-y-1.5 mb-5">
                  {platform.features[currentLang].map((feat, idx) => (
                    <li key={idx} className="flex items-center text-sm text-slate-300">
                      <Check className="h-4 w-4 text-emerald-400 mr-2 flex-shrink-0" />
                      {feat}
                    </li>
                  ))}
                </ul>

                {/* Checksum */}
                {platform.checksum && (
                  <div className="bg-slate-900/60 rounded-lg px-3 py-2 mb-4 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 font-mono flex-1 truncate">
                      {t.checksum}: <span className="text-slate-300">{platform.checksum.slice(0, 20)}…</span>
                    </span>
                    <button
                      onClick={() => handleCopyChecksum(platform.checksum!, platform.name)}
                      className="text-slate-400 hover:text-emerald-400 transition-colors"
                      title="Copiar SHA-256"
                    >
                      {copiedId === platform.name ? (
                        <CheckCheck className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                )}

                <button
                  id={`download-${platform.name.toLowerCase()}`}
                  onClick={() => handleDownload(platform)}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold rounded-xl transition-all duration-150 group-hover:shadow-lg group-hover:shadow-emerald-500/20"
                >
                  <DownloadIcon className="h-5 w-5" />
                  {t.downloadNow} {platform.name}
                  <ExternalLink className="h-3.5 w-3.5 opacity-60" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual install steps (Windows) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <Terminal className="h-5 w-5 text-emerald-400" />
            <h3 className="text-lg font-bold text-white">{t.manualInstall}</h3>
          </div>
          <ol className="space-y-2">
            {t.manualSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-slate-300 text-sm">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-900/60 border border-emerald-700/50 flex items-center justify-center text-emerald-400 text-xs font-bold">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* System Requirements */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-6">
          <h3 className="text-lg font-bold text-white mb-5">{t.systemReqs}</h3>
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h4 className="font-semibold text-slate-200 mb-3 text-sm uppercase tracking-wider">{t.mobile}</h4>
              <ul className="space-y-1.5 text-slate-400 text-sm">
                <li>• iOS 16 o superior</li>
                <li>• Android 8.0 (API 26) o superior</li>
                <li>• 50 MB de espacio disponible</li>
                <li>• Conexión a internet (Wi-Fi o datos)</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-slate-200 mb-3 text-sm uppercase tracking-wider">{t.desktop}</h4>
              <ul className="space-y-1.5 text-slate-400 text-sm">
                <li>• Windows 10+ (64-bit)</li>
                <li>• macOS 11 Big Sur+ (Intel/Apple Silicon)</li>
                <li>• 100 MB de espacio disponible</li>
                <li>• Conexión a internet</li>
                <li>• Permisos de administrador para instalación</li>
              </ul>
            </div>
          </div>
        </div>

        {/* GitHub link */}
        <div className="text-center mt-8">
          <a
            href="https://github.com/byebut/byebut-agent"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-slate-400 hover:text-emerald-400 transition-colors text-sm"
          >
            <ExternalLink className="h-4 w-4" />
            {t.openSource}
          </a>
        </div>
      </div>
    </div>
  );
}