'use client';

/**
 * SuperaritaViewport — canvas 3D del gemelo digital (Three.js).
 *
 * Portado del prototipo `Downloads/superarita` (AritaSceneEngine +
 * robotics/*) a `landing-next`. Maneja su propio engine, apariencia,
 * preset de cámara, variantes por acción y carga de modelos .GLB/.VRM.
 * La acción y el estado degraded vienen de la página (que sincroniza
 * con el sidecar Bevy :8096 vía POST /api/scene).
 */

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpFromLine,
  Bot,
  Eye,
  Footprints,
  Loader2,
  Mic,
  Mountain,
  Music2,
  RotateCcw,
  ScanEye,
  Shield,
  Square,
  Upload,
  User,
  UserRound,
} from 'lucide-react';
import { AritaSceneEngine, type SceneLiveParams } from './scene/AritaSceneEngine';
import {
  ACTION_VARIANTS,
  computeActionVariantMetrics,
  DEFAULT_ACTION_VARIANTS,
  isTestableAction,
  resolveVariantId,
  type ActionVariantMetrics,
  type TestableActionId,
} from './robotics/actions';
import {
  computeJumpTest,
  computeWalkTest,
  DEFAULT_ROBOT_CONFIG,
  type AvatarAppearance,
  type CameraPreset,
  type RobotConfig,
  type SimulationAction,
} from './robotics/physics';
import { DEFAULT_POST_PROCESS } from './scene/postProcessing';
import {
  formatAritaCommandLabel,
  hasAritaCommand,
  parseAritaCommand,
  type AritaEmotion,
} from './robotics/commands';
import { useAritaVoice } from './usearitavoice';

interface SuperaritaViewportProps {
  /** Acción actual — viene del estado de la página (sidecar Bevy). */
  action: SimulationAction;
  degraded: boolean;
  heightM: number;
  /** Llamado cuando el usuario cambia de acción desde el dock 3D. */
  onActionChange?: (action: SimulationAction) => void;
  /** Carga del sistema 0-100 para el HUD del engine. */
  loadPct?: number;
}

export function SuperaritaViewport({
  action,
  degraded,
  heightM,
  onActionChange,
  loadPct = 0,
}: SuperaritaViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AritaSceneEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [appearance, setAppearance] = useState<AvatarAppearance>('human');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('full');
  const [emotion, setEmotion] = useState<AritaEmotion>('neutral');
  const [jumpSignal, setJumpSignal] = useState(0);
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [selectedVariants, setSelectedVariants] = useState(() => ({ ...DEFAULT_ACTION_VARIANTS }));
  const [activeDockAction, setActiveDockAction] = useState<TestableActionId | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [isSoftwareGl, setIsSoftwareGl] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<{ text: string; label: string } | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const voiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Config física local: DEFAULT_ROBOT_CONFIG con la altura que manda la página.
  const config: RobotConfig = useMemo(() => ({ ...DEFAULT_ROBOT_CONFIG, heightM }), [heightM]);

  const sceneParams: SceneLiveParams = useMemo(() => {
    const testable = isTestableAction(action) ? action : null;
    const variantMetrics =
      testable && activeDockAction === testable
        ? computeActionVariantMetrics(
            testable,
            selectedVariants[testable],
            config,
            degraded ? ['health_gate_degraded'] : []
          )
        : null;
    const walk = computeWalkTest(config);
    const jump = computeJumpTest(config);
    return {
      appearance,
      cameraPreset,
      chassisMaterial: config.chassisMaterial,
      heightM,
      action,
      actionVariant: testable ? selectedVariants[testable] : undefined,
      degraded,
      loadPct,
      speaking: false,
      lipAmplitude: 0,
      strideHz: variantMetrics?.motionParams.strideHz ?? walk.strideHz,
      jumpApexM:
        variantMetrics?.action === 'jump'
          ? (variantMetrics.motionParams.jumpApexM ?? jump.apexHeightM)
          : jump.apexHeightM,
      jumpSignal,
      comOffsetM: config.comOffsetM,
      emotion: degraded ? 'alert' : emotion,
      postProcess: DEFAULT_POST_PROCESS,
    };
  }, [
    appearance,
    cameraPreset,
    config,
    action,
    degraded,
    loadPct,
    emotion,
    jumpSignal,
    selectedVariants,
    activeDockAction,
    heightM,
  ]);

  const activeVariantMetrics: ActionVariantMetrics | null = useMemo(() => {
    if (!activeDockAction) return null;
    return computeActionVariantMetrics(
      activeDockAction,
      selectedVariants[activeDockAction],
      config,
      degraded ? ['health_gate_degraded'] : []
    );
  }, [activeDockAction, selectedVariants, config, degraded]);

  // Engine lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new AritaSceneEngine(container, sceneParams, {
      onJumpImpact: () => setEmotion('happy'),
      onModelLoaded: (name) => {
        setModelError(null);
        setCustomModelName(name);
      },
      onModelError: (msg) => setModelError(msg),
      onContextLost: () => setContextLost(true),
      onSoftwareGlDetected: (soft) => setIsSoftwareGl(soft),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateParams(sceneParams);
  }, [sceneParams]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.vrm') && !lower.endsWith('.gltf')) {
      setModelError('Formato no soportado. Seleccioná un archivo .glb o .vrm.');
      return;
    }
    setModelError(null);
    try {
      await engineRef.current?.loadCustomModel(file);
    } catch {
      // el error llega por onModelError
    }
  };

  const handleAction = (target: SimulationAction, dock?: TestableActionId) => {
    if (dock) {
      setActiveDockAction((prev) => (prev === dock ? null : dock));
      setSelectedVariants((prev) => ({
        ...prev,
        [dock]: resolveVariantId(dock, prev[dock]),
      }));
    }
    if (target === 'jump') {
      setJumpSignal((s) => s + 1);
      setEmotion('focused');
    }
    onActionChange?.(target);
  };

  const showVoiceFeedback = (text: string, label: string) => {
    setVoiceFeedback({ text, label });
    if (voiceTimerRef.current) clearTimeout(voiceTimerRef.current);
    voiceTimerRef.current = setTimeout(() => setVoiceFeedback(null), 3500);
  };

  const handleVoiceCommand = (raw: string) => {
    const cmd = parseAritaCommand(raw);
    if (!hasAritaCommand(cmd) && !cmd.emotion) {
      showVoiceFeedback(
        raw,
        'No entendí — probá: baila, salta, modo robot, rayos x, primer plano'
      );
      return;
    }
    if (cmd.emotion) setEmotion(cmd.emotion);
    if (cmd.appearance) setAppearance(cmd.appearance);
    if (cmd.camera) setCameraPreset(cmd.camera);
    if (cmd.action === 'fault') {
      onActionChange?.(degraded ? 'idle' : 'fault');
    } else if (cmd.action === 'restore') {
      onActionChange?.('idle');
    } else if (cmd.action === 'suite') {
      onActionChange?.('idle');
      window.setTimeout(() => onActionChange?.('walk'), 900);
      window.setTimeout(() => onActionChange?.('dance'), 1900);
    } else if (cmd.action) {
      const target = cmd.action as SimulationAction;
      handleAction(target, isTestableAction(target) ? target : undefined);
    }
    showVoiceFeedback(raw, formatAritaCommandLabel(cmd) || 'Entendido');
  };

  const voice = useAritaVoice({ onTranscript: handleVoiceCommand });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(
    () => () => {
      if (voiceTimerRef.current) clearTimeout(voiceTimerRef.current);
    },
    []
  );

  const actionLabel: Record<SimulationAction, string> = {
    idle: 'Reposo activo',
    walk: `Marcha · ${sceneParams.strideHz.toFixed(2)} Hz`,
    jump: 'Salto balístico',
    dance: `Bailando · ${activeVariantMetrics?.motionParams.bpm ?? 122} BPM`,
    climb: 'Escalando muro virtual',
    fall: 'Caída controlada',
    standup: 'Levantándose',
    balance: 'Equilibrio / Estabilidad',
    recover: 'Recuperación dinámica',
    fault: 'Health-Gate DEGRADED',
  };

  const cameraModes: Array<{
    id: CameraPreset;
    label: string;
    short: string;
    icon: ComponentType<{ className?: string }>;
  }> = [
    { id: 'closeup', label: 'Primer Plano', short: 'Primer Plano', icon: Eye },
    { id: 'full', label: 'Cuerpo Completo', short: 'Cuerpo', icon: User },
    { id: 'xray', label: 'Rayos X', short: 'Rayos X', icon: ScanEye },
  ];

  const variantButtons: Array<{
    id: TestableActionId;
    label: string;
    icon: ComponentType<{ className?: string }>;
    onClick: () => void;
    active: boolean;
  }> = [
    {
      id: 'jump',
      label: 'Salto',
      icon: ArrowUpFromLine,
      onClick: () => handleAction('jump', 'jump'),
      active: action === 'jump' || activeDockAction === 'jump',
    },
    {
      id: 'walk',
      label: 'Marcha',
      icon: Footprints,
      onClick: () => handleAction('walk', 'walk'),
      active: action === 'walk',
    },
    {
      id: 'dance',
      label: 'Bailar',
      icon: Music2,
      onClick: () => handleAction('dance', 'dance'),
      active: action === 'dance',
    },
    {
      id: 'climb',
      label: 'Escalar',
      icon: Mountain,
      onClick: () => handleAction('climb', 'climb'),
      active: action === 'climb',
    },
    {
      id: 'fall',
      label: 'Caer',
      icon: ArrowDown,
      onClick: () => handleAction('fall', 'fall'),
      active: action === 'fall',
    },
    {
      id: 'standup',
      label: 'Levantarse',
      icon: ArrowUp,
      onClick: () => handleAction('standup', 'standup'),
      active: action === 'standup',
    },
    {
      id: 'balance',
      label: 'Equilibrio',
      icon: Activity,
      onClick: () => handleAction('balance', 'balance'),
      active: action === 'balance',
    },
    {
      id: 'recover',
      label: 'Recuperación',
      icon: Shield,
      onClick: () => handleAction('recover', 'recover'),
      active: action === 'recover',
    },
  ];

  const showVariantBar = !degraded && activeDockAction !== null && activeVariantMetrics !== null;
  const activeVariants = activeDockAction ? ACTION_VARIANTS[activeDockAction] : [];
  const verdictTone =
    activeVariantMetrics?.verdict === 'PASS'
      ? 'text-emerald-400'
      : activeVariantMetrics?.verdict === 'WARN'
        ? 'text-amber-300'
        : 'text-rose-400';

  return (
    <section
      aria-label="Visor 3D de SuperARITA"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        void handleFile(e.dataTransfer.files?.[0]);
      }}
      className="relative flex h-full min-h-[320px] w-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#070b14]"
    >
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Apariencia + estado */}
      <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5">
        <div
          role="group"
          aria-label="Apariencia de ARITA"
          className="flex w-fit items-center gap-0.5 rounded-md border border-slate-800 bg-[#0c1220]/92 p-0.5"
        >
          <button
            type="button"
            aria-pressed={appearance === 'human'}
            onClick={() => setAppearance('human')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
              appearance === 'human'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserRound className="h-3.5 w-3.5" />
            Humana
          </button>
          <button
            type="button"
            aria-pressed={appearance === 'mechanical'}
            onClick={() => setAppearance('mechanical')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
              appearance === 'mechanical'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Mecánica
          </button>
        </div>
        <div className="pointer-events-none font-mono text-[11px]">
          <div className="truncate text-slate-300">
            ARITA · {heightM.toFixed(2)} m ·{' '}
            <span className={degraded ? 'text-amber-400' : 'text-cyan-400'}>
              {degraded ? actionLabel.fault : (customModelName ?? actionLabel[action])}
            </span>
            {isSoftwareGl && (
              <span className="ml-2 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] uppercase text-amber-300">
                GL software
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Upload modelo */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.vrm,.gltf"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {customModelName && (
          <button
            type="button"
            onClick={() => {
              engineRef.current?.restoreBaseRobot();
              setCustomModelName(null);
              setModelError(null);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700/80 bg-[#0c1220]/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar
          </button>
        )}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700/80 bg-[#0c1220]/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-200"
        >
          <Upload className="h-3.5 w-3.5 text-cyan-400" />
          <span className="hidden sm:inline">Cargar</span> .GLB/.VRM
        </button>
      </div>

      {(modelError || contextLost) && (
        <div className="absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-md border border-amber-500/50 bg-[#1a1308]/95 px-3 py-1.5 text-xs text-amber-200">
          {contextLost ? 'Contexto WebGL perdido. Recargá la vista.' : modelError}
        </div>
      )}

      {/* Chip de feedback de voz */}
      {(voiceFeedback || voice.error) && (
        <div className="absolute left-1/2 top-28 z-20 w-max max-w-[90%] -translate-x-1/2 rounded-lg border border-cyan-500/30 bg-[#0b1220]/95 px-3 py-1.5 text-center text-xs">
          {voice.error ? (
            <span className="text-rose-300">{voice.error}</span>
          ) : (
            <>
              <span className="block truncate font-medium text-cyan-200">
                {voiceFeedback?.label}
              </span>
              <span className="block truncate text-[10px] text-slate-400">
                “{voiceFeedback?.text}”
              </span>
            </>
          )}
        </div>
      )}

      {/* Dock inferior: variantes + acciones + cámaras */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-2 z-10 flex flex-col items-center gap-1.5 px-2 transition-opacity duration-300 ${
          voice.isListening ? 'opacity-40 saturate-50' : ''
        }`}
      >
        {showVariantBar && activeDockAction && activeVariantMetrics && (
          <div className="pointer-events-auto flex max-w-full flex-col items-center gap-1 rounded-lg border border-cyan-500/30 bg-[#0b1220]/94 px-2.5 py-1.5 sm:flex-row sm:gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-1">
              {activeVariants.map((variant) => {
                const selected = selectedVariants[activeDockAction] === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setSelectedVariants((prev) => ({
                        ...prev,
                        [activeDockAction]: variant.id,
                      }))
                    }
                    className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      selected
                        ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/50'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-cyan-200'
                    }`}
                  >
                    {variant.label}
                  </button>
                );
              })}
            </div>
            <div className="hidden h-3.5 w-px bg-slate-800 sm:block" />
            <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[10px] tabular-nums text-slate-300">
              <span className={verdictTone}>{activeVariantMetrics.verdict}</span>
              <span>{activeVariantMetrics.primaryMetric}</span>
              <span className="text-slate-400">{activeVariantMetrics.energyWh.toFixed(3)} Wh</span>
              <span className="text-slate-400">{activeVariantMetrics.durationS.toFixed(2)} s</span>
            </div>
          </div>
        )}

        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-lg border border-slate-800 bg-[#0c1220]/92 p-1">
          {variantButtons.map(({ id, label, icon: Icon, onClick, active }) => (
            <button
              key={id}
              type="button"
              disabled={degraded}
              aria-pressed={active}
              onClick={onClick}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 sm:text-xs ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-200 hover:bg-slate-800/80 hover:text-cyan-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-cyan-400" />
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onActionChange?.(degraded ? 'idle' : 'fault')}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors sm:text-xs ${
              degraded
                ? 'bg-amber-500/25 text-amber-200 hover:bg-amber-500/35'
                : 'text-amber-300 hover:bg-amber-500/15'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {degraded ? 'Restaurar' : 'Falla'}
          </button>
        </div>

        <div
          role="group"
          aria-label="Modos de cámara 3D"
          className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0c1220]/92 p-1"
        >
          {cameraModes.map(({ id, label, short, icon: Icon }) => {
            const active = cameraPreset === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-pressed={active}
                onClick={() => setCameraPreset(id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Botón de voz: un solo control principal */}
      <button
        type="button"
        onClick={voice.toggle}
        disabled={voice.isTranscribing}
        aria-label={
          voice.isListening
            ? 'Detener escucha'
            : voice.isTranscribing
              ? 'Transcribiendo'
              : 'Hablar con Arita'
        }
        aria-pressed={voice.isListening}
        className={`absolute bottom-3 right-3 z-20 flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-all duration-200 disabled:opacity-60 ${
          voice.isListening
            ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 shadow-rose-500/20'
            : 'border-cyan-400/50 bg-[#0c1220]/95 text-cyan-300 shadow-cyan-500/10 hover:border-cyan-300 hover:text-cyan-100'
        }`}
      >
        {voice.isListening && !reduceMotion && (
          <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/30" />
        )}
        {voice.isListening && reduceMotion && (
          <span className="absolute inset-0 rounded-full border border-rose-400/50" />
        )}
        {voice.isTranscribing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : voice.isListening ? (
          <Square className="h-4 w-4 fill-current" />
        ) : (
          <Mic className="h-5 w-5" />
        )}
      </button>

      {dragActive && (
        <div className="pointer-events-none absolute inset-4 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-cyan-400/80 bg-[#070b14]/85 text-sm font-medium text-cyan-200">
          Soltá tu modelo .GLB o .VRM para montarlo en el gemelo digital
        </div>
      )}
    </section>
  );
}
