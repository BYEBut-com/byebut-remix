'use client';

/**
 * ChatAvatar3D — wrapper compacto de Avatar3D para el chat de agentes
 *
 * Expone método play() para disparar emotes desde el chat
 * - Mapea workingState del chat a emotes del avatar
 * - Mapea isSpeaking a emote 'speaking'
 * - Tamaño compacto: 60x70px
 */

import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Avatar3D } from '../avatar3d/Avatar3D';
import type { Emote } from '../avatar3d/avatarEmotes';

export interface ChatAvatar3DHandle {
  /** Dispara un emote del avatar */
  play: (emote: Emote) => void;
}

interface ChatAvatar3DProps {
  /** Estado del agente: idle, thinking, reading, writing, executing, analyzing */
  workingState?: 'idle' | 'thinking' | 'reading' | 'writing' | 'executing' | 'analyzing';
  /** Si está hablando (TTS activo) */
  isSpeaking?: boolean;
  /** Skin ID del avatar (default: bye - robot) */
  skinId?: string;
  /** Figura del agente del Panteón (mapea a character) */
  figure?: string;
}

// Mapeo figura → character del avatar
const FIGURE_TO_CHARACTER: Record<string, string> = {
  // Staff agents
  'Néstor': 'owl', // Chief of Staff - sabio
  'Quirón': 'owl', // Coach - mentor
  'Babbage': 'brain', // Data Analyst - cerebro
  'Galeno': 'angel', // Ci Doctor - sanador
  'Tesla': 'drone', // Perf Optimizer - tech
  'Ma\'at': 'angel', // Compliance - justicia
  'Esculapio': 'angel', // Code Health - médico
  'Orfeo': 'book', // Workflow Importer - música/docs
  'Hefesto': 'dragon', // Internal Tools - forja
  'Hermes': 'alien', // Migration Engineer - mensajero
  'Belerofonte': 'dragon', // PR Shepherd - caballero
  'Jano': 'owl', // Release Tester - dos caras

  // Subagents principales
  'Atenea': 'owl', // Planning - estrategia
  'Artemisa': 'cat', // Diff Review - cazadora
  'Gauss': 'brain', // Unit Test - matemático
  'Imhotep': 'dragon', // Auto Repair - arquitecto
  'Perseo': 'robot', // Repo Inspector - héroe
  'Ícaro': 'fox', // Auto Discovery - volador
  'Sócrates': 'owl', // Duo Engine - filósofo
  'Iris': 'angel', // Guardian Briefing - mensajera
  'Dédalo': 'dragon', // Workflow - arquitecto
  'Apollonio': 'brain', // Predictions - oráculo
  'Némesesis': 'owl', // Prediction Validation - vengadora

  // Otros
  'Linceo': 'owl', // Observer - ojos agudos
  'DIANA': 'cat', // Security - cazadora
  'SPARK': 'drone', // Compiler Fix - técnico
  'OMNI': 'brain', // Context - omnisciente
  'CHRONOS': 'owl', // Time - sabio
  'GUARDIAN': 'dragon', // Security - guardián
  'NEXUS': 'robot', // Router - nexo
};

const DEFAULT_CHARACTER = 'robot';

export const ChatAvatar3D = forwardRef<ChatAvatar3DHandle, ChatAvatar3DProps>(
  ({ workingState = 'idle', isSpeaking = false, skinId = 'bye', figure }, ref) => {
    const avatarRef = useRef<{ play: (e: Emote) => void } | null>(null);
    const character = figure ? (FIGURE_TO_CHARACTER[figure] ?? DEFAULT_CHARACTER) : DEFAULT_CHARACTER;

    // Exponer método play() para control externo
    useImperativeHandle(ref, () => ({
      play: (emote: Emote) => {
        if (avatarRef.current) {
          avatarRef.current.play(emote);
        }
      },
    }));

    // Mapear estado del chat a emote del avatar
    const getEmoteFromState = (): Emote => {
      if (isSpeaking) return 'happy'; // 'speaking' no existe, usar 'happy' para TTS
      if (workingState === 'thinking' || workingState === 'analyzing') return 'thinking';
      if (workingState === 'executing' || workingState === 'writing') return 'wave';
      if (workingState === 'reading') return 'happy';
      return 'idle';
    };

    // Disparar emote cuando cambia el estado
    // Nota: Avatar3D maneja sus propias animaciones, esto es solo para forzar emotes específicos
    // useEffect(() => {
    //   const emote = getEmoteFromState();
    //   if (emote !== 'idle' && avatarRef.current) {
    //     avatarRef.current.play(emote);
    //   }
    // }, [workingState, isSpeaking]);

    return (
      <div
        className="relative flex-shrink-0"
        style={{ width: 60, height: 70 }}
        title={`Avatar: ${figure || 'Agente genérico'}`}
      >
        <div className="scale-50 origin-top-left">
          <Avatar3D
            soul="mascot"
            storageKey="chat-avatar-embedded"
            defaultSkinId={character}
            contextHint="chat de agentes"
            landing={false}
          />
        </div>
      </div>
    );
  }
);

ChatAvatar3D.displayName = 'ChatAvatar3D';
