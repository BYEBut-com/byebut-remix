'use client';

/**
 * Avatar3D — contenedor interactivo para la colección 3D de personajes de ByeBut.
 *
 * - Rig Three.js con siluetas, materiales, ojos y accesorios propios por personaje.
 * - DRAGGABLE: se agarra y se mueve por toda la pantalla (pointer events,
 *   posición persistida en localStorage). Click = emote + frase aleatoria.
 * - Emotes: happy / wave / thinking / excited / sad / surprised + auto-idle.
 * - Burbuja de diálogo con frases es-UY hardcodeadas (fallback instantáneo).
 * - Conversación, mint, selección de personaje y movimiento reducido accesibles.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import {
  Bell,
  BellOff,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Dices,
  Hand,
  GripVertical,
  Hexagon,
  MessageCircle,
  Mic,
  MoreHorizontal,
  PartyPopper,
  Send,
  Smile,
  Square,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import type { Material, Mesh, MeshStandardMaterial } from 'three';
import { buildAvatarRig, AVATAR_RIG_VERSION, type AvatarRig, type AvatarSpec } from './avatarRig';
import { EMOTES, NON_IDLE_EMOTES, pickPhrase, randomItem, type Emote } from './avatarEmotes';
import { avatarMoodTone, bumpAvatarMood, pickTimedIdlePhrase } from './avatarMood';
import {
  detectAvatarEmotion,
  detectAvatarIntent,
  fetchAvatarSystemStatus,
  getAvatarVoiceId,
  listAvatarVoices,
  sendAvatarChat,
  sendAvatarChatStream,
  sendCodeAvatarChat,
  sendCodeAvatarChatStream,
  setAvatarVoiceId,
  synthesizeAvatarSpeech,
  type AvatarVoice,
} from './avatarChat';
import { clearForgeSpec, forgeRandomSpec, loadForgeSpec, saveForgeSpec } from './avatarForge';
import {
  briefingProactiveMessage,
  deriveCodeMood,
  deriveSubsystemMoods,
  fetchCodeAvatarState,
  fetchGuardianBriefing,
  moodRecoveredMessage,
  moodWorsenedMessage,
  peekNextPlanStep,
  runAutoPlanStep,
  runNextPlanStep,
  type CodeSubsystemMoods,
  type PlanStepResult,
} from './avatarCodeState';
import { greetingFor, hydrateAvatarMemory, rememberTurn, touchAvatarVisit } from './avatarMemory';
import { tryAvatarLocalReply } from './avatarLocalBrain';
import {
  AUTONOMY_META,
  AUTONOMY_MODES,
  loadAvatarAutonomy,
  mayAutoWork,
  maySpeakProactive,
  saveAvatarAutonomy,
  type AvatarAutonomy,
} from './avatarAutonomy';
import { avatarSpecHash, registerAvatarMint } from './avatarMint';
import { AvatarSkinSelector } from './AvatarSkinSelector';
import { AvatarVault } from './AvatarVault';
import { useInteractionMetrics } from '@/hooks/useInteractionMetrics';
import { getAvatarSkinById, normalizeAvatarSkinId } from './avatarCatalog';

const STORAGE_KEY = 'byebut:avatar3d:pos';
const W = 210;
const H = 250;

/** Estilo compartido de los items de los dropdowns del avatar. */
const socialItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  width: '100%',
  textAlign: 'left',
  background: 'transparent',
  border: 'none',
  color: '#e2e8f0',
  fontSize: 11,
  padding: '5px 8px',
  borderRadius: 6,
  cursor: 'pointer',
};

interface Vec2 {
  x: number;
  y: number;
}

function clampPos(p: Vec2, reserve: number = W): Vec2 {
  const maxX = Math.max(8, window.innerWidth - reserve - 8);
  const maxY = Math.max(8, window.innerHeight - H - 8);
  return {
    x: Math.min(Math.max(8, p.x), maxX),
    y: Math.min(Math.max(8, p.y), maxY),
  };
}

interface Avatar3DProps {
  /**
   * 'mascot' (default): chat genérico de ByeBut vía /api/llm/chat.
   * 'code': "espíritu del repo" — el backend agrega estado real del
   * sistema (sidecars, agentes, git) y el LLM narra. Usado en /ide y
   * /admin/internal/system.
   */
  soul?: 'mascot' | 'code';
  /** localStorage key para persistir la posición (default: landing). */
  storageKey?: string;
  /** Skin inicial (verticales traen la suya; el usuario puede cambiarla). */
  defaultSkinId?: string;
  /** Contexto del vertical para el system prompt de la mascota. */
  contextHint?: string;
  /** Oculta la mascota en móviles para evitar solapamientos con el hero. */
  landing?: boolean;
}

export function Avatar3D({
  soul = 'mascot',
  storageKey,
  defaultSkinId,
  contextHint,
  landing = false,
}: Avatar3DProps = {}) {
  const router = useRouter();
  const posStorageKey = storageKey ?? STORAGE_KEY;
  const wrapRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<{ play: (e: Emote) => void; act?: () => Promise<void> } | null>(null);
  const posRef = useRef<Vec2>({ x: 16, y: 16 });
  const [closed, setClosed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatReply, setChatReply] = useState<string | null>(null);
  // Aviso transitorio dentro del panel (errores de voz, avatar
  // despertando) — la burbuja está oculta cuando el chat está abierto.
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const chatNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifyChat = (msg: string) => {
    setChatNotice(msg);
    if (chatNoticeTimer.current) clearTimeout(chatNoticeTimer.current);
    chatNoticeTimer.current = setTimeout(() => setChatNotice(null), 3500);
  };
  const [forgeTick, setForgeTick] = useState(0);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [socialDropdownOpen, setSocialDropdownOpen] = useState(false);
  const [voices, setVoices] = useState<AvatarVoice[]>([]);
  const [voiceId, setVoiceId] = useState<string>(getAvatarVoiceId());
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');
  const chatApiRef = useRef<{ ask: (t: string) => Promise<void> } | null>(null);
  // Abort del request LLM en vuelo (botón stop) + espejo de chatLoading
  // para closures viejas (onend del reconocedor de voz).
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatLoadingRef = useRef(false);
  const { recordInteraction } = useInteractionMetrics();
  const [selectedSkin, setSelectedSkin] = useState(() => normalizeAvatarSkinId(defaultSkinId));
  const [chatW, setChatW] = useState(300);
  const [chatReplyH, setChatReplyH] = useState(150);
  const [copiedReply, setCopiedReply] = useState(false);
  const [chatAvailH, setChatAvailH] = useState(220);
  const [moreOpen, setMoreOpen] = useState(false);
  // Confirm inline del plan: el avatar propone una etapa y el usuario
  // decide con botones en el chat (no window.confirm).
  const [pendingPlan, setPendingPlan] = useState<{
    stepText: string;
    agentName?: string;
    index: number;
    total: number;
  } | null>(null);
  const planConfirmRef = useRef<((ok: boolean) => void) | null>(null);
  // Autonomía del espíritu del repo (solo soul='code'): quiet/notify/
  // autopilot. autonomyRef la leen los timers de la escena sin
  // re-suscribir el efecto; uiBusyRef evita que el avatar interrumpa
  // una conversación o un confirm de etapa en curso.
  const [autonomy, setAutonomyState] = useState<AvatarAutonomy>('autopilot');
  const autonomyRef = useRef<AvatarAutonomy>('autopilot');
  const uiBusyRef = useRef(false);
  // true mientras una etapa manual (🔧) está corriendo — el closure de
  // la escena no ve el state de React, por eso va en ref aparte.
  const planBusyRef = useRef(false);

  // Cargar skin + tamaño del chat guardados solo en el cliente
  // (localStorage no existe en SSR).
  useEffect(() => {
    const saved = localStorage.getItem('byebut-avatar-skin');
    if (saved) setSelectedSkin(normalizeAvatarSkinId(saved));
    setAutonomyState(loadAvatarAutonomy());
    try {
      const raw = localStorage.getItem('byebut-avatar3d:chatpanel');
      if (raw) {
        const p = JSON.parse(raw) as { w?: number; h?: number };
        if (typeof p.w === 'number') setChatW(Math.min(560, Math.max(240, p.w)));
        if (typeof p.h === 'number') setChatReplyH(Math.min(460, Math.max(90, p.h)));
      }
    } catch {
      /* noop */
    }
  }, []);

  const skin = getAvatarSkinById(selectedSkin);
  const forgeSpec = typeof window !== 'undefined' ? loadForgeSpec() : null;

  // Espejos para los closures de la escena Three.js (efecto montado una
  // sola vez): la autonomía y el "usuario ocupado" se leen en vivo.
  useEffect(() => {
    autonomyRef.current = autonomy;
  }, [autonomy]);
  useEffect(() => {
    uiBusyRef.current = chatOpen || chatLoading || pendingPlan !== null;
  }, [chatOpen, chatLoading, pendingPlan]);

  const setAutonomy = (mode: AvatarAutonomy) => {
    setAutonomyState(mode);
    autonomyRef.current = mode;
    saveAvatarAutonomy(mode);
    const meta = AUTONOMY_META[mode];
    const b = bubbleRef.current;
    if (b) {
      b.textContent = `Autonomía: ${meta.label} — ${meta.description}`;
      b.classList.add('avatar3d-bubble--show');
      setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 3600);
    }
  };

  // La skin elegida define el personaje; un forge solo añade su variante y paleta.
  const avatarSpec: AvatarSpec = (() => {
    const hex = (h?: string) => (h ? parseInt(h.slice(1), 16) : undefined);
    const forgePal = forgeSpec?.rig?.palette;
    const skinPal = skin.palette;
    return {
      character: skin.character,
      appearance_variant: forgeSpec?.rig?.appearance_variant,
      palette: {
        primary: hex(skin.primary) ?? hex(skinPal?.primary),
        accent: hex(skin.accent) ?? hex(skinPal?.accent),
        glow: hex(skin.glowColor) ?? hex(skinPal?.glow),
        shell: hex(skinPal?.shell) ?? forgePal?.shell,
        shellDark: hex(skinPal?.shellDark) ?? forgePal?.shellDark,
        face: hex(skinPal?.face) ?? forgePal?.face,
        detail: hex(skinPal?.detail) ?? forgePal?.detail,
        ...forgePal,
      },
      rig_version: forgeSpec?.rig?.rig_version ?? AVATAR_RIG_VERSION,
    };
  })();

  // Personaje activo — define la personalidad del chat y las frases.
  const avatarCharacter = avatarSpec.character ?? 'robot';

  // Portal a <body>: el avatar es position:fixed y NO debe quedar atrapado
  // por overflow/transform de las secciones de la landing que lo montan.
  useEffect(() => setMounted(true), []);

  // Catálogo de voces + voice packs para el picker.
  useEffect(() => {
    void listAvatarVoices().then(setVoices);
  }, []);

  // Posición inicial: abajo a la izquierda, por encima del footer.
  useEffect(() => {
    let p: Vec2 | null = null;
    try {
      const raw = localStorage.getItem(posStorageKey);
      if (raw) p = JSON.parse(raw) as Vec2;
    } catch {
      /* ignore */
    }
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') {
      p = {
        x: 20,
        y: Math.max(20, window.innerHeight - H - 150),
      };
    }
    posRef.current = clampPos(p);
    const el = wrapRef.current;
    if (el) {
      el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
    }
  }, [mounted]);

  // El panel de chat puede ser más ancho que el avatar: al abrirlo o
  // redimensionarlo re-clampeamos la posición para que no se salga
  // de la pantalla por la derecha.
  useEffect(() => {
    if (!mounted) return;
    const panelVisible = chatOpen || chatReply !== null;
    const reserve = panelVisible ? Math.max(W, chatW) : W;
    const clamped = clampPos(posRef.current, reserve);
    if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
      posRef.current = clamped;
      const el = wrapRef.current;
      if (el) {
        el.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
      }
    }
  }, [chatOpen, chatReply, chatW, mounted]);

  // ---------- Escena Three.js + animación ----------
  useEffect(() => {
    const mount = mountRef.current;
    const wrap = wrapRef.current;
    if (!mount || !wrap) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
    const showBubble = (text: string) => {
      const b = bubbleRef.current;
      if (!b) return;
      b.textContent = text;
      b.classList.add('avatar3d-bubble--show');
      if (bubbleTimer) clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => {
        b.classList.remove('avatar3d-bubble--show');
      }, 3400);
    };

    (async () => {
      const THREE = await import('three');
      if (disposed || !mountRef.current) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(W, H);
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      // Cámara ortográfica: el avatar vive en "screen space", el drag es CSS.
      // Encoded sobre el modelo: la cabeza llega a y≈3.5 (emotes excitan más),
      // así que el centro del encuadre va en ~1.35 para no cortarla arriba.
      const halfH = 2.6;
      const aspect = W / H;
      const camera = new THREE.OrthographicCamera(
        -halfH * aspect,
        halfH * aspect,
        halfH,
        -halfH,
        0.1,
        50
      );
      camera.position.set(0, 1.45, 8);
      camera.lookAt(0, 1.3, 0);

      // Luces: key cálida + rim esmeralda + fill dorado.
      scene.add(new THREE.AmbientLight(0x3b4a5f, 0.85));
      const key = new THREE.DirectionalLight(0xfff1d6, 1.6);
      key.position.set(3, 5, 6);
      scene.add(key);
      const rim = new THREE.PointLight(0x10b981, 12, 20);
      rim.position.set(-4, 3, -3);
      scene.add(rim);
      const goldFill = new THREE.PointLight(0xd4af37, 5, 15);
      goldFill.position.set(3, -1, 4);
      scene.add(goldFill);

      const rig: AvatarRig = buildAvatarRig(THREE, avatarSpec);
      scene.add(rig.root);

      // ---------- Estado animado ----------
      const clock = new THREE.Clock();
      let activeEmote: Emote = 'idle';
      let emoteStart = -10;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      let nextAutoEmote = 14 + Math.random() * 10;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      let nextBlink = 1.5 + Math.random() * 2;
      let blinkStart = -10;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      let nextIdlePhrase = 18 + Math.random() * 14;
      let talkingUntil = 0;

      // Look-at del mouse (global, no del wrapper).
      let lookX = 0;
      let lookY = 0;
      const onMouse = (e: PointerEvent) => {
        lookX = (e.clientX / window.innerWidth) * 2 - 1;
        lookY = -((e.clientY / window.innerHeight) * 2 - 1);
      };
      window.addEventListener('pointermove', onMouse, { passive: true });

      const playEmote = (e: Emote, opts?: { mutePhrase?: boolean }) => {
        if (e === 'idle') return;
        activeEmote = e;
        const t = clock.getElapsedTime();
        emoteStart = t;
        // mutePhrase: el emote se ve (vida visual) pero no glosa texto —
        // lo usan los auto-emotes cuando la autonomía no es autopilot.
        const phrase = opts?.mutePhrase ? null : pickPhrase(e, avatarCharacter);
        if (phrase) {
          showBubble(phrase);
          talkingUntil = t + Math.min(EMOTES[e].durationMs / 1000, 3.4);
        } else {
          talkingUntil = t + 0.6;
        }
      };
      apiRef.current = { play: playEmote };
      // Cola de voz por oraciones: cada oración completa del stream se
      // sintetiza apenas llega y suena en secuencia. talkingUntil cubre la
      // suma de duraciones restantes → la mandíbula sigue el audio real.
      const speechQueue: { audio: HTMLAudioElement; dur: number }[] = [];
      let speechPlaying = false;
      const drainSpeech = () => {
        if (speechPlaying || speechQueue.length === 0) return;
        const item = speechQueue.shift();
        if (!item) return;
        speechPlaying = true;
        const now = clock.getElapsedTime();
        const rest = speechQueue.reduce((s, q) => s + q.dur, 0);
        talkingUntil = now + Math.max(1.2, item.dur + rest + 0.12 * speechQueue.length);
        const advance = () => {
          speechPlaying = false;
          drainSpeech();
        };
        item.audio.addEventListener('ended', advance, { once: true });
        item.audio.addEventListener('error', advance, { once: true });
        void item.audio.play().catch(advance);
      };
      const enqueueSpeech = async (sentence: string) => {
        const audio = await synthesizeAvatarSpeech(sentence);
        if (!audio) return;
        const dur = Number.isFinite(audio.duration) ? audio.duration : 2.5;
        speechQueue.push({ audio, dur });
        drainSpeech();
      };

      chatApiRef.current = {
        ask: async (text: string) => {
          // Un solo request LLM en vuelo: el botón stop aborta este
          // controller y los fetch de avatarChat lo propagan.
          const ac = new AbortController();
          chatAbortRef.current = ac;
          const cancelled = () => ac.signal.aborted;
          playEmote('thinking');
          if (soul === 'code') {
            // Espíritu del repo: streaming NDJSON con TTS por oración
            // (mismo pipeline que la mascota); fallback no-stream.
            let reply = await sendCodeAvatarChatStream(
              text,
              { page: window.location.pathname },
              {
                onPartial: (t) => {
                  setChatReply(t);
                  showBubble(t.slice(0, 140));
                },
                onSentence: (s) => {
                  void enqueueSpeech(s);
                },
              },
              ac.signal
            );
            if (cancelled()) return;
            if (!reply) {
              speechQueue.length = 0;
              reply = await sendCodeAvatarChat(
                text,
                {
                  page: window.location.pathname,
                },
                ac.signal
              );
              if (cancelled()) return;
              setChatReply(reply);
              showBubble(reply.slice(0, 140));
              const audio = await synthesizeAvatarSpeech(reply);
              if (audio) {
                const dur = Number.isFinite(audio.duration) ? audio.duration : 3;
                talkingUntil = clock.getElapsedTime() + Math.max(1.5, dur);
                void audio.play().catch(() => {});
              }
            } else {
              setChatReply(reply);
              showBubble(reply.slice(0, 140));
            }
            activeEmote = detectAvatarEmotion(reply);
            emoteStart = clock.getElapsedTime();
            return;
          }
          // Intents sin LLM (solo mascota): navegación y estado del
          // sistema — lectura pura, nada escribe ni ejecuta agentes.
          const intent = detectAvatarIntent(text);
          if (intent?.type === 'navigate') {
            const reply = `Te llevo a ${intent.label}.`;
            setChatReply(reply);
            showBubble(reply);
            rememberTurn(text, reply);
            playEmote('wave');
            router.push(intent.path);
            return;
          }
          if (intent?.type === 'status') {
            const reply = await fetchAvatarSystemStatus();
            if (cancelled()) return;
            setChatReply(reply);
            showBubble(reply.slice(0, 140));
            rememberTurn(text, reply);
            const audio = await synthesizeAvatarSpeech(reply);
            if (audio) {
              const dur = Number.isFinite(audio.duration) ? audio.duration : 3;
              talkingUntil = clock.getElapsedTime() + Math.max(1.5, dur);
              void audio.play().catch(() => {});
            }
            activeEmote = detectAvatarEmotion(reply);
            emoteStart = clock.getElapsedTime();
            return;
          }
          // FAQs de la landing sin LLM: en producción no hay sidecar de
          // lenguaje alcanzable, así que el cerebro local responde al
          // instante y el LLM queda para preguntas abiertas.
          const localReply = tryAvatarLocalReply(text, {
            page: window.location.pathname,
            hint: contextHint,
          });
          if (localReply) {
            setChatReply(localReply);
            showBubble(localReply.slice(0, 140));
            rememberTurn(text, localReply);
            const audio = await synthesizeAvatarSpeech(localReply);
            if (cancelled()) return;
            if (audio) {
              const dur = Number.isFinite(audio.duration) ? audio.duration : 3;
              talkingUntil = clock.getElapsedTime() + Math.max(1.5, dur);
              void audio.play().catch(() => {});
            }
            activeEmote = detectAvatarEmotion(localReply);
            emoteStart = clock.getElapsedTime();
            return;
          }
          let reply = await sendAvatarChatStream(
            text,
            {
              page: window.location.pathname,
              character: avatarCharacter,
              hint: contextHint,
            },
            {
              onPartial: (t) => {
                setChatReply(t);
                showBubble(t.slice(0, 140));
              },
              onSentence: (s) => {
                void enqueueSpeech(s);
              },
            },
            ac.signal
          );
          if (cancelled()) return;
          if (!reply) {
            // Fallback honesto: stream falló → chat completo + voz entera.
            speechQueue.length = 0;
            reply = await sendAvatarChat(
              text,
              {
                page: window.location.pathname,
                character: avatarCharacter,
                hint: contextHint,
              },
              ac.signal
            );
            if (cancelled()) return;
            setChatReply(reply);
            showBubble(reply.slice(0, 140));
            const audio = await synthesizeAvatarSpeech(reply);
            if (audio) {
              const dur = Number.isFinite(audio.duration) ? audio.duration : 3;
              talkingUntil = clock.getElapsedTime() + Math.max(1.5, dur);
              void audio.play().catch(() => {});
            }
          } else {
            setChatReply(reply);
            showBubble(reply.slice(0, 140));
          }
          activeEmote = detectAvatarEmotion(reply);
          emoteStart = clock.getElapsedTime();
          // Ánimo persistente: la emoción de la respuesta lo mueve.
          const emo = activeEmote;
          if (emo === 'happy') bumpAvatarMood(0.4);
          else if (emo === 'surprised') bumpAvatarMood(0.2);
          else if (emo === 'sad') bumpAvatarMood(-0.4);
        },
      };

      // ── Latido del código (solo soul='code') ──────────────────────────
      // El avatar percibe el repo vía /api/v1/avatar/state y habla SOLO
      // en transiciones de mood (empeora/mejora); el primer poll es
      // baseline silencioso. El briefing del GuardianBriefingAgent se
      // mira cada 10min y habla una vez por versión si hay pendientes.
      let codeMoodLevel = 0;
      const codeMoodColor = new THREE.Color(0x10b981);
      // Moods por subsistema (cerebro/voz/memoria) + colores target
      // para los órganos del rig.
      let codeSubsystems: CodeSubsystemMoods = { core: 0, voice: 0, memory: 0 };
      const subColors = {
        core: new THREE.Color(0x10b981),
        voice: new THREE.Color(0x10b981),
        memory: new THREE.Color(0x10b981),
      };
      const moodHex = (m: number) => (m >= 2 ? 0xef4444 : m === 1 ? 0xf59e0b : 0x10b981);
      let lastCodeMood = -1;
      let lastBriefingKey = '';
      let briefingSpoke = false;

      // Anti-spam + no interrumpir: los mensajes proactivos normales
      // respetan un gap mínimo y se descartan si el usuario está
      // chateando o hay un confirm de etapa pendiente. 'high' (crítico)
      // pasa siempre.
      let lastProactiveAt = 0;
      const PROACTIVE_MIN_GAP_MS = 75_000;
      const speakProactively = (
        text: string,
        emote: Emote,
        priority: 'low' | 'normal' | 'high' = 'normal'
      ) => {
        if (priority !== 'high') {
          // 'low' (novedades amables) espera 3× más que lo normal.
          const gap = priority === 'low' ? PROACTIVE_MIN_GAP_MS * 3 : PROACTIVE_MIN_GAP_MS;
          if (Date.now() - lastProactiveAt < gap) return;
          if (uiBusyRef.current || planBusyRef.current) return;
        }
        lastProactiveAt = Date.now();
        showBubble(text.slice(0, 140));
        playEmote(emote);
        talkingUntil = clock.getElapsedTime() + Math.min(3.2, 1 + text.length / 18);
      };

      const heartbeat = async () => {
        const state = await fetchCodeAvatarState();
        const mood = deriveCodeMood(state);
        codeMoodLevel = mood;
        codeMoodColor.setHex(moodHex(mood));
        if (state) {
          codeSubsystems = deriveSubsystemMoods(state);
          subColors.core.setHex(moodHex(codeSubsystems.core));
          subColors.voice.setHex(moodHex(codeSubsystems.voice));
          subColors.memory.setHex(moodHex(codeSubsystems.memory));
        }
        if (lastCodeMood === -1) {
          lastCodeMood = mood;
        } else if (mood > lastCodeMood) {
          const critical = mood >= 2;
          if (maySpeakProactive(autonomyRef.current, { critical })) {
            speakProactively(moodWorsenedMessage(state, mood), 'sad', critical ? 'high' : 'normal');
          }
        } else if (mood < lastCodeMood) {
          if (maySpeakProactive(autonomyRef.current)) {
            speakProactively(moodRecoveredMessage(), 'excited', 'low');
          }
        }
        lastCodeMood = mood;
      };

      const briefingTick = async () => {
        // En quiet ni siquiera se consulta — modo completamente mudo.
        if (autonomyRef.current === 'quiet') return;
        const b = await fetchGuardianBriefing();
        if (!b?.status || b.status === 'ok') return;
        const critical = b.status === 'critical';
        if (!maySpeakProactive(autonomyRef.current, { critical })) return;
        const key = `${b.generated_at ?? ''}:${b.status}`;
        if (key === lastBriefingKey) return;
        lastBriefingKey = key;
        const msg = briefingProactiveMessage(b);
        if (msg && (critical || !briefingSpoke)) {
          briefingSpoke = true;
          speakProactively(msg, critical ? 'sad' : 'thinking', critical ? 'high' : 'normal');
        }
      };

      // "Actuar": el avatar ejecuta el plan por ETAPAS — cada click en
      // la llave corre el próximo paso ejecutable del planificador
      // multi-fuente (GET /api/v1/avatar/plan), saltando los pasos que
      // son decisión humana. Confirma mostrando la etapa exacta.
      if (apiRef.current) {
        apiRef.current.act = async () => {
          const peek = await peekNextPlanStep();
          if (!peek) {
            showBubble('No pude armar el plan ahora — ¿está el backend arriba?');
            return;
          }
          // Confirm inline: abre el chat y espera los botones
          // Ejecutar/Cancelar (planConfirmRef los resuelve).
          setChatOpen(true);
          setChatReply(
            `Siguiente etapa del plan (${peek.index + 1}/${peek.total}):\n\n${peek.step.text}\n\nAgente: ${peek.step.agent_name}`
          );
          const go = await new Promise<boolean>((resolve) => {
            planConfirmRef.current = resolve;
            setPendingPlan({
              stepText: peek.step.text,
              agentName: peek.step.agent_name,
              index: peek.index,
              total: peek.total,
            });
          });
          planConfirmRef.current = null;
          setPendingPlan(null);
          if (!go) {
            showBubble('Dale, queda pendiente entonces.');
            return;
          }
          playEmote('thinking');
          showBubble(`Ejecutando etapa ${peek.index + 1}…`);
          // Mientras corre una etapa manual el avatar cuenta como
          // "ocupado" — ni auto-execute ni proactivos interrumpen.
          planBusyRef.current = true;
          let r: PlanStepResult;
          try {
            r = await runNextPlanStep();
          } finally {
            planBusyRef.current = false;
          }
          showBubble(r.text.slice(0, 140));
          setChatReply(r.text);
          talkingUntil = clock.getElapsedTime() + Math.min(4, 1.2 + r.text.length / 16);
          activeEmote = r.ok ? 'happy' : 'sad';
          emoteStart = clock.getElapsedTime();
        };
      }

      // Auto-trabajo: cada 10min el avatar pide al server que corra la
      // próxima etapa SEGURA del plan (agentes read_only). El server
      // decide, deduplica y respeta cooldown — acá solo se narra el
      // resultado si hubo ejecución real.
      const autoTick = async () => {
        const mode = autonomyRef.current;
        if (!mayAutoWork(mode)) return;
        // No auto-ejecutar mientras el usuario está en una conversación
        // o esperando un confirm de etapa — el plan sigue ahí cuando
        // termine de interactuar.
        if (uiBusyRef.current || planBusyRef.current) return;
        const r = await runAutoPlanStep(mode);
        if (r.spoke && r.text) {
          // 'high': la etapa ya se ejecutó en el server — ocultar el
          // resultado sería peor que un aviso extra (la burbuja igual
          // se esconde sola si el chat está abierto).
          speakProactively(r.text, r.ok === false ? 'sad' : 'thinking', 'high');
        }
      };

      let hbInitial: ReturnType<typeof setTimeout> | null = null;
      let hbBriefingInitial: ReturnType<typeof setTimeout> | null = null;
      let hbAutoInitial: ReturnType<typeof setTimeout> | null = null;
      let hbTimer: ReturnType<typeof setInterval> | null = null;
      let briefingTimer: ReturnType<typeof setInterval> | null = null;
      let autoTimer: ReturnType<typeof setInterval> | null = null;
      if (soul === 'code') {
        hbInitial = setTimeout(() => void heartbeat(), 20_000);
        hbTimer = setInterval(() => {
          if (!document.hidden) void heartbeat();
        }, 60_000);
        hbBriefingInitial = setTimeout(() => void briefingTick(), 45_000);
        briefingTimer = setInterval(() => {
          if (!document.hidden) void briefingTick();
        }, 10 * 60_000);
        // Primera auto-ejecución a los ~2min (deja respirar al boot),
        // después cada 10min junto al briefing.
        hbAutoInitial = setTimeout(() => void autoTick(), 120_000);
        autoTimer = setInterval(() => {
          if (!document.hidden) void autoTick();
        }, 10 * 60_000);
      }

      // Memoria: hidrata desde Supabase si hay sesión, cuenta la
      // visita y saluda personalizado si el usuario ya es conocido.
      void hydrateAvatarMemory().then(() => {
        const mem = touchAvatarVisit();
        const greet = greetingFor(mem);
        // En modo silencioso ni el saludo interrumpe.
        if (greet && autonomyRef.current !== 'quiet') {
          setTimeout(() => {
            showBubble(greet);
            playEmote('happy');
          }, 2600);
        }
      });

      // Pose actual (lerp hacia targets cada frame).
      const cur = {
        headX: 0,
        headY: 0,
        headZ: 0,
        bodyY: rig.anim.bodyBaseY,
        headBob: 0,
        shLX: 0.18,
        shLZ: 0.42,
        shRX: 0.18,
        shRZ: -0.42,
        elL: 0.35,
        elR: 0.35,
        browY: 0,
        eyeS: 1,
        jaw: 0,
        rootY: 0,
      };

      let raf = 0;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(0.05, clock.getDelta());
        const t = clock.getElapsedTime();

        // Fin de emote.
        const emoteDur = EMOTES[activeEmote].durationMs / 1000;
        if (activeEmote !== 'idle' && t - emoteStart > emoteDur) {
          activeEmote = 'idle';
        }
        const ep = activeEmote === 'idle' ? 0 : Math.min(1, (t - emoteStart) / 0.18);
        const ewave = activeEmote === 'idle' ? 0 : Math.sin((t - emoteStart) * 9) * ep;

        // Auto-emotes e idle phrases — el ánimo persistente modula la
        // frecuencia y el tono (mood bajo = menos fiesta, mood alto =
        // más emojis positivos).
        if (t > nextAutoEmote) {
          const tone = avatarMoodTone();
          const skip = tone === 'low' ? 0.5 : tone === 'high' ? 0 : 0.15;
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          if (Math.random() >= skip) {
            const pool =
              tone === 'high' ? (['happy', 'excited', 'surprised'] as Emote[]) : NON_IDLE_EMOTES;
            // Fuera de autopilot el emote se anima pero no glosa texto.
            playEmote(randomItem(pool), {
              mutePhrase: autonomyRef.current !== 'autopilot',
            });
          }
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          nextAutoEmote = t + 22 + Math.random() * 20;
        }
        if (t > nextIdlePhrase) {
          // Small talk del repo solo en autopilot — notify y quiet
          // quedan mudos hasta que pase algo crítico.
          if (autonomyRef.current === 'autopilot') {
            showBubble(pickTimedIdlePhrase(avatarCharacter));
          }
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          nextIdlePhrase = t + 26 + Math.random() * 20;
        }

        // Parpadeo.
        let lidCover = 0;
        if (t > nextBlink) {
          blinkStart = t;
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          nextBlink = t + 2.2 + Math.random() * 3.2;
        }
        const bp = (t - blinkStart) / 0.22;
        if (bp >= 0 && bp <= 1) {
          lidCover = bp < 0.5 ? bp * 2 : (1 - bp) * 2;
        }

        // Talk loop: mandíbula articulada mientras "habla".
        const talking = t < talkingUntil;
        const talkJaw = talking ? 0.22 + 0.4 * Math.abs(Math.sin(t * 9.5)) : 0;

        // ---------- Targets ----------
        const d = {
          headX: lookY * 0.22,
          headY: lookX * 0.3,
          headZ: 0,
          bodyY: rig.anim.bodyBaseY + Math.sin(t * 2.1) * 0.045,
          headBob: Math.sin(t * 2.1 + 0.6) * 0.03,
          shLX: 0.18,
          shLZ: 0.42,
          shRX: 0.18,
          shRZ: -0.42,
          elL: 0.35,
          elR: 0.35,
          browY: 0,
          eyeS: 1,
          jaw: talkJaw,
          rootY: 0,
        };

        const bounce = Math.abs(Math.sin(t * 7)) * ep;
        switch (activeEmote) {
          case 'happy':
            d.bodyY += bounce * 0.24;
            d.headBob += bounce * 0.08;
            d.shLX = -2.2;
            d.shLZ = 0.9;
            d.shRX = -2.2;
            d.shRZ = -0.9;
            d.elL = 0.5;
            d.elR = 0.5;
            d.browY = 0.07;
            d.jaw = Math.max(d.jaw, 0.18 + bounce * 0.15);
            break;
          case 'wave':
            d.shRX = -1.5;
            d.shRZ = -0.55 + ewave * 0.55;
            d.elR = 0.3 + Math.max(0, ewave) * 0.45;
            d.headZ = 0.12 * ep;
            d.headY = lookX * 0.3 - 0.15 * ep;
            d.browY = 0.04;
            break;
          case 'thinking':
            d.headZ = 0.3 * ep;
            d.headX = lookY * 0.15 - 0.18 * ep;
            d.shRX = -0.95;
            d.shRZ = -0.5;
            d.elR = 1.7;
            d.browY = 0.05;
            break;
          case 'excited':
            d.bodyY += Math.abs(Math.sin(t * 9)) * 0.3 * ep;
            d.shLX = -2.5;
            d.shLZ = 1.0;
            d.shRX = -2.5;
            d.shRZ = -1.0;
            d.elL = 1.3;
            d.elR = 1.3;
            d.browY = 0.1;
            d.jaw = Math.max(d.jaw, 0.3 * ep);
            d.rootY = Math.sin(t * 6) * 0.12 * ep;
            break;
          case 'sad':
            d.bodyY -= 0.16 * ep;
            d.headX += 0.32 * ep;
            d.shLX = 0.7;
            d.shRX = 0.7;
            d.shLZ = 0.25;
            d.shRZ = -0.25;
            d.elL = 0.15;
            d.elR = 0.15;
            d.browY = -0.02;
            break;
          case 'surprised':
            d.eyeS = 1.3;
            d.browY = 0.13;
            d.jaw = Math.max(d.jaw, 0.55 * ep);
            d.bodyY += Math.abs(Math.sin(t * 10)) * 0.12 * ep;
            break;
          default:
            break;
        }

        // Órganos por subsistema (solo soul='code'): memoria caída →
        // brazo derecho caído; voz caída → cabeza gacha.
        if (soul === 'code') {
          if (codeSubsystems.memory > 0) {
            d.elR += 0.5;
            d.shRX += 0.12;
          }
          if (codeSubsystems.voice > 0) {
            d.headX += 0.12;
          }
        }

        // Lerp suave hacia targets.
        const k = 1 - Math.exp(-dt * 9);
        const L = (a: number, b: number) => a + (b - a) * k;
        cur.headX = L(cur.headX, d.headX);
        cur.headY = L(cur.headY, d.headY);
        cur.headZ = L(cur.headZ, d.headZ);
        cur.bodyY = L(cur.bodyY, d.bodyY);
        cur.headBob = L(cur.headBob, d.headBob);
        cur.shLX = L(cur.shLX, d.shLX);
        cur.shLZ = L(cur.shLZ, d.shLZ);
        cur.shRX = L(cur.shRX, d.shRX);
        cur.shRZ = L(cur.shRZ, d.shRZ);
        cur.elL = L(cur.elL, d.elL);
        cur.elR = L(cur.elR, d.elR);
        cur.browY = L(cur.browY, d.browY);
        cur.eyeS = L(cur.eyeS, d.eyeS);
        cur.jaw = L(cur.jaw, d.jaw);
        cur.rootY = L(cur.rootY, d.rootY);

        // ---------- Aplicar ----------
        rig.head.rotation.set(cur.headX, cur.headY, cur.headZ);
        rig.head.position.y = rig.anim.headBaseY + cur.headBob;
        rig.body.position.y = cur.bodyY;
        rig.root.rotation.y = cur.rootY;
        rig.root.scale.setScalar(rig.anim.rootScale * 0.94 * (1 + Math.sin(t * 2.1) * 0.008));
        if (rig.tail && rig.anim.tailWag) {
          rig.tail.rotation.z = Math.sin(t * rig.anim.tailWag) * 0.3;
        }

        rig.shoulderL.rotation.set(cur.shLX, 0, cur.shLZ);
        rig.shoulderR.rotation.set(cur.shRX, 0, cur.shRZ);
        rig.elbowL.rotation.x = cur.elL;
        rig.elbowR.rotation.x = cur.elR;

        // Ojos: look-at con clamp + scale (sorpresa) + parpadeo.
        const px = THREE.MathUtils.clamp(lookX * 0.05, -0.045, 0.045);
        const py = THREE.MathUtils.clamp(lookY * 0.04, -0.035, 0.035);
        rig.pupilL.position.x = px;
        rig.pupilR.position.x = px;
        rig.pupilL.position.y = py;
        rig.pupilR.position.y = py;
        rig.eyeL.rotation.y = lookX * 0.25;
        rig.eyeR.rotation.y = lookX * 0.25;
        rig.eyeL.scale.setScalar(cur.eyeS);
        rig.eyeR.scale.setScalar(cur.eyeS);
        const lidS = Math.max(0.001, lidCover);
        rig.lidL.scale.set(1, lidS, 0.6);
        rig.lidR.scale.set(1, lidS, 0.6);

        // Cejas.
        rig.browL.position.y = rig.browBaseY.l + cur.browY;
        rig.browR.position.y = rig.browBaseY.r + cur.browY;
        // Sad: cejas internas levantadas.
        if (activeEmote === 'sad') {
          rig.browL.rotation.z = 0.28 + ep * 0.35;
          rig.browR.rotation.z = -0.28 - ep * 0.35;
        } else {
          rig.browL.rotation.z = 0.28 - cur.browY * 2;
          rig.browR.rotation.z = -0.28 + cur.browY * 2;
        }

        // Mandíbula: rotación + traslación hacia abajo = boca que se abre.
        rig.jaw.rotation.x = cur.jaw * 0.5;
        rig.jaw.position.y = rig.jawBaseY - cur.jaw * 0.16;

        // Sombra fake sigue el bounce.
        const h = cur.bodyY - rig.anim.bodyBaseY;
        rig.shadow.scale.setScalar(1 - h * 0.25);
        (rig.shadow.material as Material).opacity = 0.38 - h * 0.12;
        rig.hoverRing.rotation.z = t * 0.8;

        // El espíritu del repo "siente" el mood: el rim light deriva
        // hacia verde/ámbar/rojo y baja de intensidad según la salud.
        rim.color.lerp(codeMoodColor, 1 - Math.exp(-dt * 2.5));
        rim.intensity = codeMoodLevel >= 2 ? 4 : codeMoodLevel === 1 ? 8 : 12;

        // Órganos del espíritu del repo: el core del pecho late con la
        // salud del sidecar autónomo; las pupilas se apagan si el LLM
        // sidecar (la voz) está caído.
        if (soul === 'code') {
          const coreMat = rig.core.material as MeshStandardMaterial;
          coreMat.color.lerp(subColors.core, 1 - Math.exp(-dt * 2.5));
          coreMat.emissive.lerp(subColors.core, 1 - Math.exp(-dt * 2.5));
          coreMat.emissiveIntensity = 0.55 + Math.sin(t * 4) * 0.15;
          const pupilMat = rig.pupilL.material as MeshStandardMaterial;
          pupilMat.emissive.lerp(subColors.voice, 1 - Math.exp(-dt * 2.5));
          pupilMat.emissiveIntensity = codeSubsystems.voice > 0 ? 0.06 : 0.35;
        }

        renderer.render(scene, camera);
      };
      tick();

      const onVis = () => {
        if (document.hidden) {
          cancelAnimationFrame(raf);
        } else {
          tick();
        }
      };
      document.addEventListener('visibilitychange', onVis);

      cleanup = () => {
        cancelAnimationFrame(raf);
        if (hbInitial) clearTimeout(hbInitial);
        if (hbBriefingInitial) clearTimeout(hbBriefingInitial);
        if (hbAutoInitial) clearTimeout(hbAutoInitial);
        if (hbTimer) clearInterval(hbTimer);
        if (briefingTimer) clearInterval(briefingTimer);
        if (autoTimer) clearInterval(autoTimer);
        window.removeEventListener('pointermove', onMouse);
        document.removeEventListener('visibilitychange', onVis);
        if (bubbleTimer) clearTimeout(bubbleTimer);
        scene.traverse((o) => {
          const m = o as Mesh;
          if (m.geometry) m.geometry.dispose();
          const mat = m.material as Material | Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
          else mat?.dispose();
        });
        renderer.dispose();
        renderer.domElement.remove();
        apiRef.current = null;
        chatApiRef.current = null;
      };
    })().catch(() => {
      /* Sin WebGL: fallback silencioso, la landing sigue igual. */
      wrap.style.display = 'none';
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [mounted, forgeTick, selectedSkin]);

  // ---------- Drag & click ----------
  const dragState = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    pid: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0, pid: -1 });

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const d = dragState.current;
    d.active = true;
    d.moved = false;
    d.pid = e.pointerId;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.origX = posRef.current.x;
    d.origY = posRef.current.y;
    wrapRef.current?.setPointerCapture(e.pointerId);
    wrapRef.current?.classList.add('avatar3d-dragging');
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragState.current;
    if (!d.active || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const reserve = chatOpen || chatReply !== null ? Math.max(W, chatW) : W;
    posRef.current = clampPos({ x: d.origX + dx, y: d.origY + dy }, reserve);
    const el = wrapRef.current;
    if (el) {
      el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragState.current;
    if (!d.active || e.pointerId !== d.pid) return;
    d.active = false;
    wrapRef.current?.classList.remove('avatar3d-dragging');
    try {
      wrapRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    if (!d.moved) {
      // Click = emote aleatorio + frase.
      apiRef.current?.play(randomItem(NON_IDLE_EMOTES));
      recordInteraction('avatarClicks');
      bumpAvatarMood(0.15);
    } else {
      try {
        localStorage.setItem(posStorageKey, JSON.stringify(posRef.current));
      } catch {
        /* noop */
      }
    }
  };

  const restore = () => {
    setClosed(false);
    const el = wrapRef.current;
    if (el) el.style.display = '';
  };

  const sendChat = (override?: string) => {
    const text = (override ?? chatInput).trim();
    if (!text || chatLoadingRef.current) return;
    const api = chatApiRef.current;
    if (!api) {
      // Escena todavía inicializando: no borrar lo que escribió.
      notifyChat('El avatar todavía está despertando, probá en un segundo.');
      return;
    }
    setChatInput('');
    setChatLoading(true);
    chatLoadingRef.current = true;
    setChatReply(null);
    recordInteraction('chatMessages');
    const pending = api.ask(text);
    const done = () => {
      setChatLoading(false);
      chatLoadingRef.current = false;
      chatAbortRef.current = null;
    };
    void pending.then(done, done);
  };

  /** Stop: aborta el fetch LLM en vuelo; ask() sale por `cancelled()`. */
  const stopChat = () => {
    chatAbortRef.current?.abort();
  };

  const toggleRecording = () => {
    if (isRecording) {
      // stop() dispara onend cuando ya llegaron los resultados finales —
      // el envío real pasa por ahí para no perder la última frase.
      recognitionRef.current?.stop();
      return;
    }
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      const msg = 'Tu navegador no soporta reconocimiento de voz — usá Chrome.';
      notifyChat(msg);
      const b = bubbleRef.current;
      if (b) {
        b.textContent = msg;
        b.classList.add('avatar3d-bubble--show');
        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2600);
      }
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'es-AR';
    recognition.continuous = true;
    // interimResults=true: Chrome con continuous+sin-interim muchas veces
    // no devuelve nada hasta el final (o corta sin resultados). Con interim
    // el texto aparece en vivo en el input y los finales se acumulan.
    recognition.interimResults = true;
    transcriptRef.current = '';
    setTranscript('');
    recognition.onresult = (event: any) => {
      let finals = '';
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        const piece = r?.[0]?.transcript ?? '';
        if (r.isFinal) finals += piece;
        else interim += piece;
      }
      if (finals.trim()) {
        transcriptRef.current = transcriptRef.current
          ? `${transcriptRef.current} ${finals.trim()}`
          : finals.trim();
      }
      const live = `${transcriptRef.current} ${interim}`.trim();
      setTranscript(live);
      setChatInput(live);
    };
    recognition.onerror = (e: any) => {
      setIsRecording(false);
      recognitionRef.current = null;
      const code = e?.error as string | undefined;
      const msg =
        code === 'not-allowed' || code === 'service-not-allowed'
          ? 'No me diste permiso de micrófono — habilitalo en el navegador.'
          : code === 'network'
            ? 'El dictado necesita internet — probá de nuevo.'
            : 'No te escuché bien. Probá de nuevo, más cerca del mic.';
      notifyChat(msg);
      const b = bubbleRef.current;
      if (b) {
        b.textContent = msg;
        b.classList.add('avatar3d-bubble--show');
        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 3000);
      }
    };
    recognition.onend = () => {
      setIsRecording(false);
      recognitionRef.current = null;
      const text = transcriptRef.current.trim();
      transcriptRef.current = '';
      setTranscript('');
      // Si hay un pedido en vuelo no se pierde lo dictado: queda en el
      // input para enviar cuando termine (o tras stop).
      if (text) {
        if (chatLoadingRef.current) setChatInput(text);
        else sendChat(text);
      }
    };
    recognitionRef.current?.abort?.();
    recognitionRef.current = recognition;
    setIsRecording(true);
    recordInteraction('voiceInteractions');
    try {
      recognition.start();
    } catch {
      setIsRecording(false);
      recognitionRef.current = null;
    }
  };

  // ── Chat panel: copiar respuesta ──────────────────────────────────
  const copyReply = async () => {
    if (!chatReply) return;
    try {
      await navigator.clipboard.writeText(chatReply);
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 1500);
    } catch {
      /* clipboard no disponible */
    }
  };

  // ── Chat panel: resize por la esquina inferior derecha ────────────
  const startChatResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = chatW;
    const startH = chatReplyH;
    const pid = e.pointerId;
    let lastW = startW;
    let lastH = startH;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      lastW = Math.min(560, Math.max(240, startW + ev.clientX - startX));
      lastH = Math.min(460, Math.max(90, startH + ev.clientY - startY));
      setChatW(lastW);
      setChatReplyH(lastH);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        localStorage.setItem('byebut-avatar3d:chatpanel', JSON.stringify({ w: lastW, h: lastH }));
      } catch {
        /* noop */
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // ── Plan: botones Ejecutar/Cancelar del confirm inline ────────────
  const resolvePlan = (ok: boolean) => {
    planConfirmRef.current?.(ok);
    planConfirmRef.current = null;
    setPendingPlan(null);
  };

  // Click fuera del avatar cierra el chat y los dropdowns — el panel es
  // fixed z-45 y si queda abierto tapa menús/UI de la página.
  useEffect(() => {
    const anyOpen = chatOpen || socialDropdownOpen || moreOpen || voiceOpen;
    if (!anyOpen) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setChatOpen(false);
        setSocialDropdownOpen(false);
        setMoreOpen(false);
        setVoiceOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [chatOpen, socialDropdownOpen, moreOpen, voiceOpen]);

  // Alto disponible del panel: lo que hay encima del avatar en viewport
  // menos header+form (~150px). Evita que un panel alto se salga de
  // pantalla cuando el avatar está cerca del borde superior.
  useEffect(() => {
    if (!chatOpen) return;
    const update = () => {
      const top = wrapRef.current?.getBoundingClientRect().top ?? 200;
      setChatAvailH(Math.max(120, Math.min(460, top - 170)));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [chatOpen]);

  if (!mounted) return null;

  return createPortal(
    <>
      <div
        ref={wrapRef}
        className={`avatar3d-wrap${landing ? ' avatar3d-landing' : ''}`}
        role="button"
        aria-label="Avatar ByeBut 3D — arrastralo o tocá para que reaccione"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          ...(closed ? { display: 'none' } : undefined),
          filter: `drop-shadow(0 0 20px ${skin.glowColor}40)`,
        }}
      >
        {/* Burbuja de diálogo — se oculta cuando el panel de chat está
            abierto para que no queden mensajes montados uno sobre otro. */}
        <div
          ref={bubbleRef}
          className="avatar3d-bubble"
          aria-live="polite"
          style={chatOpen || chatReply ? { display: 'none' } : undefined}
        />
        {(chatOpen || chatReply) && (
          <div
            className="avatar3d-chatpanel"
            style={{
              position: 'absolute',
              bottom: landing ? 'calc(100% - 16px)' : 'calc(100% + 6px)',
              left: 0,
              width: chatW,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {/* Header: arrastrar mueve el avatar entero (burbujea al
                wrap); copiar respuesta; cerrar panel. */}
            <div className="avatar3d-chat-head" title="Arrastrá para mover el avatar">
              <span className="avatar3d-chat-grip" aria-hidden>
                <GripVertical size={12} />
              </span>
              <span className="avatar3d-chat-title">{skin.name} · chat</span>
              {chatReply && (
                <button
                  type="button"
                  className="avatar3d-chat-headbtn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => void copyReply()}
                  title="Copiar respuesta"
                  aria-label="Copiar respuesta"
                >
                  {copiedReply ? <Check size={12} /> : <Copy size={12} />}
                </button>
              )}
              <button
                type="button"
                className="avatar3d-chat-headbtn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setChatOpen(false)}
                title="Cerrar chat"
                aria-label="Cerrar chat"
              >
                <X size={12} />
              </button>
            </div>

            {chatReply && (
              <div
                className="avatar3d-chat-reply"
                style={{ maxHeight: Math.min(chatReplyH, chatAvailH) }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {chatReply}
              </div>
            )}

            {pendingPlan && (
              <div className="avatar3d-chat-actions" onPointerDown={(e) => e.stopPropagation()}>
                <span className="avatar3d-chat-actions-label">
                  Etapa {pendingPlan.index + 1}/{pendingPlan.total} — ¿la ejecuto?
                </span>
                <div className="avatar3d-chat-actions-btns">
                  <button
                    type="button"
                    className="avatar3d-chat-yes"
                    onClick={() => resolvePlan(true)}
                  >
                    <Wrench size={11} /> Ejecutar
                  </button>
                  <button
                    type="button"
                    className="avatar3d-chat-no"
                    onClick={() => resolvePlan(false)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {chatNotice && (
              <div
                role="status"
                style={{
                  fontSize: 11,
                  color: '#fbbf24',
                  padding: '2px 4px',
                }}
              >
                {chatNotice}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ display: 'flex', gap: 6 }}
            >
              <input
                id="avatar3d-chat-input"
                name="avatar3d-chat"
                autoComplete="off"
                aria-label={soul === 'code' ? 'Pregunta sobre el código' : 'Pregunta para ByeBut'}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  chatLoading
                    ? soul === 'code'
                      ? 'El espíritu está pensando…'
                      : 'Bye está pensando…'
                    : soul === 'code'
                      ? 'Preguntale sobre el código…'
                      : 'Preguntale a Bye…'
                }
                maxLength={300}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: 12,
                  padding: '6px 10px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(11,17,32,0.92)',
                  color: '#fff',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={toggleRecording}
                title={isRecording ? 'Detener grabación' : 'Grabar voz'}
                aria-label={isRecording ? 'Detener grabación' : 'Grabar voz'}
                style={{
                  width: 32,
                  height: 32,
                  background: isRecording ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16,185,129,0.2)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  borderRadius: 10,
                  color: isRecording ? '#ef4444' : '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                {isRecording ? <Square size={13} /> : <Mic size={14} />}
              </button>
              {chatLoading ? (
                <button
                  type="button"
                  onClick={stopChat}
                  aria-label="Detener respuesta"
                  title="Detener respuesta"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    border: 'none',
                    background: 'rgba(239, 68, 68, 0.85)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Square size={13} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  aria-label="Enviar"
                  title="Enviar"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    border: 'none',
                    background: '#10b981',
                    color: '#04110B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Send size={14} />
                </button>
              )}
            </form>

            {/* Handle de resize (esquina inferior derecha) */}
            <div
              className="avatar3d-chat-resize"
              onPointerDown={startChatResize}
              title="Arrastrá para agrandar el chat"
              aria-hidden
            />
          </div>
        )}

        {/* Canvas 3D */}
        <div ref={mountRef} className="avatar3d-canvas" />

        {/* Toolbar de emotes (accesible, iconos lucide — no emoji) */}
        <div
          className="avatar3d-toolbar"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            border: `1px solid ${skin.borderColor}40`,
            boxShadow: `0 6px 20px rgba(0, 0, 0, 0.4), 0 0 15px ${skin.glowColor}20`,
          }}
        >
          {/* Dropdown social unificado */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              title="Interacción social"
              aria-label="Interacción social"
              onClick={() => setSocialDropdownOpen((v) => !v)}
            >
              <Smile size={13} strokeWidth={2.4} />
              <ChevronDown size={10} strokeWidth={2} style={{ marginLeft: 2 }} />
            </button>
            {socialDropdownOpen && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '100%',
                  left: 0,
                  marginBottom: 6,
                  minWidth: 140,
                  background: 'rgba(11,17,32,0.96)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  borderRadius: 10,
                  padding: 4,
                  zIndex: 6,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    apiRef.current?.play('wave');
                    recordInteraction('socialInteractions');
                    setSocialDropdownOpen(false);
                  }}
                  style={socialItemStyle}
                >
                  <Hand size={11} /> Saludar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    apiRef.current?.play('excited');
                    recordInteraction('socialInteractions');
                    setSocialDropdownOpen(false);
                  }}
                  style={socialItemStyle}
                >
                  <PartyPopper size={11} /> ¡Viva!
                </button>
                <button
                  type="button"
                  onClick={() => {
                    apiRef.current?.play('sad');
                    recordInteraction('socialInteractions');
                    setSocialDropdownOpen(false);
                  }}
                  style={socialItemStyle}
                >
                  <Smile size={11} /> ¿Estás bien?
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            title="Preguntale algo"
            aria-label="Chat con Bye"
            onClick={() => {
              setChatOpen((v) => !v);
              setSocialDropdownOpen(false);
              setMoreOpen(false);
              setVoiceOpen(false);
            }}
          >
            <MessageCircle size={13} strokeWidth={2.4} />
          </button>
          <AvatarSkinSelector
            selectedSkinId={selectedSkin}
            onSkinSelect={(skin) => {
              clearForgeSpec();
              setSelectedSkin(skin.id);
            }}
            onSkinChange={() => recordInteraction('skinChanges')}
          />
          <AvatarVault />
          {/* Más: forjar + sellar avatar (features secundarias). */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              title="Más opciones del avatar"
              aria-label="Más opciones del avatar"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <MoreHorizontal size={13} strokeWidth={2.4} />
            </button>
            {moreOpen && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '100%',
                  left: 0,
                  marginBottom: 6,
                  minWidth: 170,
                  background: 'rgba(11,17,32,0.96)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  borderRadius: 10,
                  padding: 4,
                  zIndex: 6,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    const spec = forgeRandomSpec(skin.character);
                    saveForgeSpec(spec);
                    bumpAvatarMood(0.4);
                    setForgeTick((t) => t + 1);
                    const b = bubbleRef.current;
                    if (b) {
                      b.textContent = `Avatar 3D forjado: ${spec.name}`;
                      b.classList.add('avatar3d-bubble--show');
                      setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2600);
                    }
                  }}
                  style={socialItemStyle}
                >
                  <Dices size={11} /> Forjar variante 3D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    const spec = loadForgeSpec();
                    const b = bubbleRef.current;
                    if (!spec) {
                      if (b) {
                        b.textContent = 'Forjá un avatar primero (dados).';
                        b.classList.add('avatar3d-bubble--show');
                        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2400);
                      }
                      return;
                    }
                    if (spec.rig.character !== skin.character) {
                      if (b) {
                        b.textContent = 'Forjá una variante de este personaje antes de sellarlo.';
                        b.classList.add('avatar3d-bubble--show');
                        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2600);
                      }
                      return;
                    }
                    void (async () => {
                      const hash = await avatarSpecHash(spec);
                      const rec = await registerAvatarMint(spec, hash);
                      bumpAvatarMood(0.5);
                      if (b) {
                        b.textContent =
                          rec.status === 'registered'
                            ? `Avatar sellado · ${hash.slice(0, 10)}`
                            : `Mint: ${rec.status}`;
                        b.classList.add('avatar3d-bubble--show');
                        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2600);
                      }
                    })();
                  }}
                  style={socialItemStyle}
                >
                  <Hexagon size={11} /> Sellar avatar (mint)
                </button>
                {soul === 'code' && (
                  <>
                    <div
                      style={{
                        fontSize: 10,
                        color: '#64748b',
                        padding: '6px 8px 2px',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}
                    >
                      Autonomía
                    </div>
                    {AUTONOMY_MODES.map((m) => {
                      const active = autonomy === m;
                      const ModeIcon = m === 'quiet' ? BellOff : m === 'notify' ? Bell : Bot;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setAutonomy(m);
                          }}
                          style={{
                            ...socialItemStyle,
                            background: active ? 'rgba(16,185,129,0.22)' : 'transparent',
                          }}
                        >
                          <ModeIcon size={11} /> {AUTONOMY_META[m].label}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>
          {soul === 'code' && (
            <button
              type="button"
              title={
                autonomy === 'quiet'
                  ? 'Silencioso — tocá para volver a Autónomo (los 3 modos están en ⋯)'
                  : 'Silenciar al espíritu — solo responde si le hablás (modos en ⋯)'
              }
              aria-label={
                autonomy === 'quiet' ? 'Activar autonomía del avatar' : 'Silenciar avatar'
              }
              onClick={() => setAutonomy(autonomy === 'quiet' ? 'autopilot' : 'quiet')}
            >
              {autonomy === 'quiet' ? (
                <BellOff size={13} strokeWidth={2.4} />
              ) : (
                <Bell size={13} strokeWidth={2.4} />
              )}
            </button>
          )}
          {soul === 'code' && (
            <button
              type="button"
              title="Pedir un chequeo de código al sistema"
              aria-label="Lanzar chequeo de código"
              onClick={() => {
                void apiRef.current?.act?.();
              }}
            >
              <Wrench size={13} strokeWidth={2.4} />
            </button>
          )}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              title="Elegir voz"
              aria-label="Elegir voz del avatar"
              onClick={() => setVoiceOpen((v) => !v)}
            >
              <Volume2 size={13} strokeWidth={2.4} />
            </button>
            {voiceOpen && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '100%',
                  right: 0,
                  marginBottom: 6,
                  minWidth: 160,
                  maxHeight: 190,
                  overflow: 'auto',
                  background: 'rgba(11,17,32,0.96)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  borderRadius: 10,
                  padding: 4,
                  zIndex: 6,
                }}
              >
                {voices.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setAvatarVoiceId(v.id);
                      setVoiceId(v.id);
                      setVoiceOpen(false);
                      const b = bubbleRef.current;
                      if (b) {
                        b.textContent = `Voz: ${v.name}`;
                        b.classList.add('avatar3d-bubble--show');
                        setTimeout(() => b.classList.remove('avatar3d-bubble--show'), 2200);
                      }
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      background: v.id === voiceId ? 'rgba(16,185,129,0.22)' : 'transparent',
                      border: 'none',
                      color: '#e2e8f0',
                      fontSize: 11,
                      padding: '5px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                    }}
                  >
                    {v.name}
                    {v.kind === 'pack' ? ' · pack' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            title="Cerrar"
            aria-label="Cerrar avatar"
            onClick={() => setClosed(true)}
          >
            <X size={13} strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* Botón flotante para restaurar el avatar si se cerró. */}
      {closed && (
        <button
          type="button"
          className={`avatar3d-restore${landing ? ' avatar3d-landing' : ''}`}
          style={{
            left: posRef.current.x,
            top: posRef.current.y,
          }}
          onClick={restore}
          aria-label="Mostrar avatar"
          title="Mostrar avatar"
        >
          <Smile size={15} strokeWidth={2.2} />
        </button>
      )}
    </>,
    document.body
  );
}
