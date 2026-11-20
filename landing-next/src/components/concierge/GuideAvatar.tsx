'use client';

/**
 * GuideAvatar - Presencia del ByeBut Guide.
 *
 * Renderiza cualquier avatar del roster procedural (`avatars.tsx`).
 * Idle: flotación sutil. Speaking: el rostro "habla" (boca animada,
 * ojos reactivos). Sin assets externos ni canvas.
 */

import { AvatarFace, type AvatarId } from './avatars';

interface GuideAvatarProps {
  speaking?: boolean;
  size?: number;
  avatar?: AvatarId;
}

export function GuideAvatar({ speaking = false, size = 44, avatar = 'neo' }: GuideAvatarProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-full transition-transform duration-300 ${
        speaking ? 'scale-110' : 'animate-[guideFloat_4s_ease-in-out_infinite]'
      }`}
      style={{ width: size, height: size }}
    >
      {/* Halo */}
      <div
        className={`absolute inset-0 rounded-full transition-all duration-300 ${
          speaking ? 'bg-emerald-400/25 blur-md scale-125' : 'bg-emerald-500/10 blur-sm'
        }`}
      />
      <AvatarFace id={avatar} speaking={speaking} />
      <style>{`
        @keyframes guideFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-3px); }
        }
        @keyframes guideTalk {
          from { transform: scaleY(0.4); }
          to { transform: scaleY(1.3); }
        }
      `}</style>
    </div>
  );
}
